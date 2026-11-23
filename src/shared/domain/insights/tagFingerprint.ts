// B1 «Tu huella de etiquetas» y B8 «Cómo ha cambiado tu gusto».
//
// Peso de una etiqueta en un juego = votos / votos de la etiqueta más votada
// de ese juego (Steam). Un juego sin etiquetas de Steam entra por sus géneros
// de IGDB, cada uno con peso 1.
//
// - Lo que juegas: Σ peso × horas del juego (todas sus partidas). Son horas
//   TOTALES como peso de un gusto, no un reparto en el tiempo, así que las
//   manuales sí cuentan (regla 1 no aplica).
// - Tu biblioteca: Σ peso de cada juego de la biblioteca, jugado o no.
// - Lift = cuota de la etiqueta en tus horas / cuota en tu biblioteca. Así
//   «Singleplayer», que está en todo, no gana siempre: lo que sale es lo que
//   juegas MÁS de lo que tu biblioteca haría esperar.
// - Una etiqueta necesita estar en `B1_MIN_TAG_GAMES` juegos para salir: un
//   lift con un solo juego es una anécdota.
// - «Lo que compras y no juegas»: la misma cuenta con los juegos comprados de
//   menos de `B1_UNPLAYED_HOURS` horas, por recuento y no por horas.
//
// Con `year` (B1 responde al año, y B8 lo usa año a año) solo cuentan las
// partidas que EMPEZARON ese año: primer `started` con cualquier precisión
// menos `unknown` (el año de inicio no es una duración, así que `year` vale).
// Los `endless` cuentan: esto es gusto, no una tasa de terminados.

import { hoursByGame, notEnoughLine, sample, sortedEvents, yearOf, type Sample } from './common';
import type { InsightLibraryGame, InsightPlaythrough, InsightTag } from './types';

export const B1_MIN_GAMES = 10;
export const B1_MIN_TAG_GAMES = 3;
export const B1_TOP = 12;
export const B1_UNPLAYED_HOURS = 2;
export const B8_MIN_GAMES_PER_YEAR = 5;
export const B8_MIN_TAG_GAMES = 2;
export const B8_TOP = 5;
export const B8_MIN_YEARS = 2;

export interface TagScore {
  tag: string;
  /** Peso en tus horas (Σ peso × horas) o en el grupo. */
  weight: number;
  share: number;
  libraryShare: number;
  lift: number;
  gameIds: string[];
}

export interface TagFingerprint {
  sample: Sample;
  year: number | null;
  /** Lo que juegas, por lift. */
  played: TagScore[];
  /** Lo que compras y no juegas, por lift. */
  unplayed: TagScore[];
  unplayedGames: number;
  top: TagScore | null;
}

/** Peso de cada etiqueta de un juego. */
export const tagWeights = (
  steamTags: readonly InsightTag[],
  genres: readonly string[],
): Map<string, number> => {
  const out = new Map<string, number>();
  const max = Math.max(0, ...steamTags.map((t) => t.votes));
  if (steamTags.length > 0 && max > 0) {
    for (const t of steamTags) out.set(t.name, Math.max(out.get(t.name) ?? 0, t.votes / max));
    return out;
  }
  for (const g of genres) out.set(g, 1);
  return out;
};

/** Año de inicio de una partida; `null` si no consta. */
export const startYearOf = (pt: InsightPlaythrough): number | null => {
  const start = sortedEvents(pt).find((e) => e.type === 'started' && e.precision !== 'unknown');
  return start ? yearOf(start.at) : null;
};

const profile = (
  games: readonly { gameId: string; weights: Map<string, number>; factor: number }[],
): { totals: Map<string, number>; ids: Map<string, string[]>; sum: number } => {
  const totals = new Map<string, number>();
  const ids = new Map<string, string[]>();
  let sum = 0;
  for (const g of games) {
    if (g.factor <= 0) continue;
    for (const [tag, w] of g.weights) {
      totals.set(tag, (totals.get(tag) ?? 0) + w * g.factor);
      if (!ids.has(tag)) ids.set(tag, []);
      ids.get(tag)!.push(g.gameId);
      sum += w * g.factor;
    }
  }
  return { totals, ids, sum };
};

const scoreAgainst = (
  group: ReturnType<typeof profile>,
  library: ReturnType<typeof profile>,
  minTagGames: number,
  top: number,
): TagScore[] => {
  const out: TagScore[] = [];
  for (const [tag, weight] of group.totals) {
    const gameIds = group.ids.get(tag) ?? [];
    if (gameIds.length < minTagGames) continue;
    const s = weight / group.sum;
    const libraryShare = (library.totals.get(tag) ?? 0) / library.sum;
    if (libraryShare <= 0) continue;
    out.push({ tag, weight, share: s, libraryShare, lift: s / libraryShare, gameIds });
  }
  return out.sort((a, b) => b.lift - a.lift || b.weight - a.weight).slice(0, top);
};

