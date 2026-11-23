import { seedSpendEvent } from '../src/main/db/v2/queries/common/__tests__/fixtures';
import { howYouFinishLibrary } from './howYouFinishFixture';
import type { AfterSeed, SeedGame } from './sandbox';

// LAS BIBLIOTECAS SINTÉTICAS de los datos de Stats fuera de Stats (ficha,
// aviso de sesión, Home y Plan): la de «How you finish» (años de partidas
// cerradas con HLTB y unos meses de sesiones medidas) más unas compras, una
// saga y dos juegos en el Plan. Y una mínima, sin muestra para nada. Todo
// inventado: nada personal.

/** El juego empezado de la ficha: Role-playing, con sesiones medidas. */
export const FOR_YOU_GAME = 'Measured Run 1';
/** El juego del Plan con HLTB y género con ratio propio. */
export const PLAN_GAME = 'Planned Voyage';

export const richLibrary = (now = new Date()): SeedGame[] => [
  ...howYouFinishLibrary(now),
  {
    title: PLAN_GAME,
    planned: true,
    releaseYear: 2024,
    genres: ['Role-playing (RPG)'],
    hltb: { main: 30 },
  },
  {
    title: 'Planned Detour',
    planned: true,
    releaseYear: 2023,
    genres: ['Platform'],
    hltb: { main: 8 },
  },
];

/** Compras de una docena de partidas archivadas y una saga de tres entregas. */
export const seedRichExtras: AfterSeed = (ctx, gameIds) => {
  for (let index = 0; index < 12; index++) {
    const gameId = gameIds.get(`Archive Run ${String(index + 1).padStart(2, '0')}`);
    if (gameId)
      seedSpendEvent(ctx, {
        gameId,
        amount: 9.99 + index * 3,
        occurredAt: new Date(2014, index, 2),
      });
  }
  const measured = gameIds.get(FOR_YOU_GAME);
  if (measured)
    seedSpendEvent(ctx, { gameId: measured, amount: 29.99, occurredAt: new Date(2026, 6, 2) });
  const saga = [FOR_YOU_GAME, 'Archive Run 01', 'Archive Run 06'];
  for (const title of saga) {
    const gameId = gameIds.get(title);
    if (gameId)
      ctx.store.patch('game_metadata', gameId, {
        igdbCollections: [{ id: 41, name: 'Ember Road' }],
      });
  }
};

/** Tres juegos sin historia: ninguna pieza tiene muestra. */
export const thinLibrary = (): SeedGame[] => [
  {
    title: 'Lonely Start',
    releaseYear: 2022,
    genres: ['Adventure'],
    hltb: { main: 12 },
    playthroughs: [
      {
        manualHours: 3,
        events: [{ type: 'started', at: new Date(2026, 9, 1), precision: 'day' }],
        sessions: [{ at: new Date(2026, 9, 2, 20), hours: 1.5 }],
      },
    ],
  },
  {
    title: 'Lonely Finish',
    releaseYear: 2019,
    genres: ['Adventure'],
    hltb: { main: 9 },
    playthroughs: [
      {
        manualHours: 11,
        events: [
          { type: 'started', at: new Date(2020, 1, 1), precision: 'day' },
          { type: 'completed', at: new Date(2020, 2, 1), precision: 'day' },
        ],
      },
    ],
  },
  {
    title: 'Lonely Plan',
    planned: true,
    releaseYear: 2024,
    genres: ['Adventure'],
    hltb: { main: 20 },
  },
];
