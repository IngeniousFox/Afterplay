// C3 «HLTB por género y por tramo»: ¿en qué géneros vas más lento que la
// media? ¿Juegas a lo principal o como completista?
//
// Partidas TERMINADAS, NO `endless`, con horas y `hltbMain`. Ratio = horas
// totales / `hltbMain` (1× = la historia principal). Las horas totales
// incluyen las manuales: es la duración total de una partida, no un reparto
// en el tiempo (regla 1 no aplica).
//
// - Por género: mediana del ratio; un juego cuenta en cada uno de sus
//   géneros. Solo géneros con `C3_MIN_PER_GENRE` partidas o más.
// - Tramo más cercano de cada partida: Main, Main + Extras o Completionist,
//   el de menor distancia en escala logarítmica (11 h está más cerca de 10 que
//   de 14, y 40 h de 30 que de 60).

import { median, notEnoughLine, outcomeOf, sample, type Sample } from './common';
import type { InsightPlaythrough } from './types';

export const C3_MIN_GAMES = 10;
export const C3_MIN_PER_GENRE = 3;

export type HltbTier = 'main' | 'mainExtras' | 'completionist';

export interface RatioItem {
  playthroughId: string;
  gameId: string;
  title: string;
  hours: number;
  ratio: number;
  tier: HltbTier;
  genres: string[];
}

export interface GenreRatio {
  genre: string;
  n: number;
  medianRatio: number;
  playthroughIds: string[];
}

export interface HltbRatio {
  sample: Sample;
  items: RatioItem[];
  medianRatio: number | null;
  genres: GenreRatio[];
  tiers: Record<HltbTier, number>;
  slowest: GenreRatio | null;
  fastest: GenreRatio | null;
}

export const nearestTier = (pt: InsightPlaythrough): HltbTier => {
  const options: [HltbTier, number | null][] = [
    ['main', pt.hltbMain],
    ['mainExtras', pt.hltbMainExtras],
    ['completionist', pt.hltbCompletionist],
  ];
  let best: HltbTier = 'main';
  let bestDist = Infinity;
  for (const [tier, hours] of options) {
    if (hours === null || hours <= 0) continue;
    const dist = Math.abs(Math.log(pt.hours / hours));
    if (dist < bestDist) {
      bestDist = dist;
      best = tier;
    }
  }
  return best;
};

export const hltbRatio = (playthroughs: readonly InsightPlaythrough[]): HltbRatio => {
  const items: RatioItem[] = [];
  for (const pt of playthroughs) {
    if (pt.endless || pt.hours <= 0 || pt.hltbMain === null || pt.hltbMain <= 0) continue;
    if (outcomeOf(pt) !== 'completed') continue;
    items.push({
      playthroughId: pt.playthroughId,
      gameId: pt.gameId,
      title: pt.title,
      hours: pt.hours,
      ratio: pt.hours / pt.hltbMain,
      tier: nearestTier(pt),
      genres: pt.genres,
    });
  }
  const byGenre = new Map<string, RatioItem[]>();
  for (const it of items) {
    for (const g of new Set(it.genres)) {
      if (!byGenre.has(g)) byGenre.set(g, []);
      byGenre.get(g)!.push(it);
    }
  }
  const genres: GenreRatio[] = [...byGenre.entries()]
    .filter(([, list]) => list.length >= C3_MIN_PER_GENRE)
    .map(([genre, list]) => ({
      genre,
      n: list.length,
      medianRatio: median(list.map((i) => i.ratio))!,
      playthroughIds: list.map((i) => i.playthroughId),
    }))
    .sort((a, b) => b.medianRatio - a.medianRatio || a.genre.localeCompare(b.genre));
  return {
    sample: sample(items.length, C3_MIN_GAMES),
    items,
    medianRatio: median(items.map((i) => i.ratio)),
    genres,
    tiers: {
      main: items.filter((i) => i.tier === 'main').length,
      mainExtras: items.filter((i) => i.tier === 'mainExtras').length,
      completionist: items.filter((i) => i.tier === 'completionist').length,
    },
    slowest: genres[0] ?? null,
    fastest: genres.length > 1 ? genres[genres.length - 1]! : null,
  };
};

const times = (r: number): string => `${(Math.round(r * 10) / 10).toFixed(1)}×`;

export const describeHltbRatio = (h: HltbRatio): string => {
  if (!h.sample.enough || h.medianRatio === null)
    return notEnoughLine(h.sample, 'finished games with an HLTB time');
  if (h.slowest && h.fastest)
    return `In ${h.slowest.genre} you take ${times(h.slowest.medianRatio)} the main story; in ${h.fastest.genre}, ${times(h.fastest.medianRatio)}.`;
  return `You take ${times(h.medianRatio)} the main story time to finish a game.`;
};