export const tagFingerprint = (
  playthroughs: readonly InsightPlaythrough[],
  library: readonly InsightLibraryGame[],
  options: { year?: number | null; minTagGames?: number; top?: number } = {},
): TagFingerprint => {
  const year = options.year ?? null;
  const minTagGames = options.minTagGames ?? B1_MIN_TAG_GAMES;
  const top = options.top ?? B1_TOP;
  const scoped =
    year === null ? playthroughs : playthroughs.filter((pt) => startYearOf(pt) === year);
  const hours = hoursByGame(scoped);
  const meta = new Map<string, InsightPlaythrough>();
  for (const pt of scoped) meta.set(pt.gameId, pt);
  const playedGames = [...hours.entries()]
    .filter(([, h]) => h > 0)
    .map(([gameId, h]) => {
      const pt = meta.get(gameId)!;
      return { gameId, weights: tagWeights(pt.steamTags, pt.genres), factor: h };
    })
    .filter((g) => g.weights.size > 0);
  const libraryProfile = profile(
    library.map((g) => ({
      gameId: g.gameId,
      weights: tagWeights(g.steamTags, g.genres),
      factor: 1,
    })),
  );
  const allHours = hoursByGame(playthroughs);
  const unplayedGames = library
    .filter((g) => g.purchased && (allHours.get(g.gameId) ?? 0) < B1_UNPLAYED_HOURS)
    .map((g) => ({ gameId: g.gameId, weights: tagWeights(g.steamTags, g.genres), factor: 1 }))
    .filter((g) => g.weights.size > 0);
  const played =
    libraryProfile.sum > 0
      ? scoreAgainst(profile(playedGames), libraryProfile, minTagGames, top)
      : [];
  const unplayed =
    libraryProfile.sum > 0
      ? scoreAgainst(profile(unplayedGames), libraryProfile, minTagGames, top)
      : [];
  return {
    sample: sample(playedGames.length, year === null ? B1_MIN_GAMES : B8_MIN_GAMES_PER_YEAR),
    year,
    played,
    unplayed,
    unplayedGames: unplayedGames.length,
    top: played[0] ?? null,
  };
};

const times = (lift: number): string => `${(Math.round(lift * 10) / 10).toFixed(1)}×`;

export const describeTagFingerprint = (f: TagFingerprint): string => {
  if (!f.sample.enough || !f.top) return notEnoughLine(f.sample, 'played games with tags');
  return `What defines you is ${f.top.tag}: it weighs ${times(f.top.lift)} more in your hours than in your library.`;
};

// ── B8 ──────────────────────────────────────────────────────────────────────

export interface TasteYear {
  year: number;
  enough: boolean;
  n: number;
  top: string[];
  /** Etiquetas que entran en el top este año (no estaban el año anterior con muestra). */
  entered: string[];
  /** Etiquetas que salen del top. */
  left: string[];
  fingerprint: TagFingerprint;
}

export interface TasteOverTime {
  sample: Sample;
  years: TasteYear[];
}

export const tasteOverTime = (
  playthroughs: readonly InsightPlaythrough[],
  library: readonly InsightLibraryGame[],
): TasteOverTime => {
  const yearSet = new Set<number>();
  for (const pt of playthroughs) {
    const y = startYearOf(pt);
    if (y !== null) yearSet.add(y);
  }
  const years: TasteYear[] = [];
  let previous: string[] | null = null;
  for (const year of [...yearSet].sort((a, b) => a - b)) {
    const fingerprint = tagFingerprint(playthroughs, library, {
      year,
      minTagGames: B8_MIN_TAG_GAMES,
      top: B8_TOP,
    });
    const top = fingerprint.played.map((t) => t.tag);
    const enough = fingerprint.sample.enough && top.length > 0;
    const prev: string[] | null = previous;
    years.push({
      year,
      enough,
      n: fingerprint.sample.n,
      top,
      entered: enough && prev ? top.filter((t) => !prev.includes(t)) : [],
      left: enough && prev ? prev.filter((t) => !top.includes(t)) : [],
      fingerprint,
    });
    if (enough) previous = top;
  }
  return { sample: sample(years.filter((y) => y.enough).length, B8_MIN_YEARS), years };
};

export const describeTasteOverTime = (t: TasteOverTime): string => {
  if (!t.sample.enough) return notEnoughLine(t.sample, 'years with five started games');
  const enough = t.years.filter((y) => y.enough);
  const last = enough[enough.length - 1]!;
  const before = enough[enough.length - 2]!;
  const leader = last.top[0]!;
  if (!before.top.includes(leader))
    return `${leader} is new in ${last.year} and already your number one.`;
  if (before.top[0] === leader) return `${leader} is still your number one, as in ${before.year}.`;
  return `${leader} climbed to number one in ${last.year}; ${before.top[0]} led in ${before.year}.`;
};
