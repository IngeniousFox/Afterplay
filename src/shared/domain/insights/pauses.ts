// C5 «Pausas que vuelven»: cuando pones algo en On hold o Resting, ¿lo retomas?
//
// Cada evento `on_hold` o `resting` es una pausa. Su destino es el siguiente
// evento de la MISMA partida que no sea otra pausa (On hold y Resting son
// pausas de la misma partida, ver `playthroughState.ts`):
// - `started` o `completed` → volvió;
// - `dropped` → acabó abandonada;
// - ninguno → sigue en pausa.
// La espera solo se mide si las dos fechas tienen precisión de mes, día o
// fecha y hora (regla 2); el destino se cuenta siempre.
//
// Los `endless` van aparte (regla 3): en un juego infinito, descansar y
// volver es lo normal, y mezclarlos inflaría la tasa de regreso.

import {
  calendarDays,
  DURATION_PRECISIONS,
  median,
  notEnoughLine,
  pct,
  quantile,
  sample,
  sortedEvents,
  type Sample,
} from './common';
import type { InsightPlaythrough, Ms } from './types';

export const C5_MIN_PAUSES = 8;

export type PauseFate = 'returned' | 'dropped' | 'paused';

export interface Pause {
  playthroughId: string;
  gameId: string;
  title: string;
  type: 'on_hold' | 'resting';
  at: Ms;
  fate: PauseFate;
  /** Días hasta el destino (o hasta `now` si sigue en pausa); `null` sin fechas precisas. */
  days: number | null;
}

export interface PauseFlow {
  sample: Sample;
  pauses: Pause[];
  flows: Record<PauseFate, { count: number; playthroughIds: string[] }>;
  returnShare: number;
  medianWaitDays: number | null;
  /** El 90 % de los regresos llega antes de estos días. */
  p90WaitDays: number | null;
  endless: { pauses: number; returned: number };
}

const isPause = (type: string): type is 'on_hold' | 'resting' =>
  type === 'on_hold' || type === 'resting';

const pausesOf = (pt: InsightPlaythrough, now: Ms): Pause[] => {
  const events = sortedEvents(pt);
  const out: Pause[] = [];
  for (let i = 0; i < events.length; i++) {
    const e = events[i]!;
    if (!isPause(e.type)) continue;
    const next = events.slice(i + 1).find((x) => !isPause(x.type));
    const fate: PauseFate = !next ? 'paused' : next.type === 'dropped' ? 'dropped' : 'returned';
    const precise = DURATION_PRECISIONS.has(e.precision);
    const days = !precise
      ? null
      : next
        ? DURATION_PRECISIONS.has(next.precision)
          ? calendarDays(e.at, next.at)
          : null
        : calendarDays(e.at, now);
    out.push({
      playthroughId: pt.playthroughId,
      gameId: pt.gameId,
      title: pt.title,
      type: e.type,
      at: e.at,
      fate,
      days,
    });
  }
  return out;
};

export const pauseFlow = (playthroughs: readonly InsightPlaythrough[], now: Ms): PauseFlow => {
  const pauses = playthroughs.filter((pt) => !pt.endless).flatMap((pt) => pausesOf(pt, now));
  const endlessPauses = playthroughs.filter((pt) => pt.endless).flatMap((pt) => pausesOf(pt, now));
  const flow = (fate: PauseFate): { count: number; playthroughIds: string[] } => {
    const list = pauses.filter((p) => p.fate === fate);
    return { count: list.length, playthroughIds: [...new Set(list.map((p) => p.playthroughId))] };
  };
  const waits = pauses.filter((p) => p.fate === 'returned' && p.days !== null).map((p) => p.days!);
  return {
    sample: sample(pauses.length, C5_MIN_PAUSES),
    pauses,
    flows: { returned: flow('returned'), dropped: flow('dropped'), paused: flow('paused') },
    returnShare:
      pauses.length > 0 ? pauses.filter((p) => p.fate === 'returned').length / pauses.length : 0,
    medianWaitDays: median(waits),
    p90WaitDays: quantile(waits, 0.9),
    endless: {
      pauses: endlessPauses.length,
      returned: endlessPauses.filter((p) => p.fate === 'returned').length,
    },
  };
};

export const describePauseFlow = (p: PauseFlow): string => {
  if (!p.sample.enough) return notEnoughLine(p.sample, 'pauses');
  const wait =
    p.medianWaitDays !== null
      ? `, after a median wait of ${Math.round(p.medianWaitDays)} days`
      : '';
  return `${pct(p.returnShare)} of your pauses come back${wait}.`;
};
