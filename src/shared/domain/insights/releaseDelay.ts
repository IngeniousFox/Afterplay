// B3 «¿Day-one o arqueólogo?»: cuánto tardas en jugar algo desde que sale.
//
// Primera partida de un juego = lo más temprano entre su primera sesión medida
// y su primer `started` fechado con precisión de mes, día o fecha y hora
// (regla 2: `year` y `unknown` no entran en una duración). Cada juego dice de
// qué fuente sale su fecha (`source`): es una fecha, no una suma de horas, así
// que tomar la más temprana de las dos no mezcla cantidades (regla 4).
//
// Retraso = días de calendario entre `releaseDate` y la primera partida.
// Tramos: «mes de salida» (mismo mes o antes, p. ej. acceso anticipado),
// menos de un año, de 1 a 5 años, más de 5 años.

import { playYearOf } from '../../playDay';
import {
  calendarDays,
  DURATION_PRECISIONS,
  measuredSessions,
  median,
  monthKeyOf,
  notEnoughLine,
  sample,
  sortedEvents,
  yearOf,
  type Sample,
} from './common';
import type { InsightPlaythrough, InsightPrecision, InsightSession, Ms } from './types';

export const B3_MIN_GAMES = 20;
export const B3_DAY_ONE_YEARS = 0.25;
export const B3_ARCHAEOLOGIST_YEARS = 2;
const YEAR_DAYS = 365.25;

export const B3_BUCKETS = ['Launch month', 'Under a year', '1–5 years', 'Over 5 years'] as const;

export interface FirstPlay {
  at: Ms;
  source: 'measured' | 'reconstructed';
}

/** Primera partida de cada juego. Comparte la regla con B7. */
export const firstPlayByGame = (
  playthroughs: readonly InsightPlaythrough[],
  sessions: readonly InsightSession[],
  precisions: ReadonlySet<InsightPrecision> = DURATION_PRECISIONS,
): Map<string, FirstPlay> => {
  const out = new Map<string, FirstPlay>();
  const offer = (gameId: string, candidate: FirstPlay): void => {
    const current = out.get(gameId);
    if (!current || candidate.at < current.at) out.set(gameId, candidate);
  };
  for (const s of measuredSessions(sessions))
    offer(s.gameId, { at: s.startedAt, source: 'measured' });
  for (const pt of playthroughs) {
    const start = sortedEvents(pt).find((e) => e.type === 'started' && precisions.has(e.precision));
    if (start) offer(pt.gameId, { at: start.at, source: 'reconstructed' });
  }
  return out;
};

export interface DelayItem {
  gameId: string;
  title: string;
  days: number;
  bucket: number;
  firstPlay: FirstPlay;
}

export interface ReleaseDelay {
  sample: Sample;
  items: DelayItem[];
  buckets: { label: string; count: number; share: number; gameIds: string[] }[];
  medianYears: number | null;
  /** Mediana por año de la primera partida. */
  byYear: { year: number; medianYears: number; n: number }[];
  verdict: 'day-one' | 'archaeologist' | 'in-between' | null;
}

export const releaseDelay = (
  playthroughs: readonly InsightPlaythrough[],
  sessions: readonly InsightSession[],
): ReleaseDelay => {
  const first = firstPlayByGame(playthroughs, sessions);
  const games = new Map<string, InsightPlaythrough>();
  for (const pt of playthroughs) if (!games.has(pt.gameId)) games.set(pt.gameId, pt);
  const items: DelayItem[] = [];
  for (const [gameId, pt] of games) {
    const fp = first.get(gameId);
    if (!fp || pt.releaseDate === null) continue;
    const days = calendarDays(pt.releaseDate, fp.at);
    const bucket =
      monthKeyOf(fp.at) <= monthKeyOf(pt.releaseDate)
        ? 0
        : days < 365
          ? 1
          : days < 5 * YEAR_DAYS
            ? 2
            : 3;
    items.push({ gameId, title: pt.title, days, bucket, firstPlay: fp });
  }
  const medianDays = median(items.map((i) => Math.max(0, i.days)));
  const medianYears = medianDays === null ? null : medianDays / YEAR_DAYS;
  const perYear = new Map<number, number[]>();
  for (const i of items) {
    // Una primera sesión medida es del año de juego (de 06:00 a 06:00).
    const y =
      i.firstPlay.source === 'measured' ? playYearOf(i.firstPlay.at) : yearOf(i.firstPlay.at);
    if (!perYear.has(y)) perYear.set(y, []);
    perYear.get(y)!.push(Math.max(0, i.days) / YEAR_DAYS);
  }
  const s = sample(items.length, B3_MIN_GAMES);
  return {
    sample: s,
    items,
    buckets: B3_BUCKETS.map((label, b) => {
      const inBucket = items.filter((i) => i.bucket === b);
      return {
        label,
        count: inBucket.length,
        share: items.length > 0 ? inBucket.length / items.length : 0,
        gameIds: inBucket.map((i) => i.gameId),
      };
    }),
    medianYears,
    byYear: [...perYear.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([year, list]) => ({ year, medianYears: median(list)!, n: list.length })),
    verdict:
      !s.enough || medianYears === null
        ? null
        : medianYears <= B3_DAY_ONE_YEARS
          ? 'day-one'
          : medianYears >= B3_ARCHAEOLOGIST_YEARS
            ? 'archaeologist'
            : 'in-between',
  };
};

export const describeReleaseDelay = (r: ReleaseDelay): string => {
  if (!r.verdict || r.medianYears === null)
    return notEnoughLine(r.sample, 'games with a release date and a dated start');
  const years = (Math.round(r.medianYears * 10) / 10).toFixed(1);
  const label =
    r.verdict === 'archaeologist'
      ? "You're more of an archaeologist than a day-one player"
      : r.verdict === 'day-one'
        ? "You're a day-one player"
        : 'You play neither at launch nor years later';
  return `${label}: a median of ${years} years between release and your first session.`;
};
