import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import type { SessionsFilter } from '../../../../../../shared/types';
import {
  openQueryDb,
  seedCatalog,
  seedGame,
  seedPlaythrough,
  seedSession,
  seedUnlock,
  type QueryFixture,
} from '../../common/__tests__/fixtures';
import { getSessionUnlocks } from '../../achievements';
import { getAllSessions } from '../../sessions/read';
import { getSessionLights } from '..';

// Las luces del edificio de Sesiones: las mismas sesiones que el diario, en
// ligero, con sus juegos una vez y el instante de cada logro colgado de ellas.

const NOW = new Date(2026, 5, 15, 12, 0, 0);
const local = (m: number, d: number, h = 20, min = 0): Date => new Date(2026, m - 1, d, h, min);
const ALL: SessionsFilter<string> = { gameId: null, deviceId: null, from: null, to: null };

let fx: QueryFixture;
beforeEach(() => {
  fx = openQueryDb({ start: NOW.getTime() });
});
afterEach(() => fx.close());

function seed(): { alpha: string; beta: string; noted: string; lit: string } {
  const alpha = seedGame(fx.ctx, { title: 'Lantern Alpha' });
  const beta = seedGame(fx.ctx, { title: 'Lantern Beta' });
  const alpha1 = seedPlaythrough(fx.ctx, { gameId: alpha });
  const beta1 = seedPlaythrough(fx.ctx, { gameId: beta });
  const closed = (playthroughId: string, startedAt: Date, hours: number): string =>
    seedSession(fx.ctx, {
      playthroughId,
      startedAt,
      endedAt: new Date(startedAt.getTime() + hours * 3600_000),
    });
  const lit = closed(alpha1, local(6, 10, 21), 2);
  const noted = closed(beta1, local(6, 11, 1), 1);
  closed(alpha1, local(5, 2, 18), 4);
  fx.ctx.db.$client.prepare('UPDATE sessions SET note = ? WHERE id = ?').run('A note', noted);
  seedCatalog(fx.ctx, {
    gameId: alpha,
    items: [{ apiName: 'LIGHT', displayName: 'A light', globalPercent: 20 }],
  });
  seedUnlock(fx.ctx, {
    gameId: alpha,
    apiName: 'LIGHT',
    sessionId: lit,
    playthroughId: alpha1,
    unlockedAt: local(6, 10, 22, 15),
  });
  return { alpha, beta, noted, lit };
}

describe('getSessionLights', () => {
  it('trae cada sesión del filtro en ligero, en el orden del diario', () => {
    const { noted } = seed();
    const lights = getSessionLights(fx.ctx, ALL);
    assert.deepEqual(
      lights.sessions.map((session) => session.id),
      getAllSessions(fx.ctx).map((session) => session.id),
    );
    const note = lights.sessions.find((session) => session.id === noted);
    assert.equal(note?.hasNote, true);
    assert.equal(note?.durationSec, 3600);
    assert.equal(note?.datePrecision, 'datetime');
    assert.equal(lights.sessions.filter((session) => session.hasNote).length, 1);
    // Sin título ni nota en cada fila: los juegos van aparte, una vez.
    assert.equal('gameTitle' in (note ?? {}), false);
    assert.deepEqual(lights.games.map((game) => game.title).sort(), [
      'Lantern Alpha',
      'Lantern Beta',
    ]);
  });

  it('cuelga cada logro de su sesión, con el instante en que cayó', () => {
    const { lit } = seed();
    const lights = getSessionLights(fx.ctx, ALL);
    assert.deepEqual(lights.unlocks, [{ sessionId: lit, at: local(6, 10, 22, 15) }]);
    // Los mismos logros que la lista de la pantalla, ni uno más.
    assert.deepEqual(
      getSessionUnlocks(fx.ctx).map((unlock) => unlock.sessionId),
      lights.unlocks.map((unlock) => unlock.sessionId),
    );
  });

  it('filtra por juego y por dispositivo, y sin sesiones no mira los logros', () => {
    const { beta } = seed();
    const only = getSessionLights(fx.ctx, { ...ALL, gameId: beta });
    assert.equal(only.sessions.length, 1);
    assert.deepEqual(only.unlocks, []);
    assert.deepEqual(
      only.games.map((game) => game.id),
      [beta],
    );
    const elsewhere = getSessionLights(fx.ctx, { ...ALL, deviceId: 'another-device' });
    assert.deepEqual(elsewhere, { sessions: [], games: [], unlocks: [] });
  });
});
