// B7 «Del carrito a la partida»: cuánto tardas en jugar lo que compras.
//
// Por juego, su PRIMERA compra (`InsightSpend`, solo compras) frente a su
// primera partida: primera sesión medida o primer `started` con precisión de
// día o fecha y hora. Aquí no vale la de mes: el umbral es de 30 días y un
// «marzo» puede ser cualquier día de marzo (regla 2, más estricta).
//
// - Jugado antes de comprarlo (p. ej. probado y luego comprado): aparte
//   (`playedBefore`), fuera de la mediana.
// - Comprado y sin jugar: censurado (`notYet`), con los días que lleva.
// - % en 30 días = jugados en 30 días / (jugados + sin jugar comprados hace
//   30 días o más). Lo comprado ayer no cuenta como fracaso.

import {
  calendarDays,
  DAY_MS,
  DAY_PRECISIONS,
  median,
  notEnoughLine,
  pct,
  sample,
  startOfLocalDay,
  type Sample,
} from './common';
import { firstPlayByGame } from './releaseDelay';
import type { InsightPlaythrough, InsightSession, Ms } from './types';

export const B7_MIN_PURCHASES = 20;
export const B7_WITHIN_DAYS = 30;
/** Tramos del histograma, en días: [desde, hasta). */
export const B7_BINS: readonly { label: string; from: number; to: number }[] = [
  { label: 'Within a week', from: 0, to: 7 },
  { label: '1–4 weeks', from: 7, to: 30 },
  { label: '1–3 months', from: 30, to: 90 },
  { label: '3–6 months', from: 90, to: 180 },
  { label: '6–12 months', from: 180, to: 365 },
  { label: 'Over a year', from: 365, to: Infinity },
];

export interface PurchaseItem {
  gameId: string;
  title: string;
  purchasedAt: Ms;
  amount: number;
  days: number;
}

export interface PurchaseToPlay {
  sample: Sample;
  played: PurchaseItem[];
  playedBefore: PurchaseItem[];
  notYet: PurchaseItem[];
  medianDays: number | null;
  withinShare: number | null;
  bins: { label: string; count: number; gameIds: string[] }[];
}

export const purchaseToPlay = (
  playthroughs: readonly InsightPlaythrough[],
  sessions: readonly InsightSession[],
  now: Ms,
): PurchaseToPlay => {
  const firstBuy = new Map<string, { at: Ms; amount: number; title: string }>();
  for (const pt of playthroughs) {
    for (const s of pt.spend) {
      const prev = firstBuy.get(pt.gameId);
      if (!prev || s.at < prev.at)
        firstBuy.set(pt.gameId, { at: s.at, amount: s.amount, title: pt.title });
    }
  }
  const firstPlay = firstPlayByGame(playthroughs, sessions, DAY_PRECISIONS);
  const played: PurchaseItem[] = [];
  const playedBefore: PurchaseItem[] = [];
  const notYet: PurchaseItem[] = [];
  for (const [gameId, buy] of firstBuy) {
    const fp = firstPlay.get(gameId);
    const base = { gameId, title: buy.title, purchasedAt: buy.at, amount: buy.amount };
    if (!fp) notYet.push({ ...base, days: calendarDays(buy.at, now) });
    else if (fp.at < startOfLocalDay(buy.at))
      playedBefore.push({ ...base, days: calendarDays(buy.at, fp.at) });
    else played.push({ ...base, days: calendarDays(buy.at, fp.at) });
  }
  const within = played.filter((p) => p.days <= B7_WITHIN_DAYS).length;
  const oldUnplayed = notYet.filter((p) => now - p.purchasedAt >= B7_WITHIN_DAYS * DAY_MS).length;
  const denom = played.length + oldUnplayed;
  const s = sample(played.length, B7_MIN_PURCHASES);
  return {
    sample: s,
    played,
    playedBefore,
    notYet,
    medianDays: median(played.map((p) => p.days)),
    withinShare: s.enough && denom > 0 ? within / denom : null,
    bins: B7_BINS.map((b) => {
      const inBin = played.filter((p) => p.days >= b.from && p.days < b.to);
      return { label: b.label, count: inBin.length, gameIds: inBin.map((p) => p.gameId) };
    }),
  };
};

export const describePurchaseToPlay = (p: PurchaseToPlay): string => {
  if (!p.sample.enough || p.medianDays === null || p.withinShare === null)
    return notEnoughLine(p.sample, 'purchases you have played');
  return `You play ${pct(p.withinShare)} of what you buy within ${B7_WITHIN_DAYS} days; the median wait is ${Math.round(p.medianDays)} days.`;
};
