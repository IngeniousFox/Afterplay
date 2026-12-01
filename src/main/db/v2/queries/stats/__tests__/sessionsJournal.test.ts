import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { startOfDayMs } from '../../../../../../shared/dateMath';
import { buildSessionStats, recordsFor } from '../../../../../../shared/domain/sessionStats';
import type { SessionsFilter } from '../../../../../../shared/types';
import {
  openQueryDb,
  seedGame,
  seedPlaythrough,
  seedSession,
  type QueryFixture,
} from '../../common/__tests__/fixtures';
import { getAllSessions } from '../../sessions/read';
import { getSessionsJournal, getSessionsSummary } from '..';

// El diario de la pestaña Sessions: tramos de días enteros con cursor, los
// filtros (juego, dispositivo y ventana) y el resumen, que tiene que decir lo
// mismo que las reglas de Stats sobre las mismas sesiones.

const NOW = new Date(2026, 5, 15, 12, 0, 0);
const local = (y: number, m: number, d: number, h = 20, min = 0): Date =>
  new Date(y, m - 1, d, h, min);
const ALL: SessionsFilter<string> = { gameId: null, deviceId: null, from: null, to: null };

let fx: QueryFixture;
beforeEach(() => {
  fx = openQueryDb({ start: NOW.getTime() });
});
afterEach(() => fx.close());

function seed(): { hollow: string; celeste: string } {
  const hollow = seedGame(fx.ctx, { title: 'Hollow Knight' });
  const celeste = seedGame(fx.ctx, { title: 'Celeste' });
  const hollow1 = seedPlaythrough(fx.ctx, { gameId: hollow });
  const celeste1 = seedPlaythrough(fx.ctx, { gameId: celeste });
  const closed = (
    playthroughId: string,
    startedAt: Date,
    hours: number,
    deviceId?: string,
  ): void => {
    seedSession(fx.ctx, {
      playthroughId,
      startedAt,
      endedAt: new Date(startedAt.getTime() + hours * 3600_000),
      ...(deviceId ? { deviceId } : {}),
    });
  };
  // Tres sesiones el 10 de junio (un día que no se puede partir), dos el 9 y
  // una suelta en mayo, otra en enero.
  closed(hollow1, local(2026, 6, 10, 9), 1);
  closed(celeste1, local(2026, 6, 10, 14), 2);
  closed(hollow1, local(2026, 6, 10, 21), 3);
  closed(celeste1, local(2026, 6, 9, 20), 0.5);
  closed(hollow1, local(2026, 6, 9, 22), 1.5);
  closed(celeste1, local(2026, 5, 2, 18), 4);
  closed(hollow1, local(2026, 1, 20, 18), 2);
  return { hollow, celeste };
}

describe('diario de Sesiones', () => {
  it('trae días enteros y encadena los tramos sin perder ni repetir sesiones', () => {
    seed();
    const seen: string[] = [];
    let before: Date | null = null;
    const chunks: number[] = [];
    for (let guard = 0; guard < 10; guard++) {
      const page = getSessionsJournal(fx.ctx, { ...ALL, before, minSessions: 2 });
      chunks.push(page.items.length);
      seen.push(...page.items.map((item) => item.id));
      assert.equal(page.total, 7);
      // Todas las del último día del tramo están dentro.
      const last = page.items.at(-1);
      if (last) {
        const day = startOfDayMs(last.startedAt);
        const sameDay = getAllSessions(fx.ctx).filter(
          (session) => startOfDayMs(session.startedAt) === day,
        );
        for (const session of sameDay) assert.ok(page.items.some((item) => item.id === session.id));
      }
      if (page.nextBefore === null) break;
      before = page.nextBefore;
    }
    // Con minSessions 2, el primer tramo ya se lleva el 10 de junio entero (3).
    assert.equal(chunks[0], 3);
    assert.deepEqual(
      seen,
      getAllSessions(fx.ctx).map((session) => session.id),
    );
  });

  it('filtra por juego, dispositivo y ventana', () => {
    const { celeste } = seed();
    const june = { from: new Date(2026, 5, 1), to: new Date(2026, 6, 1) };
    const page = getSessionsJournal(fx.ctx, {
      ...ALL,
      gameId: celeste,
      ...june,
      before: null,
      minSessions: 40,
    });
    assert.deepEqual(
      page.items.map((item) => item.gameTitle),
      ['Celeste', 'Celeste'],
    );
    assert.equal(page.total, 2);
    assert.equal(page.nextBefore, null);

    const elsewhere = getSessionsJournal(fx.ctx, {
      ...ALL,
      deviceId: 'another-device',
      before: null,
      minSessions: 40,
    });
    assert.equal(elsewhere.total, 0);
    assert.deepEqual(elsewhere.items, []);
  });

  it('el resumen dice lo mismo que las reglas de Stats', () => {
    seed();
    const summary = getSessionsSummary(fx.ctx, ALL, NOW);
    const stats = buildSessionStats(getAllSessions(fx.ctx), NOW);
    const records = recordsFor(stats, 'all');
    assert.equal(summary.sessions, 7);
    assert.equal(summary.games, 2);
    assert.equal(summary.seconds, 14 * 3600);
    assert.equal(summary.longest?.durationSec, records.longest?.durationSec);
    assert.equal(summary.longest?.gameTitle, records.longest?.gameTitle);
    assert.equal(summary.streak.longest, 2);
    assert.equal(summary.topGames[0]?.gameTitle, 'Hollow Knight');
    assert.equal(summary.topGames[0]?.seconds, 7.5 * 3600);
    assert.equal(summary.hourSeconds[21], 3 * 3600);
    // El 10 de junio lo protagoniza Hollow Knight (4 h frente a 2 h).
    const june10 = summary.days.find((day) => day.dayMs === startOfDayMs(local(2026, 6, 10)));
    assert.equal(june10?.top.gameTitle, 'Hollow Knight');
    assert.equal(june10?.sessions, 3);
    assert.equal(june10?.seconds, 6 * 3600);

    const may = getSessionsSummary(
      fx.ctx,
      { ...ALL, from: new Date(2026, 4, 1), to: new Date(2026, 5, 1) },
      NOW,
    );
    assert.equal(may.sessions, 1);
    assert.equal(may.days.length, 1);
  });
});

