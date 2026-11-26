import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { addNote } from '../../db/v2/queries/companion';
import {
  openQueryDb,
  seedGame,
  seedPlaythrough,
  seedSession,
  seedStateEvent,
  type QueryFixture,
} from '../../db/v2/queries/common/__tests__/fixtures';
import { talkStarters } from '../starters';

// De qué hablar en una conversación vacía: solo hechos de la biblioteca, uno
// de cada tipo en orden, sin repetir juego, sin nada dejado. Datos inventados.

const DAY = 24 * 60 * 60 * 1000;
let fx: QueryFixture;
beforeEach(() => {
  fx = openQueryDb();
  fx.wall.set(Date.UTC(2026, 5, 15, 12));
});
afterEach(() => fx.close());

const ago = (days: number): Date => new Date(fx.ctx.now().getTime() - days * DAY);

/** Un juego jugado: sesiones esos días atrás y, si se dice, cómo acabó. */
function played(
  title: string,
  sessionDaysAgo: number[],
  ending?: { type: 'completed' | 'dropped' | 'on_hold'; daysAgo: number },
): string {
  const gameId = seedGame(fx.ctx, { title, addedAt: ago(200) });
  const pt = seedPlaythrough(fx.ctx, { gameId });
  const first = Math.max(...sessionDaysAgo, ending?.daysAgo ?? 0);
  seedStateEvent(fx.ctx, { playthroughId: pt, type: 'started', occurredAt: ago(first + 0.5) });
  for (const days of sessionDaysAgo)
    seedSession(fx.ctx, { playthroughId: pt, startedAt: ago(days) });
  if (ending)
    seedStateEvent(fx.ctx, {
      playthroughId: pt,
      type: ending.type,
      occurredAt: ago(ending.daysAgo),
    });
  return gameId;
}

function note(text: string): void {
  addNote(fx.ctx, { text, section: 'pulls_you_in', originKind: 'talk' });
}

describe('starters', () => {
  it('nada si la biblioteca está vacía', () => {
    assert.deepEqual(talkStarters(fx.ctx), []);
  });

  it('los cuatro tipos, en orden, con su dato', () => {
    const finished = played('Invented Lantern', [20, 12], { type: 'completed', daysAgo: 10 });
    const playing = played('Invented Kiln', [5, 2]);
    const planned = seedGame(fx.ctx, { title: 'Invented Shelf', planned: true });
    note('Uno.');
    note('Dos.');
    note('Tres.');

    assert.deepEqual(talkStarters(fx.ctx), [
      {
        kind: 'finished',
        gameId: finished,
        gameTitle: 'Invented Lantern',
        fact: { finishedAt: ago(10) },
      },
      {
        kind: 'playing',
        gameId: playing,
        gameTitle: 'Invented Kiln',
        fact: { lastPlayedAt: ago(2) },
      },
      { kind: 'plan', gameId: planned, gameTitle: 'Invented Shelf', fact: { planPosition: 1 } },
      { kind: 'notebook', fact: { noteCount: 3 } },
    ]);
  });

  it('terminado hace demasiado no cuenta; lo terminado no es «en marcha»', () => {
    played('Invented Lantern', [90], { type: 'completed', daysAgo: 80 });
    const recent = played('Invented Bell', [3], { type: 'completed', daysAgo: 1 });
    const starters = talkStarters(fx.ctx);
    assert.deepEqual(
      starters.map((s) => s.kind),
      ['finished'],
      'el terminado ayer no vuelve como «en marcha»',
    );
    assert.equal(starters[0]?.kind === 'finished' && starters[0].gameId, recent);
  });

  it('lo dejado no sale nunca: ni terminado-y-dejado ni jugado-y-dejado', () => {
    played('Invented Lantern', [3], { type: 'dropped', daysAgo: 1 });
    const gameId = played('Invented Bell', [12], { type: 'completed', daysAgo: 10 });
    const pt = seedPlaythrough(fx.ctx, { gameId });
    seedStateEvent(fx.ctx, { playthroughId: pt, type: 'started', occurredAt: ago(4) });
    seedSession(fx.ctx, { playthroughId: pt, startedAt: ago(4) });
    seedStateEvent(fx.ctx, { playthroughId: pt, type: 'dropped', occurredAt: ago(3) });
    assert.deepEqual(talkStarters(fx.ctx), []);
  });

  it('en marcha: la sesión más reciente de los últimos 14 días', () => {
    played('Invented Old', [20]);
    played('Invented Kiln', [9]);
    const latest = played('Invented Bell', [6, 1]);
    const [starter] = talkStarters(fx.ctx);
    assert.equal(starter?.kind, 'playing');
    assert.equal(starter?.kind === 'playing' && starter.gameId, latest);
  });

  it('el mismo juego no sale dos veces: se pasa al siguiente', () => {
    // Terminado hace poco y vuelto a empezar (otra partida, jugada ayer): solo como terminado.
    const both = played('Invented Lantern', [12], { type: 'completed', daysAgo: 10 });
    const replay = seedPlaythrough(fx.ctx, { gameId: both });
    seedStateEvent(fx.ctx, { playthroughId: replay, type: 'started', occurredAt: ago(3) });
    seedSession(fx.ctx, { playthroughId: replay, startedAt: ago(1) });
    const other = played('Invented Kiln', [4]);
    const starters = talkStarters(fx.ctx);
    assert.deepEqual(
      starters.map((s) => (s.kind === 'notebook' ? null : s.gameId)),
      [both, other],
    );
  });

  it('Plan: el primero (fijados delante) que no se ha empezado nunca', () => {
    const pinned = seedGame(fx.ctx, {
      title: 'Invented Pinned',
      addedAt: ago(30),
      planned: { pinnedAt: ago(5) },
    });
    // Ya empezado alguna vez (tiene un playthrough con estado y sesión).
    const pt = seedPlaythrough(fx.ctx, { gameId: pinned });
    seedStateEvent(fx.ctx, { playthroughId: pt, type: 'started', occurredAt: ago(200) });
    seedSession(fx.ctx, { playthroughId: pt, startedAt: ago(200) });
    const fresh = seedGame(fx.ctx, { title: 'Invented Fresh', addedAt: ago(1), planned: true });
    seedGame(fx.ctx, { title: 'Invented Older', addedAt: ago(10), planned: true });
    assert.deepEqual(talkStarters(fx.ctx), [
      { kind: 'plan', gameId: fresh, gameTitle: 'Invented Fresh', fact: { planPosition: 2 } },
    ]);
  });

  it('el cuaderno solo con 3 notas o más', () => {
    note('Uno.');
    note('Dos.');
    assert.deepEqual(talkStarters(fx.ctx), []);
    note('Tres.');
    assert.deepEqual(talkStarters(fx.ctx), [{ kind: 'notebook', fact: { noteCount: 3 } }]);
  });
});
