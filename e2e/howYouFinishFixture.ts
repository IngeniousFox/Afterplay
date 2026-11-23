import type { SeedEvent, SeedGame, SeedPlaythrough } from './sandbox';

// UNA BIBLIOTECA SINTÉTICA para «How you finish» (Stats › You): años de
// partidas cerradas con fecha de día (2014-2025), horas tecleadas a mano,
// pausas, rejugadas y un juego infinito, más unos meses de sesiones medidas
// que acaban hoy. Basta para que las once tarjetas del capítulo tengan
// muestra. Todo inventado: nada personal.

const DAY = 24 * 60 * 60 * 1000;
const GENRES = ['Role-playing (RPG)', 'Platform', 'Adventure', 'Strategy', 'Shooter'];
/** Cuánto tardas frente a HLTB por género (C3). */
const GENRE_RATIO = [1.6, 0.8, 1.1, 1.3, 0.9];
const HLTB = [6, 18, 35, 70];
/** De cada 10, cuántos terminas por tramo (C7): los largos, menos. */
const FINISH_OF_10 = [9, 7, 4, 2];
const ORIGINS = ['Purchased', 'Gift', 'Pirate'];
/** h/día: sprint, constante y fuego lento (C2). */
const DENSITY = [3, 0.6, 0.08];

const day = (base: Date, offset: number): Date => new Date(base.getTime() + offset * DAY);

export const ARCHIVE_GAMES = 40;

export const howYouFinishLibrary = (now = new Date()): SeedGame[] => {
  const games: SeedGame[] = [];
  for (let index = 0; index < ARCHIVE_GAMES; index++) {
    const band = index % 4;
    const genre = index % GENRES.length;
    const hltb = HLTB[band]!;
    const finished = (index * 7) % 10 < FINISH_OF_10[band]!;
    const hours = finished
      ? Math.round(hltb * GENRE_RATIO[genre]! * 10) / 10
      : Math.round(hltb * (0.08 + ((index * 7) % 9) * 0.07) * 10) / 10;
    const start = new Date(2014, 0, 5 + index * 95);
    const span = Math.max(1, Math.round(hours / DENSITY[index % 3]!));
    const events: SeedEvent[] = [{ type: 'started', at: start, precision: 'day' }];
    // Una de cada cuatro pasa por una pausa: casi siempre vuelve (C5).
    if (index % 4 === 1) {
      events.push({
        type: index % 8 === 1 ? 'on_hold' : 'resting',
        at: day(start, 3),
        precision: 'day',
      });
      if (index % 12 !== 9) events.push({ type: 'started', at: day(start, 20), precision: 'day' });
    }
    const end = day(start, span + (index % 4 === 1 ? 21 : 0));
    events.push({ type: finished ? 'completed' : 'dropped', at: end, precision: 'day' });
    const playthroughs: SeedPlaythrough[] = [
      {
        manualHours: hours,
        origin: ORIGINS[index % ORIGINS.length],
        platform: index % 5 === 0 ? 'Emulated' : 'Steam',
        events,
      },
    ];
    // Dos juegos a los que vuelves años después (C6).
    if (index === 2 || index === 7) {
      playthroughs.push({
        manualHours: Math.round(hltb * 0.9),
        origin: 'Purchased',
        platform: 'Steam',
        events: [
          { type: 'started', at: new Date(2024, 2 + index, 10), precision: 'day' },
          { type: 'completed', at: new Date(2024, 3 + index, 2), precision: 'day' },
        ],
      });
    }
    games.push({
      title: `Archive Run ${String(index + 1).padStart(2, '0')}`,
      releaseYear: 2008 + (index % 15),
      genres: [GENRES[genre]!],
      hltb: { main: hltb, extras: Math.round(hltb * 1.5), completionist: hltb * 3 },
      playthroughs,
    });
  }
  // Un infinito cerrado: va aparte de las tasas.
  games.push({
    title: 'Endless Sandbox',
    endless: true,
    genres: ['Simulator'],
    hltb: { main: 40 },
    playthroughs: [
      {
        manualHours: 300,
        origin: 'Purchased',
        events: [
          { type: 'started', at: new Date(2019, 4, 1), precision: 'day' },
          { type: 'dropped', at: new Date(2022, 4, 1), precision: 'day' },
        ],
      },
    ],
  });
  // Seis juegos medidos: empiezan hace unos meses y se enfrían (A7, A4).
  const offsets = [0, 1, 2, 4, 7, 11, 16, 24, 38, 60];
  for (let index = 0; index < 6; index++) {
    const first = day(now, -(110 + index * 6));
    first.setHours(20, 0, 0, 0);
    games.push({
      title: `Measured Run ${index + 1}`,
      releaseYear: 2020 + index,
      genres: [GENRES[index % GENRES.length]!],
      hltb: { main: 15 + index * 4 },
      playthroughs: [
        {
          origin: 'Purchased',
          events: [{ type: 'started', at: first, precision: 'day' }],
          sessions: offsets.slice(0, 7 + (index % 4)).map((offset, n) => ({
            at: day(first, offset + (index % 2)),
            hours: Math.max(0.4, 2.6 - n * 0.3),
          })),
        },
      ],
    });
  }
  return games;
};

/** Los ids de las once tarjetas del capítulo, en orden. */
export const HOW_YOU_FINISH_CARDS = [
  'how-you-finish.finish-by-length',
  'how-you-finish.survival',
  'how-you-finish.finish-by-price',
  'how-you-finish.hltb-ratio',
  'how-you-finish.pace',
  'how-you-finish.hangover',
  'how-you-finish.hook-curve',
  'how-you-finish.returns',
  'how-you-finish.drop-rates',
  'how-you-finish.pauses',
  'how-you-finish.replays',
] as const;