// SES-H16: con la regla de los pisos (06:00 a 06:00), el diario cuenta igual
// que el marcador del edificio: una sesión de las 02:59 del 1 de noviembre es
// del 31 de octubre; una con solo el día va por su fecha; las de solo el mes
// solo entran si se piden.
describe('diario de Sesiones con la regla de los pisos', () => {
  const novemberFloors = (coarse: ('month' | 'year')[]): SessionsFilter<string> => ({
    ...ALL,
    from: local(2026, 11, 1, 0),
    to: local(2026, 12, 1, 0),
    floors: { timedFrom: local(2026, 11, 1, 6), timedTo: local(2026, 12, 1, 6), coarse },
  });

  function seedEdges(): Record<string, string> {
    const game = seedGame(fx.ctx, { title: 'Lantern Hollow' });
    const run = seedPlaythrough(fx.ctx, { gameId: game });
    const add = (startedAt: Date, datePrecision?: 'day' | 'month'): string =>
      seedSession(fx.ctx, {
        playthroughId: run,
        startedAt,
        endedAt: new Date(startedAt.getTime() + 120_000),
        ...(datePrecision ? { datePrecision, source: 'legacy_manual' as const } : {}),
      });
    return {
      octoberNight: add(local(2026, 11, 1, 2, 59)),
      novemberFirst: add(local(2026, 11, 1, 6, 1)),
      lastNight: add(local(2026, 12, 1, 3, 0)),
      decemberFirst: add(local(2026, 12, 1, 7, 0)),
      novemberDay: add(local(2026, 11, 1, 0), 'day'),
      decemberDay: add(local(2026, 12, 1, 0), 'day'),
      novemberMonth: add(local(2026, 11, 1, 0), 'month'),
    };
  }

  it('takes a timed session by its 06:00 floor and a day-only one by its date', () => {
    const ids = seedEdges();
    const page = getSessionsJournal(fx.ctx, {
      ...novemberFloors([]),
      before: null,
      minSessions: 50,
    });
    const got = new Set(page.items.map((item) => item.id));
    assert.deepEqual([...got].sort(), [ids.novemberFirst, ids.lastNight, ids.novemberDay].sort());
    assert.equal(page.total, 3);
  });

  it('adds month-only entries when asked', () => {
    const ids = seedEdges();
    const page = getSessionsJournal(fx.ctx, {
      ...novemberFloors(['month']),
      before: null,
      minSessions: 50,
    });
    assert.ok(page.items.some((item) => item.id === ids.novemberMonth));
    assert.equal(page.total, 4);
  });

  it('cuts a chunk at 06:00, so a floor is never split between two chunks', () => {
    const game = seedGame(fx.ctx, { title: 'Night Ferry' });
    const run = seedPlaythrough(fx.ctx, { gameId: game });
    for (const at of [
      local(2026, 11, 10, 3),
      local(2026, 11, 9, 23),
      local(2026, 11, 9, 7),
      local(2026, 11, 8, 20),
    ]) {
      seedSession(fx.ctx, {
        playthroughId: run,
        startedAt: at,
        endedAt: new Date(at.getTime() + 60_000),
      });
    }
    const page = getSessionsJournal(fx.ctx, {
      ...novemberFloors([]),
      before: null,
      minSessions: 1,
    });
    assert.equal(page.items.length, 3);
    assert.equal(page.nextBefore?.getTime(), local(2026, 11, 9, 6).getTime());
  });
});
