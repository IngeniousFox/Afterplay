// C9 «La resaca»: qué haces después de terminar un juego.
//
// Para cada `completed` fechado al DÍA o mejor (regla 2, más estricta: la
// resaca se mide en días), el siguiente `started` de OTRA partida, también al
// día o mejor, en esa fecha o después. Días = días de calendario entre los dos
// (empezar otro el mismo día es 0).
//
// - Largo / corto según el `hltbMain` del terminado (≥ `C9_LONG_HLTB` es
//   largo; < `C9_SHORT_HLTB`, corto).
// - «Eliges uno más corto»: el siguiente tiene `hltbMain` menor.
// - «Cambias de género»: no comparten ningún género.
// Los `endless` no se terminan de verdad y no abren resaca, pero sí pueden ser
// lo siguiente que empiezas.

import {
  calendarDays,
  DAY_PRECISIONS,
  median,
  notEnoughLine,
  plural,
  sample,
  sortedEvents,
  type Sample,
} from './common';
import type { InsightPlaythrough, Ms } from './types';

export const C9_MIN_PAIRS = 10;
export const C9_MIN_GROUP = 3;
export const C9_LONG_HLTB = 40;
export const C9_SHORT_HLTB = 15;

export interface HangoverPair {
  finishedId: string;
  finishedGameId: string;
  nextId: string;
  nextGameId: string;
  finishedAt: Ms;
  days: number;
  long: boolean;
  short: boolean;
  /** `null` si a alguno le falta HLTB. */
  nextShorter: boolean | null;
  genreChange: boolean | null;
}

export interface Hangover {
  sample: Sample;
  pairs: HangoverPair[];
  medianDays: number | null;
  afterLong: { n: number; medianDays: number | null; shorterShare: number | null };
  afterShort: { n: number; medianDays: number | null };
  genreChangeShare: number | null;
}

export const hangover = (playthroughs: readonly InsightPlaythrough[]): Hangover => {
  const starts: { pt: InsightPlaythrough; at: Ms }[] = [];
  for (const pt of playthroughs)
    for (const e of sortedEvents(pt))
      if (e.type === 'started' && DAY_PRECISIONS.has(e.precision)) starts.push({ pt, at: e.at });
  starts.sort((a, b) => a.at - b.at);

  const pairs: HangoverPair[] = [];
  for (const pt of playthroughs) {
    if (pt.endless) continue;
    for (const e of sortedEvents(pt)) {
      if (e.type !== 'completed' || !DAY_PRECISIONS.has(e.precision)) continue;
      const next = starts.find(
        (s) => s.pt.playthroughId !== pt.playthroughId && calendarDays(e.at, s.at) >= 0,
      );
      if (!next) continue;
      const a = pt.hltbMain;
      const b = next.pt.hltbMain;
      const genresKnown = pt.genres.length > 0 && next.pt.genres.length > 0;
      pairs.push({
        finishedId: pt.playthroughId,
        finishedGameId: pt.gameId,
        nextId: next.pt.playthroughId,
        nextGameId: next.pt.gameId,
        finishedAt: e.at,
        days: calendarDays(e.at, next.at),
        long: a !== null && a >= C9_LONG_HLTB,
        short: a !== null && a < C9_SHORT_HLTB,
        nextShorter: a !== null && b !== null ? b < a : null,
        genreChange: genresKnown ? !pt.genres.some((g) => next.pt.genres.includes(g)) : null,
      });
    }
  }
  const afterLong = pairs.filter((p) => p.long);
  const longKnown = afterLong.filter((p) => p.nextShorter !== null);
  const afterShort = pairs.filter((p) => p.short);
  const genreKnown = pairs.filter((p) => p.genreChange !== null);
  return {
    sample: sample(pairs.length, C9_MIN_PAIRS),
    pairs,
    medianDays: median(pairs.map((p) => p.days)),
    afterLong: {
      n: afterLong.length,
      medianDays: median(afterLong.map((p) => p.days)),
      shorterShare:
        longKnown.length >= C9_MIN_GROUP
          ? longKnown.filter((p) => p.nextShorter).length / longKnown.length
          : null,
    },
    afterShort: { n: afterShort.length, medianDays: median(afterShort.map((p) => p.days)) },
    genreChangeShare:
      genreKnown.length >= C9_MIN_GROUP
        ? genreKnown.filter((p) => p.genreChange).length / genreKnown.length
        : null,
  };
};

export const describeHangover = (h: Hangover): string => {
  if (!h.sample.enough || h.medianDays === null)
    return notEnoughLine(h.sample, 'finished games followed by a new start');
  const base = `A median of ${plural(Math.round(h.medianDays), 'day')} between finishing a game and starting the next.`;
  if (h.afterLong.shorterShare !== null)
    return `${base} After a game over ${C9_LONG_HLTB} h, you pick a shorter one ${Math.round(h.afterLong.shorterShare * 10)} times in 10.`;
  return base;
};
