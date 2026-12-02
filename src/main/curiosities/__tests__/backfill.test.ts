import assert from 'node:assert/strict';
import { afterEach, before, beforeEach, describe, it, mock } from 'node:test';
import {
  openQueryDb,
  seedCuriosities,
  seedGame,
  type QueryFixture,
} from '../../db/v2/queries/common/__tests__/fixtures';
import { hasCuriosities } from '../../db/v2/queries/loop';

// TLK-H1: pasar un juego a la biblioteca pide sus curiosidades UNA vez en la
// vida del juego, como el alta directa. Antes, un juego que volvía a la
// biblioteca (biblioteca → Plan → biblioteca) las pedía otra vez y las pagaba
// de nuevo, sustituyendo las que tenía. Doblados: electron (appDb lo importa)
// y la cola (aquí solo se mira qué se encola; nada llama a ningún modelo).

const queued: string[] = [];

mock.module('electron', {
  namedExports: { app: { getPath: (): string => '.', isPackaged: false } },
});
mock.module('../queue', {
  namedExports: {
    enqueueCuriosities: (games: { id: string }[]): void => {
      queued.push(...games.map((game) => game.id));
    },
    isCuriositiesQueueRunning: (): boolean => false,
  },
});

type Backfill = typeof import('../backfill');
let generateCuriositiesInBackground: Backfill['generateCuriositiesInBackground'];
before(async () => {
  ({ generateCuriositiesInBackground } = await import('../backfill'));
});

let fx: QueryFixture;
beforeEach(() => {
  fx = openQueryDb();
  queued.length = 0;
});
afterEach(() => fx.close());

const pendingOf = (id: string): Parameters<Backfill['generateCuriositiesInBackground']>[0] => ({
  id,
  igdbId: null,
  title: 'Invented Lantern',
  releaseYear: 2024,
  developer: null,
});

describe('curiosidades al llegar a la biblioteca', () => {
  it('un juego sin curiosidades se encola una vez', () => {
    const game = seedGame(fx.ctx, { title: 'Invented Lantern' });
    assert.equal(hasCuriosities(fx.ctx, game), false);
    assert.equal(generateCuriositiesInBackground(pendingOf(game), fx.ctx), true);
    assert.deepEqual(queued, [game]);
  });

  it('uno que ya las tiene (volvió del Plan) no las vuelve a pedir', () => {
    const game = seedGame(fx.ctx, { title: 'Invented Lantern' });
    seedCuriosities(fx.ctx, { gameId: game });
    assert.equal(hasCuriosities(fx.ctx, game), true);
    assert.equal(generateCuriositiesInBackground(pendingOf(game), fx.ctx), false);
    assert.deepEqual(queued, []);
  });

  it('una lista vacía también es una respuesta: no se repaga', () => {
    const game = seedGame(fx.ctx, { title: 'Invented Lantern' });
    seedCuriosities(fx.ctx, { gameId: game, items: [] });
    assert.equal(generateCuriositiesInBackground(pendingOf(game), fx.ctx), false);
    assert.deepEqual(queued, []);
  });
});
