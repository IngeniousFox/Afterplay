import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { before, beforeEach, describe, it, mock } from 'node:test';
import { pathToFileURL } from 'node:url';

// CLV-H2: with keys Twitch turns down, «Add game» said «check your
// connection» and two searches asked Twitch for a token four times. A
// refusal (400/401/403) is said as such and remembered for THOSE keys until
// they change; a network failure is not remembered.

let posts = 0;
let answer: () => Promise<unknown> = async () => ({
  data: { access_token: 'token', expires_in: 3600 },
});

class FakeAxiosError extends Error {
  readonly isAxiosError = true;
  constructor(readonly response?: { status: number }) {
    super(response ? `Request failed with status code ${response.status}` : 'Network Error');
  }
}

// By its resolved path: mock.module('axios') alone intercepts nothing under
// tsx, and the request would go out (steam/__tests__/storeSearch.test.ts).
mock.module(pathToFileURL(createRequire(__filename).resolve('axios')).href, {
  defaultExport: {
    post: (): Promise<unknown> => {
      posts += 1;
      return answer();
    },
    isAxiosError: (error: unknown): boolean => error instanceof FakeAxiosError,
  },
});

let auth: typeof import('../auth');
before(async () => {
  auth = await import('../auth');
});

beforeEach(() => {
  posts = 0;
  auth.invalidateToken();
  process.env.TWITCH_CLIENT_ID = 'invented-id';
  process.env.TWITCH_CLIENT_SECRET = 'invented-secret';
});

describe('the Twitch token with keys that are turned down (CLV-H2)', () => {
  it('says the keys were rejected and asks only once for the same keys', async () => {
    answer = async () => {
      throw new FakeAxiosError({ status: 400 });
    };

    await assert.rejects(auth.getValidToken(), (error: Error) => {
      assert.equal(error.name, 'IgdbKeysRejectedError');
      assert.match(error.message, /didn't accept your IGDB keys/);
      return true;
    });
    await assert.rejects(auth.getValidToken(), { name: 'IgdbKeysRejectedError' });
    await assert.rejects(auth.getValidToken(), { name: 'IgdbKeysRejectedError' });
    assert.equal(posts, 1, 'one request for three searches with the same keys');
  });

  it('asks again once the keys change', async () => {
    answer = async () => {
      throw new FakeAxiosError({ status: 403 });
    };
    await assert.rejects(auth.getValidToken(), { name: 'IgdbKeysRejectedError' });

    process.env.TWITCH_CLIENT_SECRET = 'the-right-secret';
    answer = async () => ({ data: { access_token: 'good', expires_in: 3600 } });
    assert.equal(await auth.getValidToken(), 'good');
    assert.equal(posts, 2);
  });

  it('saving keys (invalidateToken) lets the same keys be tried again', async () => {
    answer = async () => {
      throw new FakeAxiosError({ status: 400 });
    };
    await assert.rejects(auth.getValidToken(), { name: 'IgdbKeysRejectedError' });
    auth.invalidateToken();
    await assert.rejects(auth.getValidToken(), { name: 'IgdbKeysRejectedError' });
    assert.equal(posts, 2);
  });

  it('a network failure is not a refusal and is not remembered', async () => {
    answer = async () => {
      throw new FakeAxiosError();
    };
    await assert.rejects(auth.getValidToken(), (error: Error) => {
      assert.notEqual(error.name, 'IgdbKeysRejectedError');
      return true;
    });
    await assert.rejects(auth.getValidToken());
    assert.equal(posts, 2);
  });
});
