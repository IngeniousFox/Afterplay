// B2 «Tú frente a la crítica», reformulada con los datos reales: casi nadie
// pone nota, así que la pregunta es «¿lo terminaste o lo dejaste?» frente a
// lo que dijo la crítica. Tu nota entra solo cuando hay bastantes.
//
// - Nota de referencia de un juego (`consensus`): `ratingCritics`; si falta,
//   `ratingUsers`; si falta, el % de reseñas positivas de Steam con al menos
//   `B2_MIN_STEAM_REVIEWS` reseñas. Todo en escala 0-100. Se dice de dónde sale.
// - Partidas cerradas (`completed`/`dropped`) y NO `endless` (regla 3): un
//   juego infinito no se «termina».
// - Grupo alto: consenso ≥ `B2_HIGH_SCORE`. Se compara la tasa de terminados de
//   los dos grupos; si difieren menos de `B2_SMALL_GAP`, la nota «te influye
//   poco».
// - «La crítica los adora y tú los dejaste»: abandonados con consenso alto.
// - «Los terminaste aunque la crítica no»: terminados con consenso ≤
//   `B2_LOW_SCORE`, o a los que dedicaste al menos `B2_DEVOTION_RATIO` veces
//   su HLTB principal con consenso por debajo del alto.

import { closedSplit, notEnoughLine, pct, sample, type Sample } from './common';
import type { InsightPlaythrough } from './types';

export const B2_MIN_CLOSED = 20;
export const B2_MIN_PER_GROUP = 5;
export const B2_HIGH_SCORE = 85;
export const B2_LOW_SCORE = 70;
export const B2_DEVOTION_RATIO = 1.5;
export const B2_MIN_STEAM_REVIEWS = 50;
export const B2_SMALL_GAP = 0.1;
export const B2_MIN_RATED = 10;
export const B2_LIST = 5;

export type ConsensusSource = 'critics' | 'users' | 'steam';

export const consensusOf = (
  pt: InsightPlaythrough,
): { score: number; source: ConsensusSource } | null => {
  if (pt.ratingCritics !== null) return { score: pt.ratingCritics, source: 'critics' };
  if (pt.ratingUsers !== null) return { score: pt.ratingUsers, source: 'users' };
  const pos = pt.steamPositive ?? 0;
  const neg = pt.steamNegative ?? 0;
  if (pos + neg >= B2_MIN_STEAM_REVIEWS)
    return { score: (pos / (pos + neg)) * 100, source: 'steam' };
  return null;
};

export interface CriticItem {
  playthroughId: string;
  gameId: string;
  title: string;
  score: number;
  source: ConsensusSource;
  hours: number;
  outcome: 'completed' | 'dropped';
}

export interface CriticsVsYou {
  sample: Sample;
  high: {
    n: number;
    completed: number;
    finishRate: number;
    enough: boolean;
    playthroughIds: string[];
  };
  rest: {
    n: number;
    completed: number;
    finishRate: number;
    enough: boolean;
    playthroughIds: string[];
  };
  /** Tasa alta − tasa resto. */
  gap: number;
  influence: 'little' | 'more' | 'less' | null;
  lovedButDropped: CriticItem[];
  finishedAnyway: CriticItem[];
  /** Correlación (Pearson) entre tu nota y el consenso, solo con `B2_MIN_RATED` notas o más. */
  yourRating: { n: number; correlation: number } | null;
  endlessExcluded: number;
}

const pearson = (xs: number[], ys: number[]): number => {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i]! - mx) * (ys[i]! - my);
    dx += (xs[i]! - mx) ** 2;
    dy += (ys[i]! - my) ** 2;
  }
  return dx > 0 && dy > 0 ? num / Math.sqrt(dx * dy) : 0;
};

export const criticsVsYou = (playthroughs: readonly InsightPlaythrough[]): CriticsVsYou => {
  const { closed, endlessClosed } = closedSplit(playthroughs);
  const items: CriticItem[] = [];
  for (const { pt, outcome } of closed) {
    const c = consensusOf(pt);
    if (!c) continue;
    items.push({
      playthroughId: pt.playthroughId,
      gameId: pt.gameId,
      title: pt.title,
      score: c.score,
      source: c.source,
      hours: pt.hours,
      outcome,
    });
  }
  const group = (list: CriticItem[]): CriticsVsYou['high'] => {
    const completed = list.filter((i) => i.outcome === 'completed').length;
    return {
      n: list.length,
      completed,
      finishRate: list.length > 0 ? completed / list.length : 0,
      enough: list.length >= B2_MIN_PER_GROUP,
      playthroughIds: list.map((i) => i.playthroughId),
    };
  };
  const high = group(items.filter((i) => i.score >= B2_HIGH_SCORE));
  const rest = group(items.filter((i) => i.score < B2_HIGH_SCORE));
  const gap = high.finishRate - rest.finishRate;
  const bothEnough = high.enough && rest.enough;
  const byPt = new Map(playthroughs.map((pt) => [pt.playthroughId, pt]));
  const lovedButDropped = items
    .filter((i) => i.outcome === 'dropped' && i.score >= B2_HIGH_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, B2_LIST);
  const finishedAnyway = items
    .filter((i) => {
      if (i.outcome !== 'completed' || i.score >= B2_HIGH_SCORE) return false;
      const main = byPt.get(i.playthroughId)?.hltbMain ?? null;
      return (
        i.score <= B2_LOW_SCORE ||
        (main !== null && main > 0 && i.hours / main >= B2_DEVOTION_RATIO)
      );
    })
    .sort((a, b) => a.score - b.score)
    .slice(0, B2_LIST);

  const rated = playthroughs.filter((pt) => pt.rating !== null && consensusOf(pt) !== null);
  const yourRating =
    rated.length >= B2_MIN_RATED
      ? {
          n: rated.length,
          correlation: pearson(
            rated.map((pt) => pt.rating! * 20),
            rated.map((pt) => consensusOf(pt)!.score),
          ),
        }
      : null;
  return {
    sample: sample(items.length, B2_MIN_CLOSED),
    high,
    rest,
    gap,
    influence: !bothEnough
      ? null
      : Math.abs(gap) < B2_SMALL_GAP
        ? 'little'
        : gap > 0
          ? 'more'
          : 'less',
    lovedButDropped,
    finishedAnyway,
    yourRating,
    endlessExcluded: endlessClosed.length,
  };
};

export const describeCriticsVsYou = (c: CriticsVsYou): string => {
  if (!c.sample.enough || c.influence === null)
    return notEnoughLine(c.sample, 'finished or dropped games with a critic score');
  const rates = `You finish ${pct(c.high.finishRate)} of games scored ${B2_HIGH_SCORE}+ and ${pct(c.rest.finishRate)} of the rest`;
  if (c.influence === 'little') return `${rates}: critics barely sway you.`;
  if (c.influence === 'more') return `${rates}: acclaim keeps you going.`;
  return `${rates}: you stick with the overlooked ones.`;
};
