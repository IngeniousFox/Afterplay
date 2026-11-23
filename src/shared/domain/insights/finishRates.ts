// Tasas de terminados y abandonos por grupo:
// - C4 «Dónde abandonas»: por género, origen y plataforma.
// - C7 «¿Terminas los largos?»: por tramo de `hltbMain`.
// - C10 «¿Terminas más lo que pagas?»: por origen y por tramo de precio.
//
// Base común: partidas CERRADAS (`completed` o `dropped`). Los `endless` van
// APARTE (regla 3): no entran en ninguna tasa y se cuentan en
// `endlessExcluded`. Las partidas en curso tampoco: no se sabe cómo acabarán
// (C7 las cuenta por tramo en `ongoing`, para que la muestra sea honesta).
// Cada grupo trae su `n`, si llega al mínimo, el intervalo de Wilson al 95 % y
// los ids de sus partidas.

import {
  closedSplit,
  isStarted,
  notEnoughLine,
  outcomeOf,
  pct,
  rateGroup,
  sample,
  type RateGroup,
  type Sample,
} from './common';
import type { InsightPlaythrough } from './types';

type Closed = { pt: InsightPlaythrough; outcome: 'completed' | 'dropped' };

const groupBy = (
  items: readonly Closed[],
  keysOf: (pt: InsightPlaythrough) => string[],
): Map<string, Closed[]> => {
  const out = new Map<string, Closed[]>();
  for (const it of items) {
    for (const key of new Set(keysOf(it.pt))) {
      if (!out.has(key)) out.set(key, []);
      out.get(key)!.push(it);
    }
  }
  return out;
};

// ── C4 ──────────────────────────────────────────────────────────────────────

export const C4_MIN_CLOSED = 20;
export const C4_MIN_GROUP = 5;

export type DropDimension = 'genre' | 'origin' | 'platform';

export interface DropGroup extends RateGroup {
  dimension: DropDimension;
  /** Tasa de abandono del grupo / tu tasa media. */
  vsMean: number;
}

export interface DropRates {
  sample: Sample;
  meanDropRate: number;
  /** Grupos con muestra suficiente, de más a menos abandono. */
  groups: DropGroup[];
  /** Grupos sin muestra suficiente (para el «How it's calculated»). */
  smallGroups: number;
  worst: DropGroup | null;
  endlessExcluded: number;
}

export const dropRates = (playthroughs: readonly InsightPlaythrough[]): DropRates => {
  const { closed, endlessClosed } = closedSplit(playthroughs);
  const overall = rateGroup('all', closed, C4_MIN_CLOSED);
  const dims: [DropDimension, (pt: InsightPlaythrough) => string[]][] = [
    ['genre', (pt) => pt.genres],
    ['origin', (pt) => (pt.origin ? [pt.origin] : [])],
    ['platform', (pt) => (pt.playedPlatform ? [pt.playedPlatform] : [])],
  ];
  const groups: DropGroup[] = [];
  let smallGroups = 0;
  for (const [dimension, keysOf] of dims) {
    for (const [key, list] of groupBy(closed, keysOf)) {
      const g = rateGroup(key, list, C4_MIN_GROUP);
      if (!g.enough) {
        smallGroups++;
        continue;
      }
      groups.push({
        ...g,
        dimension,
        vsMean: overall.dropRate > 0 ? g.dropRate / overall.dropRate : 0,
      });
    }
  }
  groups.sort((a, b) => b.dropRate - a.dropRate || b.n - a.n);
  const worst = groups.find((g) => g.dropRate > overall.dropRate) ?? null;
  return {
    sample: sample(closed.length, C4_MIN_CLOSED),
    meanDropRate: overall.dropRate,
    groups,
    smallGroups,
    worst,
    endlessExcluded: endlessClosed.length,
  };
};

export const describeDropRates = (d: DropRates): string => {
  if (!d.sample.enough) return notEnoughLine(d.sample, 'finished or dropped games');
  if (!d.worst) return `You drop ${pct(d.meanDropRate)} of your games, about the same everywhere.`;
  const factor =
    d.worst.vsMean >= 2
      ? 'more than twice'
      : `${(Math.round(d.worst.vsMean * 10) / 10).toFixed(1)}×`;
  return `You drop ${d.worst.key} ${factor} as often as your average (${pct(d.worst.dropRate)} vs ${pct(d.meanDropRate)}).`;
};

// ── C7 ──────────────────────────────────────────────────────────────────────

export const C7_MIN_CLOSED = 20;
export const C7_MIN_BAND = 5;
/** Tramos de `hltbMain` en horas: [desde, hasta). */
export const C7_BANDS: readonly { label: string; from: number; to: number }[] = [
  { label: 'Under 10 h', from: 0, to: 10 },
  { label: '10–25 h', from: 10, to: 25 },
  { label: '25–50 h', from: 25, to: 50 },
  { label: 'Over 50 h', from: 50, to: Infinity },
];

export interface LengthBand extends RateGroup {
  label: string;
  from: number;
  to: number;
  /** Partidas en curso del tramo (no entran en la tasa). */
  ongoing: number;
}

export interface FinishByLength {
  sample: Sample;
  bands: LengthBand[];
  endlessExcluded: number;
  noHltb: number;
}

