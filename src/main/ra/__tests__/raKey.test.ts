import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { before, beforeEach, describe, it, mock } from 'node:test';
import { pathToFileURL } from 'node:url';

// V19-7: RetroAchievements' 401 for an invented key only reached the console.
// It is now the key, remembered, said by name, and not sent again; «Check
// now» (the console list, free) can ask again.

let requests = 0;
let answer: () => Promise<unknown> = async () => ({ data: [] });

class FakeAxiosError extends Error {
  readonly isAxiosError = true;
  constructor(readonly response?: { status: number; headers?: Record<string, string> }) {
    super(response ? `Request failed with status code ${response.status}` : 'Network Error');
  }
}

mock.module(pathToFileURL(createRequire(__filename).resolve('axios')).href, {
  defaultExport: {
    get: (): Promise<unknown> => {
      requests += 1;
      return answer();
    },
    isAxiosError: (error: unknown): boolean => error instanceof FakeAxiosError,
  },
});

let api: typeof import('../api');
let health: typeof import('../../config/keyHealth');
before(async () => {
  api = await import('../api');
  health = await import('../../config/keyHealth');
});

beforeEach(() => {
  requests = 0;
  process.env.RA_USERNAME = 'invented-user';
  process.env.RA_API_KEY = 'invented-ra-key';
  health.resetKeyHealthForTests();
});

describe('RetroAchievements key (V19-7)', () => {
  it('a 401 is the key: said by name and not sent again', async () => {
    answer = async () => {
      throw new FakeAxiosError({ status: 401 });
    };
    await assert.rejects(api.getRaConsoles(), {
      name: 'KeyRejectedError[ra]',
      message: "RetroAchievements didn't accept your key. Check it in Settings → Integrations.",
    });
    assert.equal(health.keyStateOf('ra'), 'rejected');
    await assert.rejects(api.getRaConsoles(), { name: 'KeyRejectedError[ra]' });
    assert.equal(requests, 1);
  });

  it('Check now asks again, and an answer means it works', async () => {
    answer = async () => {
      throw new FakeAxiosError({ status: 401 });
    };
    assert.equal(await api.checkRaKey(), 'rejected');
    answer = async () => ({ data: [] });
    assert.equal(await api.checkRaKey(), 'working');
    assert.equal(requests, 2);
  });
});
