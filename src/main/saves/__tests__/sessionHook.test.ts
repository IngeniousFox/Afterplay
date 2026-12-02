import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it, mock } from 'node:test';
import type { SavesActivityEvent } from '../contracts';

// PAR-H1 / PAR-H10: what the automatic backup at the end of a session tells
// the game's page. The database, the engine and the cloud are fakes.

const events: SavesActivityEvent[] = [];
const state = {
  engine: true,
  cloud: true,
  game: { id: 'g1', title: 'Saltmarsh', saveBackupEnabled: false, saveLudusaviName: 'Saltmarsh' },
  result: { uploaded: 0, ludusaviName: 'Saltmarsh', foundFiles: true, lastBackupAt: null } as
    | { uploaded: number; ludusaviName: string; foundFiles: boolean; lastBackupAt: string | null }
    | Error,
};

mock.module('../../db/v2/appDb', { namedExports: { appCtx: () => ({}) } });
mock.module('../../db/v2/queries/saves', {
  namedExports: {
    getSaveGame: () => state.game,
    listSaveGames: () => [state.game],
  },
});
mock.module('../binary', { namedExports: { isLudusaviAvailable: () => state.engine } });
mock.module('../r2', { namedExports: { isR2Configured: () => state.cloud } });
mock.module('../notify', {
  namedExports: { notifySavesActivity: (event: SavesActivityEvent) => events.push(event) },
});
mock.module('../orchestrator', {
  namedExports: {
    backupGameToCloud: async () => {
      if (state.result instanceof Error) throw state.result;
      return state.result;
    },
  },
});

type Hook = typeof import('../sessionHook');
let hook: Hook;

before(async () => {
  hook = await import('../sessionHook');
});
after(() => mock.reset());

beforeEach(() => {
  events.length = 0;
  state.engine = true;
  state.cloud = true;
  state.game = { ...state.game, saveBackupEnabled: false };
  state.result = { uploaded: 0, ludusaviName: 'Saltmarsh', foundFiles: true, lastBackupAt: null };
});

const closeSession = async (): Promise<void> => {
  hook.scheduleSaveBackup('g1' as never);
  await hook.flushPendingSaveBackups(1000);
};

describe('scheduleSaveBackup', () => {
  it('PAR-H1: with cloud backup off, nothing is announced and nothing is reported as done', async () => {
    await closeSession();
    assert.deepEqual(events, []);
  });

  it('with cloud backup on: scheduled, uploading, then done with what really happened', async () => {
    state.game = { ...state.game, saveBackupEnabled: true };
    state.result = {
      uploaded: 0,
      ludusaviName: 'Saltmarsh',
      foundFiles: true,
      lastBackupAt: '2026-12-01T20:00:00.000Z',
    };
    await closeSession();
    assert.deepEqual(
      events.map((event) => event.phase),
      ['scheduled', 'uploading', 'done'],
    );
    assert.equal(events[2].uploaded, 0);
    assert.equal(events[2].lastBackupAt, '2026-12-01T20:00:00.000Z');
  });

  it('turned off after the announcement: told as skipped, never as done', async () => {
    state.game = { ...state.game, saveBackupEnabled: true };
    hook.scheduleSaveBackup('g1' as never);
    state.game = { ...state.game, saveBackupEnabled: false };
    await hook.flushPendingSaveBackups(1000);
    assert.deepEqual(
      events.map((event) => event.phase),
      ['scheduled', 'skipped'],
    );
  });

  it('PAR-H10: the engine gone while the app is open is said, with what to do', async () => {
    state.game = { ...state.game, saveBackupEnabled: true };
    state.engine = false;
    await closeSession();
    assert.equal(events.length, 1);
    assert.equal(events[0].phase, 'failed');
    assert.match(events[0].message ?? '', /antivirus may have quarantined it/);
  });

  it('a failure reaches the page as a sentence, without addresses', async () => {
    state.game = { ...state.game, saveBackupEnabled: true };
    state.result = Object.assign(new Error('connect EACCES 10.1.2.3:443'), {
      code: 'EACCES',
      syscall: 'connect',
    });
    await closeSession();
    const failed = events.find((event) => event.phase === 'failed');
    assert.ok(failed);
    assert.doesNotMatch(failed.message ?? '', /10\.1\.2\.3|443/);
  });
});
