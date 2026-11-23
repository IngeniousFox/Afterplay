// C2 «Sprint o fuego lento»: ¿terminas los juegos de un tirón o en meses?
//
// Partidas terminadas NO `endless` con su primer `started` y su último
// `completed` fechados al DÍA o mejor (regla 2, más estricta: con «marzo» no
// se sabe si duró un día o treinta). Días = días de calendario entre los dos,
// contando ambos (empezar y acabar el mismo día es 1 día).
//
// Densidad = horas totales / días. Son horas totales de la partida repartidas
// en su tramo para clasificarla, no horas pintadas en un día concreto (la
// regla 1 prohíbe lo segundo). Clases: sprint (> `C2_SPRINT` h/día),
// constante, fuego lento (< `C2_SLOW` h/día).

import {
  calendarDays,
  DAY_PRECISIONS,
  median,
  notEnoughLine,
  outcomeOf,
  sample,
  sortedEvents,
  type Sample,
} from './common';
import type { InsightPlaythrough } from './types';

export const C2_MIN_GAMES = 10;
export const C2_SPRINT = 1.5;
export const C2_SLOW = 0.15;
export const C2_SHORT_HLTB = 20;
export const C2_LONG_HLTB = 40;

export type PaceClass = 'sprint' | 'steady' | 'slow';

export interface PacePoint {
  playthroughId: string;
  gameId: string;
  title: string;
  days: number;
  hours: number;
  density: number;
  pace: PaceClass;
  hltbMain: number | null;
}

export interface Pace {
  sample: Sample;
  points: PacePoint[];
  counts: Record<PaceClass, number>;
  /** Clase mayoritaria de los cortos y de los largos (por HLTB). */
  short: { n: number; medianDensity: number | null; pace: PaceClass | null };
  long: { n: number; medianDensity: number | null; pace: PaceClass | null };
}

export const paceOf = (density: number): PaceClass =>
  density > C2_SPRINT ? 'sprint' : density < C2_SLOW ? 'slow' : 'steady';

export const pace = (playthroughs: readonly InsightPlaythrough[]): Pace => {
  const points: PacePoint[] = [];
  for (const pt of playthroughs) {
    if (pt.endless || pt.hours <= 0 || outcomeOf(pt) !== 'completed') continue;
    const events = sortedEvents(pt);
    const start = events.find((e) => e.type === 'started' && DAY_PRECISIONS.has(e.precision));
    const end = [...events]
      .reverse()
      .find((e) => e.type === 'completed' && DAY_PRECISIONS.has(e.precision));
    if (!start || !end || end.at < start.at) continue;
    const days = calendarDays(start.at, end.at) + 1;
    const density = pt.hours / days;
    points.push({
      playthroughId: pt.playthroughId,
      gameId: pt.gameId,
      title: pt.title,
      days,
      hours: pt.hours,
      density,
      pace: paceOf(density),
      hltbMain: pt.hltbMain,
    });
  }
  const group = (list: PacePoint[]): Pace['short'] => {
    const m = median(list.map((p) => p.density));
    return { n: list.length, medianDensity: m, pace: m === null ? null : paceOf(m) };
  };
  return {
    sample: sample(points.length, C2_MIN_GAMES),
    points,
    counts: {
      sprint: points.filter((p) => p.pace === 'sprint').length,
      steady: points.filter((p) => p.pace === 'steady').length,
      slow: points.filter((p) => p.pace === 'slow').length,
    },
    short: group(points.filter((p) => p.hltbMain !== null && p.hltbMain < C2_SHORT_HLTB)),
    long: group(points.filter((p) => p.hltbMain !== null && p.hltbMain >= C2_LONG_HLTB)),
  };
};

const PACE_WORDS: Record<PaceClass, string> = {
  sprint: 'in a sprint',
  steady: 'at a steady pace',
  slow: 'slowly',
};

export const describePace = (p: Pace): string => {
  if (!p.sample.enough) return notEnoughLine(p.sample, 'finished games with day-precise dates');
  if (p.short.pace && p.long.pace && p.short.n >= 3 && p.long.n >= 3)
    return `You finish short games ${PACE_WORDS[p.short.pace]} and games over ${C2_LONG_HLTB} h ${PACE_WORDS[p.long.pace]}.`;
  const top = (Object.entries(p.counts) as [PaceClass, number][]).sort(
    (a, b) => b[1] - a[1],
  )[0]![0];
  return `You usually finish games ${PACE_WORDS[top]}.`;
};
