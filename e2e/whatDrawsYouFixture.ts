import { seedRadarGame } from '../src/main/db/v2/queries/common/__tests__/fixtures';
import type { AfterSeed, SeedGame } from './sandbox';

// UNA BIBLIOTECA SINTÉTICA PARA EL CAPÍTULO «WHAT DRAWS YOU» (Stats › You):
// fechas de salida, notas de la crítica, etiquetas de Steam que cambian con
// los años, sagas, estudios y un Plan con juegos que pasaron a la biblioteca.
// Todo inventado; nada personal. La usan el e2e y las capturas del capítulo.

const YEAR_TAGS = [
  ['RPG', 'Story Rich', 'Open World'],
  ['RPG', 'Metroidvania', 'Story Rich'],
  ['Metroidvania', 'Roguelite', 'RPG'],
  ['Roguelite', 'Metroidvania', 'Pixel Graphics'],
  ['Roguelite', 'Deckbuilder', 'Pixel Graphics'],
] as const;
const FIRST_YEAR = 2021;
const DEVELOPERS = ['Pale Lantern Studio', 'Northgate Works', 'Tiny Orbit', 'Rook & Ferry'];
const CRITICS = [92, 87, 74, 64];
const SAGAS: Record<string, number[]> = {
  'Echo Harbor': [0, 6, 12],
  'Iron Nest': [1, 7],
  'Cinder Vale': [3, 9, 15],
  'Moss Kingdom': [4, 10],
};
/** Días entre la salida y la primera partida, por `i % 5`. */
const DELAYS = [2, 180, 800, 1500, 3000];
const PLAYED = 30;
const PROMOTED_FROM = 24;

const titleOf = (index: number): string => `Draws Game ${String(index + 1).padStart(2, '0')}`;
const startOf = (index: number): Date =>
  new Date(FIRST_YEAR + Math.floor(index / 6), (index * 2) % 12, 4);

export const whatDrawsYouLibrary = (): SeedGame[] => {
  const games: SeedGame[] = [];
  for (let index = 0; index < PLAYED; index++) {
    const started = startOf(index);
    const dropped = index % 3 === 0;
    games.push({
      title: titleOf(index),
      releaseYear: new Date(started.getTime() - DELAYS[index % 5]! * 86_400_000).getFullYear(),
      genres: ['Indie'],
      hltb: { main: 8 + (index % 6) * 5 },
      endless: index === 29,
      promotedAt:
        index >= PROMOTED_FROM ? new Date(started.getTime() - 20 * 86_400_000) : undefined,
      playthroughs: [
        {
          manualHours: 5 + ((index * 7) % 40),
          events: [
            { type: 'started', at: started, precision: 'day' },
            // Los del último año siguen en marcha salvo dos.
            ...(index < 26 || index === 27
              ? [
                  {
                    type: dropped ? ('dropped' as const) : ('completed' as const),
                    at: new Date(started.getTime() + 40 * 86_400_000),
                    precision: 'day' as const,
                  },
                ]
              : []),
          ],
        },
      ],
    });
  }
  // Entregas de sagas que tienes y no has jugado.
  games.push({ title: 'Iron Nest Origins', releaseYear: 2015 });
  games.push({ title: 'Moss Kingdom Tales', releaseYear: 2016 });
  // El Plan de hoy.
  for (let index = 0; index < 12; index++) {
    games.push({ title: `Draws Planned ${index + 1}`, planned: true, hltb: { main: 12 } });
  }
  return games;
};

export const whatDrawsYouAfterSeed: AfterSeed = (ctx, ids) => {
  const id = (title: string): string => {
    const value = ids.get(title);
    if (!value) throw new Error(`juego sin sembrar: ${title}`);
    return value;
  };
  const sagaOf = (index: number): string | null =>
    Object.entries(SAGAS).find(([, members]) => members.includes(index))?.[0] ?? null;
  for (let index = 0; index < PLAYED; index++) {
    const started = startOf(index);
    const yearTags = YEAR_TAGS[Math.min(YEAR_TAGS.length - 1, Math.floor(index / 6))]!;
    const saga = sagaOf(index);
    ctx.store.patch('game_metadata', id(titleOf(index)), {
      releaseDate: new Date(started.getTime() - DELAYS[index % 5]! * 86_400_000),
      releaseDatePrecision: 'day',
      ratingCritics: CRITICS[index % 4]!,
      ratingCriticsCount: 20,
      developer: index < 24 ? DEVELOPERS[index % 4]! : `Solo Dev ${index}`,
      steamTags: [
        { name: yearTags[0], votes: 900 - (index % 3) * 20 },
        { name: yearTags[1], votes: 700 },
        { name: yearTags[2], votes: 500 },
        { name: 'Singleplayer', votes: 300 },
      ],
      igdbCollections: saga ? [{ id: Object.keys(SAGAS).indexOf(saga) + 1, name: saga }] : [],
    });
  }
  ctx.store.patch('game_metadata', id('Iron Nest Origins'), {
    igdbCollections: [{ id: 2, name: 'Iron Nest' }],
    steamTags: [{ name: 'Strategy', votes: 400 }],
  });
  ctx.store.patch('game_metadata', id('Moss Kingdom Tales'), {
    igdbCollections: [{ id: 4, name: 'Moss Kingdom' }],
    steamTags: [{ name: 'Puzzle', votes: 400 }],
  });
  seedRadarGame(ctx, {
    igdbId: 990_001,
    title: 'Echo Harbor III',
    collectionId: 1,
    collectionName: 'Echo Harbor',
    releaseDate: new Date(2027, 1, 18),
    releaseDatePrecision: 'day',
    releaseYear: 2027,
  });
};

/** Una biblioteca mínima: el capítulo se pinta, pero cada tarjeta es una línea. */
export const tinyLibrary = (): SeedGame[] => [
  {
    title: 'Lonely Game',
    releaseYear: 2020,
    playthroughs: [
      {
        manualHours: 4,
        events: [{ type: 'started', at: new Date(2022, 2, 1), precision: 'day' }],
      },
    ],
  },
  { title: 'Lonely Planned', planned: true },
];