export const finishByLength = (playthroughs: readonly InsightPlaythrough[]): FinishByLength => {
  const { closed, endlessClosed } = closedSplit(playthroughs);
  const withHltb = closed.filter((c) => c.pt.hltbMain !== null && c.pt.hltbMain > 0);
  const ongoing = playthroughs.filter(
    (pt) => !pt.endless && isStarted(pt) && outcomeOf(pt) === 'ongoing' && pt.hltbMain !== null,
  );
  const inBand = (h: number, b: { from: number; to: number }): boolean => h >= b.from && h < b.to;
  return {
    sample: sample(withHltb.length, C7_MIN_CLOSED),
    bands: C7_BANDS.map((b) => ({
      ...rateGroup(
        b.label,
        withHltb.filter((c) => inBand(c.pt.hltbMain!, b)),
        C7_MIN_BAND,
      ),
      label: b.label,
      from: b.from,
      to: b.to,
      ongoing: ongoing.filter((pt) => inBand(pt.hltbMain!, b)).length,
    })),
    endlessExcluded: endlessClosed.length,
    noHltb: closed.length - withHltb.length,
  };
};

export const describeFinishByLength = (f: FinishByLength): string => {
  const ok = f.bands.filter((b) => b.enough);
  if (!f.sample.enough || ok.length < 2)
    return notEnoughLine(f.sample, 'finished or dropped games with an HLTB time');
  const first = ok[0]!;
  const last = ok[ok.length - 1]!;
  return `You finish ${pct(first.finishRate)} of games ${first.label.toLowerCase()}; ${last.label.toLowerCase()}, only ${Math.round(last.finishRate * 10)} in 10.`;
};

// ── C10 ─────────────────────────────────────────────────────────────────────

export const C10_MIN_CLOSED = 20;
export const C10_MIN_GROUP = 5;
/** Tramos de precio (moneda de la biblioteca): [desde, hasta). */
export const C10_PRICE_BANDS: readonly { label: string; from: number; to: number }[] = [
  { label: 'Under 5', from: 0, to: 5 },
  { label: '5–15', from: 5, to: 15 },
  { label: '15–30', from: 15, to: 30 },
  { label: 'Over 30', from: 30, to: Infinity },
];

export interface FinishByOriginAndPrice {
  sample: Sample;
  byOrigin: RateGroup[];
  byPrice: (RateGroup & { label: string; from: number; to: number })[];
  /** Sin compra: no entran en los tramos de precio. */
  unpriced: number;
  endlessExcluded: number;
}

/**
 * C10. Precio de una partida = suma de las compras de su JUEGO (todas sus
 * partidas): una rejugada costó lo mismo que la primera. Lo gratis o sin compra
 * apuntada no entra en los tramos de precio, solo en el origen.
 */
export const finishByOriginAndPrice = (
  playthroughs: readonly InsightPlaythrough[],
): FinishByOriginAndPrice => {
  const { closed, endlessClosed } = closedSplit(playthroughs);
  const price = new Map<string, number>();
  for (const pt of playthroughs)
    price.set(pt.gameId, (price.get(pt.gameId) ?? 0) + pt.spend.reduce((s, x) => s + x.amount, 0));
  const byOrigin = [...groupBy(closed, (pt) => (pt.origin ? [pt.origin] : [])).entries()]
    .map(([key, list]) => rateGroup(key, list, C10_MIN_GROUP))
    .sort((a, b) => b.n - a.n || a.key.localeCompare(b.key));
  const priced = closed.filter((c) => (price.get(c.pt.gameId) ?? 0) > 0);
  return {
    sample: sample(closed.length, C10_MIN_CLOSED),
    byOrigin,
    byPrice: C10_PRICE_BANDS.map((b) => ({
      ...rateGroup(
        b.label,
        priced.filter((c) => {
          const p = price.get(c.pt.gameId)!;
          return p >= b.from && p < b.to;
        }),
        C10_MIN_GROUP,
      ),
      label: b.label,
      from: b.from,
      to: b.to,
    })),
    unpriced: closed.length - priced.length,
    endlessExcluded: endlessClosed.length,
  };
};

export const describeFinishByOriginAndPrice = (f: FinishByOriginAndPrice): string => {
  const prices = f.byPrice.filter((b) => b.enough);
  if (!f.sample.enough) return notEnoughLine(f.sample, 'finished or dropped games');
  if (prices.length >= 2) {
    const cheap = prices[0]!;
    const dear = prices[prices.length - 1]!;
    const diff = dear.finishRate - cheap.finishRate;
    if (Math.abs(diff) < 0.1)
      return `Price makes little difference: ${pct(dear.finishRate)} finished ${dear.label.toLowerCase()} vs ${pct(cheap.finishRate)} ${cheap.label.toLowerCase()}.`;
    return diff > 0
      ? `The more you pay, the more you finish: ${pct(dear.finishRate)} ${dear.label.toLowerCase()} vs ${pct(cheap.finishRate)} ${cheap.label.toLowerCase()}.`
      : `You finish cheap games more: ${pct(cheap.finishRate)} ${cheap.label.toLowerCase()} vs ${pct(dear.finishRate)} ${dear.label.toLowerCase()}.`;
  }
  const origins = f.byOrigin.filter((o) => o.enough).sort((a, b) => b.finishRate - a.finishRate);
  if (origins.length >= 2)
    return `You finish ${pct(origins[0]!.finishRate)} of ${origins[0]!.key} games and ${pct(origins[origins.length - 1]!.finishRate)} of ${origins[origins.length - 1]!.key} ones.`;
  return notEnoughLine(sample(0, C10_MIN_GROUP), 'games per group');
};
