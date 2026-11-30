import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { addNote } from '../../db/v2/queries/companion';
import { storeRadarDiscoveries } from '../../db/v2/queries/loop/radar';
import {
  openQueryDb,
  seedGame,
  seedPlaythrough,
  seedSession,
  seedStateEvent,
  type QueryFixture,
} from '../../db/v2/queries/common/__tests__/fixtures';
import { talkStarters } from '../starters';

// De qué hablar en una conversación vacía: todo lo que se le puede pedir, con
// un hecho detrás, uno de cada tipo en orden, sin repetir juego, sin nada
// dejado. Datos inventados.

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

const DISCOVER = { kind: 'discover' } as const;
const kinds = (): string[] => talkStarters(fx.ctx).map((starter) => starter.kind);

describe('starters', () => {
  it('con la biblioteca vacía, solo «algo que no tengas»', () => {
    assert.deepEqual(talkStarters(fx.ctx), [DISCOVER]);
  });

  it('todos los tipos, en orden, con su dato y sin repetir juego', () => {
    const playing = played('Invented Kiln', [5, 2]);
    const finished = played('Invented Lantern', [20, 12], { type: 'completed', daysAgo: 10 });
    const soon = seedGame(fx.ctx, {
      title: 'Invented Shelf',
      planned: true,
      metadata: {
        releaseDate: new Date(fx.ctx.now().getTime() + 9 * DAY),
        releaseDatePrecision: 'day',
      },
    });
    note('Uno.');
    note('Dos.');
    note('Tres.');

    assert.deepEqual(talkStarters(fx.ctx), [
      {
        kind: 'playing',
        gameId: playing,
        gameTitle: 'Invented Kiln',
        fact: { lastPlayedAt: ago(2) },
      },
      {
        kind: 'finished',
        gameId: finished,
        gameTitle: 'Invented Lantern',
        fact: { finishedAt: ago(10) },
      },
      { kind: 'plan', fact: { planCount: 1 } },
      {
        kind: 'release',
        gameId: soon,
        gameTitle: 'Invented Shelf',
        fact: { releaseDate: new Date(fx.ctx.now().getTime() + 9 * DAY), days: 9 },
      },
      // 15 de junio: el mes en curso, con las sesiones de junio.
      { kind: 'month', fact: { month: new Date(2026, 5, 1), sessions: 3 } },
      DISCOVER,
      { kind: 'notebook', fact: { noteCount: 3 } },
    ]);
  });

  it('terminado hace demasiado no cuenta; lo terminado no es «en marcha»', () => {
    played('Invented Lantern', [90], { type: 'completed', daysAgo: 80 });
    const recent = played('Invented Bell', [3], { type: 'completed', daysAgo: 1 });
    const starters = talkStarters(fx.ctx);
    assert.deepEqual(
      starters.map((s) => s.kind),
      ['finished', 'month', 'discover'],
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
    assert.deepEqual(kinds(), ['month', 'discover']);
  });

  it('en marcha: la sesión más reciente de los últimos 14 días', () => {
    played('Invented Old', [20]);
    played('Invented Kiln', [9]);
    const latest = played('Invented Bell', [6, 1]);
    const [starter] = talkStarters(fx.ctx);
    assert.equal(starter?.kind, 'playing');
    assert.equal(starter?.kind === 'playing' && starter.gameId, latest);
  });

  it('el mismo juego no sale dos veces: lo vuelto a empezar va como «en marcha»', () => {
    const both = played('Invented Lantern', [12], { type: 'completed', daysAgo: 10 });
    const replay = seedPlaythrough(fx.ctx, { gameId: both });
    seedStateEvent(fx.ctx, { playthroughId: replay, type: 'started', occurredAt: ago(3) });
    seedSession(fx.ctx, { playthroughId: replay, startedAt: ago(1) });
    const starters = talkStarters(fx.ctx);
    assert.deepEqual(
      starters.filter((s) => s.kind === 'playing' || s.kind === 'finished').map((s) => s.kind),
      ['playing'],
    );
  });

  it('sale pronto: del Plan o del radar, con día, en 30 días como mucho, el más cercano', () => {
    const at = (days: number): Date => new Date(fx.ctx.now().getTime() + days * DAY);
    seedGame(fx.ctx, {
      title: 'Invented Far',
      planned: true,
      metadata: { releaseDate: at(45), releaseDatePrecision: 'day' },
    });
    seedGame(fx.ctx, {
      title: 'Invented Vague',
      planned: true,
      metadata: { releaseDate: at(3), releaseDatePrecision: 'month' },
    });
    storeRadarDiscoveries(fx.ctx, [
      {
        igdbId: 77,
        title: 'Invented Sequel',
        coverUrl: null,
        releaseYear: 2026,
        releaseDate: at(4),
        releaseDatePrecision: 'day',
        collectionIds: [],
      },
    ]);
    const release = talkStarters(fx.ctx).find((s) => s.kind === 'release');
    assert.deepEqual(release, {
      kind: 'release',
      gameId: null,
      gameTitle: 'Invented Sequel',
      fact: { releaseDate: at(4), days: 4 },
    });
  });

  it('el mes: el anterior en sus primeros días, si se jugó', () => {
    fx.wall.set(new Date(2026, 6, 3, 12).getTime());
    played('Invented Kiln', [5, 4]);
    const month = talkStarters(fx.ctx).find((s) => s.kind === 'month');
    assert.deepEqual(month, { kind: 'month', fact: { month: new Date(2026, 5, 1), sessions: 2 } });
  });

  it('el cuaderno solo con 3 notas o más', () => {
    note('Uno.');
    note('Dos.');
    assert.deepEqual(talkStarters(fx.ctx), [DISCOVER]);
    note('Tres.');
    assert.deepEqual(talkStarters(fx.ctx), [
      DISCOVER,
      { kind: 'notebook', fact: { noteCount: 3 } },
    ]);
  });
});
