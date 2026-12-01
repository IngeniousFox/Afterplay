import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';
import { closeAppDbFixture, freshAppDb } from '../../db/v2/__tests__/appDbHarness';
import {
  asOtherDevice,
  at,
  hours,
  seedGame,
  seedPlaythrough,
  seedSession,
  type QueryFixture,
} from '../../db/v2/queries/common/__tests__/fixtures';
import { timerForeignWriteRule } from '../../db/v2/queries/sessions/timerRule';
import { setTrackedSessionClock } from '../../watcher/runningGames';
import type { Session } from '../../../shared/dto';
import type { SessionId } from '../../../shared/entityIds';

// El Stop (`sessions:close`) con la hora del sistema por detrás del inicio de
// la sesión (H-010). REAL: el handler, las consultas, la base 2.0 en memoria y
// la sonda de runningGames.ts. DOBLADO: electron, el registro del IPC y lo que
// el módulo arrastra (overlay, backups, sync, logros), que el Stop no usa.
//
// Antes del arreglo el Stop llegaba a `closeSession`, que con un fin anterior
// al inicio devolvía la fila abierta sin tocarla: la interfaz daba el Stop por
// bueno y la sesión seguía "Playing now" sin que nada lo dijera.

type Handler = (event: unknown, ...args: unknown[]) => Promise<unknown>;
const handlers = new Map<string, Handler>();

mock.module('electron', { namedExports: { ipcMain: { handle: (): void => {} } } });
mock.module('../contractHandlers', {
  namedExports: {
    handle: (channel: string, handler: Handler): void => {
      handlers.set(channel, handler);
    },
  },
});
mock.module('../../windows/overlay', {
  namedExports: { notifyOverlaySessionStarted: (): void => {} },
});
mock.module('../../saves/sessionHook', { namedExports: { scheduleSaveBackup: (): void => {} } });
mock.module('../../sync/instance', { namedExports: { getSyncRuntime: () => null } });
mock.module('../../sync/scheduler', { namedExports: { CREATE_SYNC_LIMIT_MS: 3_000 } });
mock.module('../../steam/backfill', {
  namedExports: { queueAchievementsRefreshForGame: async (): Promise<void> => {} },
});

let fx: QueryFixture;
let stop: (id: string, endedAt: Date) => Promise<Session | null>;

before(async () => {
  const { registerSessionsHandlers } = await import('../sessions');
  registerSessionsHandlers();
  const handler = handlers.get('sessions:close');
  assert.ok(handler, 'sessions:close debería estar registrado');
  stop = (id, endedAt) => handler({}, id, endedAt) as Promise<Session | null>;
});

beforeEach(() => {
  // Como en la app (runtime.ts): un PC puede parar el cronómetro del móvil.
  fx = freshAppDb({ foreignWriteRules: [timerForeignWriteRule] });
  setTrackedSessionClock(() => null);
});
afterEach(() => setTrackedSessionClock(() => null));
after(closeAppDbFixture);

const playthrough = (): string =>
  seedPlaythrough(fx.ctx, { gameId: seedGame(fx.ctx, { title: 'Celeste' }) });

const openAt = (startedAt: Date, extra: { lastSeenAt?: Date } = {}): string =>
  seedSession(fx.ctx, { playthroughId: playthrough(), startedAt, endedAt: null, ...extra });

describe('sessions:close con el reloj del sistema por detras del inicio', () => {
  it('una sesion que sigue el watcher se cierra con lo jugado, no con la pared', async () => {
    const startedAt = at(hours(2));
    const id = openAt(startedAt);
    // El watcher la sigue: inicio + 117 s medidos con su reloj monótono.
    setTrackedSessionClock((sessionId: SessionId) =>
      sessionId === id ? new Date(startedAt.getTime() + 117_000) : null,
    );

    // La pared del que pulsa, una hora por detrás del inicio.
    const closed = await stop(id, new Date(startedAt.getTime() - hours(1)));

    assert.notEqual(closed?.endedAt ?? null, null, 'el Stop la deja cerrada');
    assert.equal(closed?.durationSec, 117);
    assert.equal(closed?.endedAt?.getTime(), startedAt.getTime() + 117_000);
    assert.equal(closed?.closedBy, 'user');
  });

  it('una que el watcher no sigue se cierra en su inicio: 0 s, nunca negativa ni abierta', async () => {
    const startedAt = at(hours(2));
    const id = openAt(startedAt);

    const closed = await stop(id, new Date(startedAt.getTime() - hours(1)));

    assert.equal(closed?.endedAt?.getTime(), startedAt.getTime());
    assert.equal(closed?.durationSec, 0);
    assert.equal(closed?.closedBy, 'user');
  });

  it('si dio señal despues del inicio, se cierra en esa señal', async () => {
    const startedAt = at(hours(2));
    const id = openAt(startedAt, { lastSeenAt: new Date(startedAt.getTime() + 300_000) });

    const closed = await stop(id, new Date(startedAt.getTime() - hours(1)));

    assert.equal(closed?.durationSec, 300);
  });

  it('un cronometro de otro dispositivo tambien se para, con closedBy user', async () => {
    const startedAt = at(hours(2));
    const id = asOtherDevice(fx.ctx, { deviceId: 'web', name: 'Movil' }).seedSession({
      playthroughId: playthrough(),
      startedAt,
      endedAt: null,
      startedBy: 'timer',
      lastSeenAt: new Date(startedAt.getTime() + 60_000),
    });

    const closed = await stop(id, new Date(startedAt.getTime() - hours(1)));

    assert.equal(closed?.durationSec, 60);
    assert.equal(closed?.closedBy, 'user');
  });
});

describe('sessions:close sin salto de reloj: lo de siempre', () => {
  it('cierra en la hora de quien pulsa si el watcher no la sigue', async () => {
    const id = openAt(at(0));
    const closed = await stop(id, at(hours(1)));
    assert.equal(closed?.durationSec, 3600);
  });

  it('una ya cerrada no se recalcula', async () => {
    const id = openAt(at(0));
    await stop(id, at(hours(1)));
    const again = await stop(id, at(hours(5)));
    assert.equal(again?.durationSec, 3600);
  });

  it('una sesion abierta de otro PC que no es un cronometro sigue sin tocarse', async () => {
    const id = asOtherDevice(fx.ctx).seedSession({
      playthroughId: playthrough(),
      startedAt: at(0),
      endedAt: null,
    });
    const returned = await stop(id, at(hours(1)));
    assert.equal(returned?.endedAt, null);
  });
});
