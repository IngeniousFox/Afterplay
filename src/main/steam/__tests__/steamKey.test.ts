import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { before, beforeEach, describe, it, mock } from 'node:test';
import { pathToFileURL } from 'node:url';

// V19-7: with an invented Steam key, «Sync now» said «0 of 0 achievements …
// 1 games synced, 0 failed», as if the game had none: a 403 was read as «this
// game has no stats». Now a 403 with the key, while it is not known to work,
// is settled with one free request for a game that surely has achievements;
// a key Steam turns down is said by name and not sent again. A real «no stats»
// with a working key still reads as no achievements.

let requests: string[] = [];
let answerFor: (appId: number) => Promise<unknown> = async () => ({ data: {} });

class FakeAxiosError extends Error {
  readonly isAxiosError = true;
  constructor(readonly response?: { status: number }) {
    super(response ? `Request failed with status code ${response.status}` : 'Network Error');
  }
}

mock.module(pathToFileURL(createRequire(__filename).resolve('axios')).href, {
  defaultExport: {
    get: (url: string, options: { params: { appid?: number } }): Promise<unknown> => {
      requests.push(url);
      return answerFor(options.params.appid ?? 0);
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

const schemaWith = (count: number): { data: unknown } => ({
  data: {
    game: {
      availableGameStats: {
        achievements: Array.from({ length: count }, (_, index) => ({
          name: `A${index}`,
          displayName: `Achievement ${index}`,
          hidden: 0,
        })),
      },
    },
  },
});

beforeEach(() => {
  requests = [];
  process.env.STEAM_API_KEY = 'INVENTEDSTEAMKEY';
  health.resetKeyHealthForTests();
});

describe('Steam key (V19-7)', () => {
  it('an invented key is said as such, not as a game with no achievements', async () => {
    answerFor = async () => {
      throw new FakeAxiosError({ status: 403 });
    };
    await assert.rejects(api.getAchievementSchema(10), {
      name: 'KeyRejectedError[steam]',
      message: "Steam didn't accept your key. Check it in Settings → Integrations.",
    });
    assert.equal(health.keyStateOf('steam'), 'rejected');
    assert.equal(requests.length, 2, 'the game, then one probe');
    // Known now: the next game is not even asked.
    await assert.rejects(api.getAchievementSchema(20), { name: 'KeyRejectedError[steam]' });
    assert.equal(requests.length, 2);
  });

  it('a game with no stats yet, with a key that works, is still «no achievements»', async () => {
    answerFor = async (appId) => {
      if (appId === 10) throw new FakeAxiosError({ status: 403 });
      return schemaWith(3);
    };
    assert.deepEqual(await api.getAchievementSchema(10), []);
    assert.equal(health.keyStateOf('steam'), 'working');
    // Known to work: another 403 does not probe again.
    requests = [];
    assert.deepEqual(await api.getAchievementSchema(10), []);
    assert.equal(requests.length, 1);
  });

  it('Check now asks once; a network failure says nothing about the key', async () => {
    answerFor = async () => schemaWith(1);
    assert.equal(await api.probeSteamKey(), 'working');
    health.resetKeyHealthForTests();
    answerFor = async () => {
      throw new FakeAxiosError();
    };
    await assert.rejects(api.probeSteamKey(), { message: 'Network Error' });
    assert.equal(health.keyStateOf('steam'), 'unchecked');
  });
});
