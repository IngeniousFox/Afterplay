import type { SeedGame } from './sandbox';

// UNA BIBLIOTECA SINTÉTICA para «Your history» (Stats › You): años de estados
// fechados y horas a mano, unos meses de sesiones medidas y algunos juegos
// infinitos. Basta para que las seis tarjetas del capítulo tengan muestra.
// Todo inventado: nada personal.

const DAY_MS = 24 * 60 * 60 * 1000;

export const YOUR_HISTORY_CARDS = [
  'your-history.eras',
  'your-history.activity-years',
  'your-history.shelf',
  'your-history.endless',
  'your-history.typical-year',
  'your-history.records',
];

export const yourHistoryLibrary = (): SeedGame[] => {
  const now = Date.now();
  const games: SeedGame[] = [];
  for (let index = 0; index < 30; index++) {
    const year = 2014 + (index % 11);
    games.push({
      title: `History Archive ${index + 1}`,
      endless: index % 10 === 4,
      playthroughs: [
        {
          manualHours: 8 + ((index * 7) % 50),
          events: [
            { type: 'started', at: new Date(year, index % 12, 3), precision: 'day' },
            {
              type: index % 3 === 0 ? 'dropped' : 'completed',
              at: new Date(year, (index % 12) + 2, 18),
              precision: 'day',
            },
          ],
        },
      ],
    });
  }
  for (let index = 0; index < 3; index++) {
    games.push({
      title: `History Measured ${index + 1}`,
      playthroughs: [
        {
          events: [{ type: 'started', at: new Date(now - 100 * DAY_MS), precision: 'day' }],
          sessions: Array.from({ length: 6 }, (_, n) => ({
            at: new Date(now - (90 - n * 12 - index * 3) * DAY_MS),
            hours: 0.5 + ((n + index) % 5) * 0.6,
          })),
        },
      ],
    });
  }
  return games;
};
