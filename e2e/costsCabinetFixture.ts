import {
  seedCatalog,
  seedSpendEvent,
  seedUnlock,
} from '../src/main/db/v2/queries/common/__tests__/fixtures';
import type { AfterSeed, SeedGame } from './sandbox';

// BIBLIOTECA SINTÉTICA para «What it costs» y «The cabinet» (Stats → You): la
// forma de la real (compras con fecha de día desde 2012, horas a mano, estados
// fechados y logros fiables de varios años), con nombres inventados. La usan
// el e2e (`stats-costs-cabinet.spec.ts`) y las capturas
// (`shots/stats-costs-cabinet-shots.spec.ts`).

const GENRES = ['Role-playing (RPG)', 'Adventure', 'Platform', 'Shooter', 'Strategy'];

/** Juegos comprados: 24 jugados tras la compra (unos días, meses o años) y 6 dejados pronto. */
export const costsLibrary = (): SeedGame[] => {
  const games: SeedGame[] = [];
  for (let index = 0; index < 24; index++) {
    const year = 2013 + (index % 13);
    // Unos se empiezan el mismo mes de la compra; otros, meses después.
    const startMonth = (index % 12) + (index % 5 === 4 ? 7 : index % 5 === 3 ? 2 : 0);
    games.push({
      title: `Ledger Game ${String(index + 1).padStart(2, '0')}`,
      releaseYear: year - 1,
      genres: [GENRES[index % GENRES.length]],
      hltb: { main: 10 + (index % 7) * 6 },
      playthroughs: [
        {
          manualHours: 3 + ((index * 11) % 90),
          origin: 'Purchased',
          events: [
            // La compra es el día 2 del mes; el inicio, días o meses después.
            {
              type: 'started',
              at: new Date(year, startMonth, 3 + ((index * 5) % 20)),
              precision: 'day',
            },
            {
              type: index % 4 === 0 ? 'dropped' : 'completed',
              at: new Date(year, startMonth + 3, 10),
              precision: 'day',
            },
          ],
        },
      ],
    });
  }
  for (let index = 0; index < 6; index++) {
    games.push({
      title: `Shelf Game ${index + 1}`,
      releaseYear: 2015 + index,
      genres: [GENRES[index % GENRES.length]],
      hltb: { main: 25 + index * 5 },
      playthroughs: [
        {
          manualHours: 0.5 + index * 0.25,
          origin: 'Purchased',
          events: [
            { type: 'started', at: new Date(2016 + index, 5, 20), precision: 'day' },
            { type: 'dropped', at: new Date(2016 + index, 6, 2), precision: 'day' },
          ],
        },
      ],
    });
  }
  return games;
};

/** Los dos juegos de logros: uno de 2019 y otro de 2021, con inicio y fin fechados. */
export const cabinetLibrary = (): SeedGame[] => [
  {
    title: 'Trophy Saga',
    releaseYear: 2018,
    genres: ['Adventure'],
    hltb: { main: 30 },
    playthroughs: [
      {
        manualHours: 40,
        events: [
          { type: 'started', at: new Date(2019, 0, 1), precision: 'day' },
          { type: 'completed', at: new Date(2019, 2, 1), precision: 'day' },
        ],
      },
    ],
  },
  {
    title: 'Medal Quest',
    releaseYear: 2020,
    genres: ['Platform'],
    hltb: { main: 15 },
    playthroughs: [
      {
        manualHours: 18,
        events: [
          { type: 'started', at: new Date(2021, 3, 1), precision: 'day' },
          { type: 'completed', at: new Date(2021, 4, 20), precision: 'day' },
        ],
      },
    ],
  },
  // Tres más con logros y horas, para «Achievements per hour» (E2): uno con
  // la lista entera (lo persigues) y dos a medias.
  ...['Badge Hunt A', 'Badge Hunt B', 'Badge Hunt C'].map(
    (title, index): SeedGame => ({
      title,
      releaseYear: 2017,
      genres: ['Puzzle'],
      playthroughs: [{ manualHours: 6 + index * 10 }],
    }),
  ),
];

