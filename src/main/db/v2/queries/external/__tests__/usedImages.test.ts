import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  openQueryDb,
  seedCatalog,
  seedGame,
  seedRadarGame,
  type QueryFixture,
} from '../../common/__tests__/fixtures';
import { collectUsedImages } from '../usedImages';

// ¿Qué imágenes de la caché siguen en uso? Lo que no salga de aquí lo borra
// «Clean up» de Ajustes (AJU-H5): cada clase de referencia tiene su caso.

let fx: QueryFixture;
beforeEach(() => {
  fx = openQueryDb();
});
afterEach(() => fx.close());

const keys = (): string[] =>
  collectUsedImages(fx.ctx)
    .map((image) => `${image.type}:${image.url}`)
    .sort();

describe('collectUsedImages', () => {
  it('counts both the override and the fetched cover and hero of a live game', () => {
    seedGame(fx.ctx, {
      title: 'Lamp Street',
      coverOverride: 'https://img.test/cover-own.png',
      heroOverride: 'https://img.test/hero-own.png',
      metadata: { coverUrl: 'https://img.test/cover.png', heroUrl: 'https://img.test/hero.png' },
    });
    assert.deepEqual(keys(), [
      'covers:https://img.test/cover-own.png',
      'covers:https://img.test/cover.png',
      'heroes:https://img.test/hero-own.png',
      'heroes:https://img.test/hero.png',
    ]);
  });

  it('counts a planned game like any other game', () => {
    seedGame(fx.ctx, {
      title: 'Someday Tower',
      planned: true,
      metadata: { coverUrl: 'https://img.test/planned.png' },
    });
    assert.deepEqual(keys(), ['covers:https://img.test/planned.png']);
  });

  it('counts both achievement icons, only for items with a colour icon', () => {
    const gameId = seedGame(fx.ctx, { title: 'Icon Harbour' });
    seedCatalog(fx.ctx, {
      gameId,
      items: [
        {
          apiName: 'A',
          iconUrl: 'https://img.test/a.png',
          iconGrayUrl: 'https://img.test/a-gray.png',
        },
        { apiName: 'B', iconUrl: null, iconGrayUrl: 'https://img.test/b-gray.png' },
      ],
    });
    assert.deepEqual(keys(), [
      'achievements:https://img.test/a-gray.png',
      'achievements:https://img.test/a.png',
    ]);
  });

  it('counts the covers of the radar (Plan, Upcoming), dismissed ones included', () => {
    seedRadarGame(fx.ctx, { igdbId: 1, title: 'Sequel One', coverUrl: 'https://img.test/r1.png' });
    seedRadarGame(fx.ctx, {
      igdbId: 2,
      title: 'Sequel Two',
      coverUrl: 'https://img.test/r2.png',
      dismissedAt: new Date(),
    });
    seedRadarGame(fx.ctx, { igdbId: 3, title: 'Sequel Three', coverUrl: null });
    assert.deepEqual(keys(), ['covers:https://img.test/r1.png', 'covers:https://img.test/r2.png']);
  });

  it('leaves out a deleted game and its achievement icons', () => {
    const gameId = seedGame(fx.ctx, {
      title: 'Gone Pier',
      metadata: { coverUrl: 'https://img.test/gone.png' },
    });
    seedCatalog(fx.ctx, { gameId, items: [{ apiName: 'A', iconUrl: 'https://img.test/x.png' }] });
    fx.ctx.store.remove('games', gameId);
    assert.deepEqual(keys(), []);
  });

  it('lists a shared image once', () => {
    for (const title of ['Twin A', 'Twin B']) {
      seedGame(fx.ctx, { title, metadata: { coverUrl: 'https://img.test/shared.png' } });
    }
    seedRadarGame(fx.ctx, { igdbId: 9, title: 'Twin C', coverUrl: 'https://img.test/shared.png' });
    assert.deepEqual(keys(), ['covers:https://img.test/shared.png']);
  });
});
