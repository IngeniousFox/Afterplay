// A4 «Pausas y regresos»: ¿vuelvo a los juegos o, si los dejo una semana, se
// mueren?
//
// Solo sesiones MEDIDAS. Para cada juego, cada hueco entre el final de una
// sesión y el inicio de la siguiente es un parón que TERMINÓ en regreso. El
// último parón (desde la última sesión hasta `now`) sigue abierto: está
// censurado, porque aún puedes volver.
//
// Probabilidad de volver tras X días sin tocarlo = parones de al menos X días
// que acabaron en regreso / parones de al menos X días (cerrados o abiertos).
// Es la lectura empírica de «si llevas X días sin tocarlo, ¿vuelves?». Con
// menos de `A4_MIN_AT_RISK` parones en un punto, ese punto queda en `null`.
//
// Los huecos de menos de un día son seguir jugando, no pausas: no forman la
// muestra, aunque sí salen en el primer tramo de la distribución.

import { DAY_MS, measuredSessions, notEnoughLine, pct, sample, type Sample } from './common';
import type { InsightSession, Ms } from './types';

export const A4_MIN_BREAKS = 20;
export const A4_MIN_AT_RISK = 5;
export const A4_POINTS = [1, 3, 7, 14, 21, 30, 60, 90, 180, 365] as const;
/** Tramos de la distribución de huecos, en días: [desde, hasta). */
export const A4_BUCKETS: readonly { label: string; from: number; to: number }[] = [
  { label: 'Under 1 day', from: 0, to: 1 },
  { label: '1–7 days', from: 1, to: 7 },
  { label: '7–30 days', from: 7, to: 30 },
  { label: '30–90 days', from: 30, to: 90 },
  { label: '90 days or more', from: 90, to: Infinity },
];
/** Un regreso «grande», como el momento `return` de Sessions. */
export const A4_BIG_RETURN_DAYS = 90;

export interface ReturnGap {
  gameId: string;
  days: number;
  /** Sesión con la que volviste. */
  returnSessionId: string;
  returnedAt: Ms;
}

export interface Returns {
  sample: Sample;
  gaps: ReturnGap[];
  buckets: { label: string; count: number }[];
  /** Probabilidad de volver tras X días; `rate` es `null` sin muestra en ese punto. */
  curve: { days: number; atRisk: number; returned: number; rate: number | null }[];
  /** Parones abiertos (desde la última sesión de cada juego hasta hoy). */
  open: { gameId: string; days: number; lastSessionId: string }[];
  /** Regresos de 90 días o más, del más largo al más corto. */
  bigReturns: ReturnGap[];
}

export const returns = (sessions: readonly InsightSession[], now: Ms): Returns => {
  const byGame = new Map<string, InsightSession[]>();
  for (const s of measuredSessions(sessions)) {
    if (!byGame.has(s.gameId)) byGame.set(s.gameId, []);
    byGame.get(s.gameId)!.push(s);
  }
  const gaps: ReturnGap[] = [];
  const open: Returns['open'] = [];
  for (const [gameId, list] of byGame) {
    list.sort((a, b) => a.startedAt - b.startedAt);
    let lastEnd = list[0]!.startedAt + list[0]!.durationSec * 1000;
    for (let i = 1; i < list.length; i++) {
      const s = list[i]!;
      const days = Math.max(0, s.startedAt - lastEnd) / DAY_MS;
      gaps.push({ gameId, days, returnSessionId: s.sessionId, returnedAt: s.startedAt });
      lastEnd = Math.max(lastEnd, s.startedAt + s.durationSec * 1000);
    }
    open.push({
      gameId,
      days: Math.max(0, now - lastEnd) / DAY_MS,
      lastSessionId: list[list.length - 1]!.sessionId,
    });
  }
  const curve = A4_POINTS.map((days) => {
    const returned = gaps.filter((g) => g.days >= days).length;
    const atRisk = returned + open.filter((o) => o.days >= days).length;
    return { days, atRisk, returned, rate: atRisk >= A4_MIN_AT_RISK ? returned / atRisk : null };
  });
  return {
    sample: sample(gaps.filter((g) => g.days >= 1).length, A4_MIN_BREAKS),
    gaps,
    buckets: A4_BUCKETS.map((b) => ({
      label: b.label,
      count: gaps.filter((g) => g.days >= b.from && g.days < b.to).length,
    })),
    curve,
    open,
    bigReturns: gaps.filter((g) => g.days >= A4_BIG_RETURN_DAYS).sort((a, b) => b.days - a.days),
  };
};

/** Probabilidad de volver tras `days` días, interpolando al punto anterior de la curva. */
export const returnRateAfter = (r: Returns, days: number): number | null => {
  let rate: number | null = null;
  for (const p of r.curve) if (p.days <= days) rate = p.rate;
  return rate;
};

export const describeReturns = (r: Returns): string => {
  if (!r.sample.enough) return notEnoughLine(r.sample, 'breaks between sessions');
  const point = [...r.curve].reverse().find((p) => p.days <= 30 && p.rate !== null);
  if (!point || point.rate === null) return notEnoughLine(r.sample, 'breaks between sessions');
  return `After ${point.days} days without touching a game, you come back ${pct(point.rate)} of the time.`;
};
