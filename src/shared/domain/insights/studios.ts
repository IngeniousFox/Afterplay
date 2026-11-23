// B5 «Tus estudios»: de qué desarrolladoras te fías.
//
// Por desarrolladora (`developer`, con su override ya aplicado): horas totales
// de sus juegos (manuales incluidas, es un total) y tasa de terminados sobre
// sus partidas cerradas NO `endless` (regla 3). La tasa solo se enseña con
// `B5_MIN_CLOSED` partidas cerradas o más.
//
// La frase busca el estudio con mejor y peor tasa entre los que tienen al
// menos `B5_MIN_GAMES_FOR_VERDICT` juegos distintos.

import {
  closedSplit,
  hoursByGame,
  notEnoughLine,
  rateGroup,
  sample,
  type RateGroup,
  type Sample,
} from './common';
import type { InsightPlaythrough } from './types';

export const B5_MIN_STUDIOS = 3;
export const B5_MIN_GAMES = 2;
export const B5_MIN_CLOSED = 2;
export const B5_MIN_GAMES_FOR_VERDICT = 3;
export const B5_TOP = 10;

export interface Studio {
  developer: string;
  hours: number;
  games: number;
  gameIds: string[];
  rate: RateGroup;
}

export interface Studios {
  sample: Sample;
  studios: Studio[];
  best: Studio | null;
  worst: Studio | null;
}

export const studios = (playthroughs: readonly InsightPlaythrough[]): Studios => {
  const hours = hoursByGame(playthroughs);
  const games = new Map<string, Set<string>>();
  for (const pt of playthroughs) {
    if (!pt.developer) continue;
    if (!games.has(pt.developer)) games.set(pt.developer, new Set());
    games.get(pt.developer)!.add(pt.gameId);
  }
  const { closed } = closedSplit(playthroughs);
  const list: Studio[] = [];
  for (const [developer, ids] of games) {
    if (ids.size < B5_MIN_GAMES) continue;
    list.push({
      developer,
      hours: [...ids].reduce((sum, id) => sum + (hours.get(id) ?? 0), 0),
      games: ids.size,
      gameIds: [...ids],
      rate: rateGroup(
        developer,
        closed.filter((c) => c.pt.developer === developer),
        B5_MIN_CLOSED,
      ),
    });
  }
  list.sort((a, b) => b.hours - a.hours || a.developer.localeCompare(b.developer));
  const judged = list.filter((s) => s.games >= B5_MIN_GAMES_FOR_VERDICT && s.rate.enough);
  const byRate = [...judged].sort(
    (a, b) => b.rate.finishRate - a.rate.finishRate || b.rate.n - a.rate.n,
  );
  const best = byRate[0] ?? null;
  const worst = byRate.length > 1 ? byRate[byRate.length - 1]! : null;
  return {
    sample: sample(list.length, B5_MIN_STUDIOS),
    studios: list.slice(0, B5_TOP),
    best,
    worst: worst && best && worst.rate.finishRate < best.rate.finishRate ? worst : null,
  };
};

export const describeStudios = (s: Studios): string => {
  if (!s.sample.enough) return notEnoughLine(s.sample, 'studios with two games');
  const top = s.studios[0]!;
  const parts = [`${top.developer} has your most hours: ${Math.round(top.hours)} h.`];
  if (s.best)
    parts.push(`${s.best.developer}: ${s.best.rate.completed} of ${s.best.rate.n} finished.`);
  if (s.worst) parts.push(`${s.worst.developer}: ${s.worst.rate.completed} of ${s.worst.rate.n}.`);
  return parts.join(' ');
};