/** Compras de los juegos del libro de cuentas: día 2 del mes del inicio, picos en junio y noviembre. */
export const seedPurchases: AfterSeed = (ctx, gameIds) => {
  let index = 0;
  for (const [title, gameId] of gameIds) {
    if (title.startsWith('Ledger Game')) {
      const n = Number(title.slice(-2)) - 1;
      const year = 2013 + (n % 13);
      seedSpendEvent(ctx, {
        gameId,
        amount: 4.99 + ((n * 7) % 45),
        occurredAt: new Date(year, n % 12, 2),
      });
    } else if (title.startsWith('Shelf Game')) {
      seedSpendEvent(ctx, {
        gameId,
        amount: 19.99 + index * 5,
        occurredAt: new Date(2016 + index, index % 2 === 0 ? 5 : 10, 18),
      });
      index++;
    }
  }
};

/** Logros fiables con rareza: 24 en Trophy Saga (2019) y 10 en Medal Quest (2021). */
export const seedFeats: AfterSeed = (ctx, gameIds) => {
  const feats = [
    { title: 'Trophy Saga', count: 24, size: 24, start: new Date(2019, 0, 4), stepDays: 2 },
    { title: 'Medal Quest', count: 10, size: 10, start: new Date(2021, 3, 3), stepDays: 4 },
    // Comunes (35 % o más): no cambian la hazaña más rara de ningún año.
    { title: 'Badge Hunt A', count: 10, size: 10, start: new Date(2019, 5, 1), stepDays: 1 },
    { title: 'Badge Hunt B', count: 5, size: 12, start: new Date(2019, 6, 1), stepDays: 3 },
    { title: 'Badge Hunt C', count: 3, size: 20, start: new Date(2021, 6, 1), stepDays: 5 },
  ];
  for (const feat of feats) {
    const gameId = gameIds.get(feat.title);
    if (!gameId) continue;
    const catalog = Array.from({ length: feat.size }, (_, position) => `FEAT_${position}`);
    const apiNames = catalog.slice(0, feat.count);
    seedCatalog(ctx, {
      gameId,
      items: catalog.map((apiName, position) => ({
        apiName,
        displayName: `${feat.title} feat ${position + 1}`,
        globalPercent:
          feat.title === 'Medal Quest'
            ? 0.6 + position * 4
            : feat.title === 'Trophy Saga'
              ? 2.4 + position * 3
              : 35 + position * 3,
      })),
    });
    apiNames.forEach((apiName, position) => {
      seedUnlock(ctx, {
        gameId,
        apiName,
        unlockedAt: new Date(feat.start.getTime() + position * feat.stepDays * 86_400_000),
      });
    });
  }
};

/** Pocos datos: dos compras y unos logros de un solo año. */
export const thinLibrary = (): SeedGame[] => [
  {
    title: 'Lonely Purchase',
    playthroughs: [{ manualHours: 5 }],
  },
  {
    title: 'Second Purchase',
    playthroughs: [{ manualHours: 2 }],
  },
];

export const seedThin: AfterSeed = (ctx, gameIds) => {
  const first = gameIds.get('Lonely Purchase');
  const second = gameIds.get('Second Purchase');
  if (first) {
    seedSpendEvent(ctx, { gameId: first, amount: 14.99, occurredAt: new Date(2020, 1, 2) });
    seedCatalog(ctx, { gameId: first, items: [{ apiName: 'ONE', globalPercent: 12 }] });
    seedUnlock(ctx, { gameId: first, apiName: 'ONE', unlockedAt: new Date(2020, 2, 2) });
  }
  if (second)
    seedSpendEvent(ctx, { gameId: second, amount: 9.99, occurredAt: new Date(2021, 1, 2) });
};
