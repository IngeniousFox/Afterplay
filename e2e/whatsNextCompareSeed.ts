import { seedRadarGame, seedSpendEvent } from '../src/main/db/v2/queries/common/__tests__/fixtures';
import type { AfterSeed, SeedGame } from './sandbox';

// UNA BIBLIOTECA SINTÉTICA PARA «WHAT'S NEXT» Y COMPARE (e2e y capturas).
// Inventada, con la forma de la real: años de estados fechados y horas a
// mano, compras desde hace años, unas semanas de sesiones medidas, Up next
// con estimaciones, sagas con entregas anunciadas en el radar.

const DAY_MS = 86_400_000;
const GENRES = ['Role-playing (RPG)', 'Adventure', 'Platform', 'Indie', 'Strategy'];
const TAGS = [
  ['RPG', 'Story Rich', 'Open World'],
  ['Metroidvania', 'Pixel Graphics', 'Platformer'],
  ['Roguelite', 'Action', 'Pixel Graphics'],
  ['Strategy', 'Turn-Based', 'Tactical'],
  ['Adventure', 'Atmospheric', 'Story Rich'],
];

export const whatsNextCompareSeed = (
  now: Date = new Date(),
): { games: SeedGame[]; afterSeed: AfterSeed } => {
  const ago = (days: number, hour = 20): Date => {
    const date = new Date(now.getTime() - days * DAY_MS);
    date.setHours(hour, 0, 0, 0);
    return date;
  };
  const year = now.getFullYear();
  const games: SeedGame[] = [];

  // 30 partidas cerradas a lo largo de cinco años: tasas, ratio y años.
  for (let index = 0; index < 30; index++) {
    // Cinco años, el actual incluido (si su cierre cae en el pasado).
    const month = index % 5 === 0 ? index % 3 : index % 10;
    const closedYear =
      new Date(year - (index % 5), month + 1, 20) > now ? year - 1 : year - (index % 5);
    const finished = index % 4 !== 0;
    const hltb = 8 + (index % 7) * 6;
    games.push({
      title: `Archive Game ${String(index + 1).padStart(2, '0')}`,
      releaseYear: closedYear - (index % 6),
      genres: [GENRES[index % GENRES.length]],
      hltb: { main: hltb },
      playthroughs: [
        {
          manualHours: Math.round(
            hltb * (finished ? 1 + (index % 3) * 0.2 : 0.3 + (index % 4) * 0.1),
          ),
          events: [
            { type: 'started', at: new Date(closedYear, month, 3), precision: 'day' },
            {
              type: finished ? 'completed' : 'dropped',
              at: new Date(closedYear, month + 1, 20),
              precision: 'day',
            },
          ],
        },
      ],
    });
  }

  // Lo que estás jugando: dos con sesiones medidas recientes, uno parado desde hace años.
  const measured = (
    count: number,
    firstDaysAgo: number,
    hours: number,
  ): { at: Date; hours: number }[] =>
    Array.from({ length: count }, (_, n) => ({
      at: ago(firstDaysAgo - n * 2, 19 + (n % 4)),
      hours: hours + (n % 3) * 0.4,
    }));
  games.push(
    {
      title: 'Lantern Road',
      releaseYear: year - 2,
      genres: ['Role-playing (RPG)'],
      hltb: { main: 30 },
      playthroughs: [
        {
          events: [{ type: 'started', at: ago(26), precision: 'day' }],
          sessions: measured(10, 24, 1.4),
        },
      ],
    },
    {
      title: 'Tidebreaker',
      releaseYear: year - 1,
      genres: ['Platform'],
      hltb: { main: 14 },
      playthroughs: [
        {
          events: [{ type: 'started', at: ago(12), precision: 'day' }],
          sessions: measured(5, 11, 1.1),
        },
      ],
    },
    {
      title: 'Cinder Vale',
      releaseYear: 2015,
      genres: ['Adventure'],
      hltb: { main: 40 },
      playthroughs: [
        {
          manualHours: 6,
          events: [{ type: 'started', at: new Date(year - 6, 3, 2), precision: 'day' }],
        },
      ],
    },
  );

  // Una saga con dos entregas tuyas (y una tercera anunciada) y otra de una sola.
  games.push(
    {
      title: 'Moss Kingdom',
      releaseYear: 2017,
      genres: ['Platform'],
      hltb: { main: 12 },
      playthroughs: [
        {
          manualHours: 14,
          events: [
            { type: 'started', at: new Date(year - 4, 1, 2), precision: 'day' },
            { type: 'completed', at: new Date(year - 4, 2, 9), precision: 'day' },
          ],
        },
      ],
    },
    {
      title: 'Moss Kingdom II',
      releaseYear: 2021,
      genres: ['Platform'],
      hltb: { main: 15 },
      playthroughs: [
        {
          manualHours: 16,
          events: [
            { type: 'started', at: new Date(year - 2, 5, 2), precision: 'day' },
            { type: 'completed', at: new Date(year - 2, 6, 9), precision: 'day' },
          ],
        },
      ],
    },
    { title: 'Iron Nest', releaseYear: 2019, genres: ['Strategy'], hltb: { main: 25 } },
  );

  // Comprados y sin tocar, de hace meses a hace años.
  for (const [index, title] of [
    'Shelf Starfold',
    'Shelf Glass Harbor',
    'Shelf Quiet Signal',
    'Shelf Ember Atlas',
    'Shelf Paper Moons',
    'Shelf Old Lighthouse',
  ].entries()) {
    games.push({
      title,
      releaseYear: 2014 + index,
      genres: [GENRES[index % 5]],
      hltb: { main: 10 + index * 4 },
    });
  }

  // El Plan: tres fijados en Up next y unos cuantos en la cola.
  const pinned: [string, number][] = [
    ['Hollow Pines', 31],
    ['Neon Courier', 46],
    ['Velvet Orbit', 18],
  ];
  pinned.forEach(([title, main], index) =>
    games.push({
      title,
      planned: true,
      pinnedAt: ago(30 - index),
      genres: [GENRES[index]],
      hltb: { main },
    }),
  );
  for (let index = 0; index < 6; index++)
    games.push({
      title: `Planned Game ${index + 1}`,
      planned: true,
      genres: [GENRES[index % 5]],
      hltb: { main: 12 + index * 7 },
    });

  const afterSeed: AfterSeed = (ctx, gameIds) => {
    const metadataId = (gameId: string): string =>
      (
        ctx.db.$client.prepare(`SELECT id FROM game_metadata WHERE gameId = ?`).get(gameId) as {
          id: string;
        }
      ).id;
    const patchMetadata = (title: string, values: Record<string, unknown>): void => {
      const gameId = gameIds.get(title);
      if (gameId) ctx.store.patch('game_metadata', metadataId(gameId), values);
    };
    // Etiquetas de Steam para la huella de cada año.
    for (const [title] of gameIds) {
      const index = Number(/(\d+)$/.exec(title)?.[1] ?? title.length) % TAGS.length;
      patchMetadata(title, {
        steamTags: TAGS[index].map((name, position) => ({ name, votes: 300 - position * 80 })),
      });
    }
    patchMetadata('Moss Kingdom', { igdbCollections: [{ id: 501, name: 'Moss Kingdom' }] });
    patchMetadata('Moss Kingdom II', { igdbCollections: [{ id: 501, name: 'Moss Kingdom' }] });
    patchMetadata('Iron Nest', { igdbCollections: [{ id: 502, name: 'Iron Nest' }] });
    seedRadarGame(ctx, {
      igdbId: 90_001,
      title: 'Moss Kingdom III',
      collectionId: 501,
      collectionName: 'Moss Kingdom',
      releaseDate: new Date(now.getTime() + 140 * DAY_MS),
      releaseDatePrecision: 'day',
      releaseYear: new Date(now.getTime() + 140 * DAY_MS).getFullYear(),
    });
    seedRadarGame(ctx, {
      igdbId: 90_002,
      title: 'Iron Nest: Origins',
      collectionId: 502,
      collectionName: 'Iron Nest',
      releaseYear: year + 1,
    });

    // Compras: los de la estantería y la mitad del archivo.
    let index = 0;
    let shelfIndex = 0;
    for (const [title, gameId] of gameIds) {
      index++;
      const shelf = title.startsWith('Shelf');
      if (!shelf && !(title.startsWith('Archive') && index % 2 === 0)) continue;
      seedSpendEvent(ctx, {
        gameId,
        amount: 9.99 + ((index * 7) % 40),
        occurredAt: shelf
          ? ago(90 + shelfIndex++ * 280)
          : new Date(year - 1 - (index % 5), index % 12, 5),
      });
    }
  };

  return { games, afterSeed };
};
