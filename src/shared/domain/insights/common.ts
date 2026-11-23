// Piezas comunes de los cálculos de Stats y las REGLAS que comparten todos.
//
// Reglas de esta obra (stats-plan.md), aplicadas en cada fichero:
// 1. Las horas manuales nunca entran en nada horario ni diario. Lo que reparte
//    tiempo por hora del día, por día o por semana usa solo `InsightSession`
//    (medidas). `InsightPlaythrough.hours` solo se usa como total de una
//    partida (avance frente a HLTB, peso de una etiqueta, ritmo de un tramo).
// 2. Las precisiones `unknown` y `year` no entran en duraciones: ver
//    `DURATION_PRECISIONS` y `datedEvent`.
// 3. Los juegos `endless` van aparte en las tasas de terminados y abandonos.
// 4. Lo reconstruido (estados, logros, compras) nunca se suma a lo medido
//    (sesiones). Cuando una tarjeta usa las dos fuentes, cada cifra dice de
//    cuál viene (`source`).
//
// Todo se agrupa en hora LOCAL del proceso.

import type { InsightPlaythrough, InsightPrecision, InsightStateEvent, Ms } from './types';

export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

/** Precisiones con las que una fecha puede entrar en una duración. */
export const DURATION_PRECISIONS: ReadonlySet<InsightPrecision> = new Set([
  'datetime',
  'day',
  'month',
]);

/** Solo día o mejor: para duraciones cortas en días (C2, C9). */
export const DAY_PRECISIONS: ReadonlySet<InsightPrecision> = new Set(['datetime', 'day']);

/** Muestra de una tarjeta: tamaño, mínimo y si llega. */
export interface Sample {
  n: number;
  min: number;
  enough: boolean;
  /** Cuántos faltan para llegar al mínimo (0 si llega). */
  missing: number;
}

export const sample = (n: number, min: number): Sample => ({
  n,
  min,
  enough: n >= min,
  missing: Math.max(0, min - n),
});

const COUNTED_NOUN =
  /\b(session|game|year|month|day|week|break|purchase|pause|studio|achievement)s\b/;

/** Pasa a singular el primer sustantivo contado de una unidad («1 more game…»). */
export const unitFor = (n: number, unit: string): string =>
  n === 1 ? unit.replace(COUNTED_NOUN, '$1') : unit;

/** Frase única para una tarjeta sin muestra suficiente. `unit` va en plural. */
export const notEnoughLine = (s: Sample, unit: string): string =>
  `${s.missing} more ${unitFor(s.missing, unit)} to see this.`;

/** «1 day», «3 days». */
export const plural = (n: number, word: string): string => `${n} ${n === 1 ? word : `${word}s`}`;

export const median = (values: readonly number[]): number | null => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
};

export const quantile = (values: readonly number[], q: number): number | null => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo);
};

export const share = (part: number, total: number): number => (total > 0 ? part / total : 0);

/** Porcentaje entero para las frases. */
export const pct = (ratio: number): string => `${Math.round(ratio * 100)}%`;

/** Intervalo de Wilson al 95 % para una proporción. */
export const wilson = (successes: number, total: number): { lo: number; hi: number } => {
  if (total === 0) return { lo: 0, hi: 1 };
  const z = 1.96;
  const p = successes / total;
  const denom = 1 + (z * z) / total;
  const centre = p + (z * z) / (2 * total);
  const spread = z * Math.sqrt((p * (1 - p)) / total + (z * z) / (4 * total * total));
  return { lo: Math.max(0, (centre - spread) / denom), hi: Math.min(1, (centre + spread) / denom) };
};

// ── Fechas locales ─────────────────────────────────────────────────────────

export const startOfLocalDay = (ms: Ms): Ms => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

/** Día de la semana empezando en lunes: 0 = lunes … 6 = domingo. */
export const weekdayMon = (ms: Ms): number => (new Date(ms).getDay() + 6) % 7;

/** Lunes 00:00 local de la semana de `ms`. */
export const startOfLocalWeek = (ms: Ms): Ms => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - weekdayMon(ms)).getTime();
};

/** Clave de mes `año * 12 + mes (0-11)`, igual que `dateMath.monthKey`. */
export const monthKeyOf = (ms: Ms): number => {
  const d = new Date(ms);
  return d.getFullYear() * 12 + d.getMonth();
};

export const monthKeyStart = (key: number): Ms =>
  new Date(Math.floor(key / 12), key % 12, 1).getTime();

export const yearOf = (ms: Ms): number => new Date(ms).getFullYear();

/** Días de calendario locales entre dos instantes (sobrevive al cambio de hora). */
export const calendarDays = (from: Ms, to: Ms): number =>
  Math.round((startOfLocalDay(to) - startOfLocalDay(from)) / DAY_MS);

/**
 * Corta el intervalo [start, end) en trozos que no cruzan ninguna frontera de
 * hora local. Cada trozo trae su inicio y su duración en ms. Una sesión de
 * 23:30 a 02:00 da tres trozos (23, 0 y 1), y el de 0 h cae en el día siguiente.
 */
export const splitByLocalHour = (start: Ms, end: Ms): { at: Ms; ms: number }[] => {
  const chunks: { at: Ms; ms: number }[] = [];
  let cursor = start;
  while (cursor < end) {
    const d = new Date(cursor);
    const next = new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1).getTime();
    // En el cambio de hora la «hora siguiente» local puede no avanzar; la
    // frontera real nunca está más lejos de una hora UTC.
    const boundary = next > cursor ? Math.min(next, cursor + HOUR_MS) : cursor + HOUR_MS;
    const stop = Math.min(boundary, end);
    chunks.push({ at: cursor, ms: stop - cursor });
    cursor = stop;
  }
  return chunks;
};

/** Corta [start, end) por días locales. */
export const splitByLocalDay = (start: Ms, end: Ms): { day: Ms; ms: number }[] => {
  const chunks: { day: Ms; ms: number }[] = [];
  let cursor = start;
  while (cursor < end) {
    const day = startOfLocalDay(cursor);
    const d = new Date(day);
    const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
    const stop = Math.min(next, end);
    chunks.push({ day, ms: stop - cursor });
    cursor = stop;
  }
  return chunks;
};

// ── Eventos y estado de una partida ────────────────────────────────────────

export const sortedEvents = (pt: InsightPlaythrough): InsightStateEvent[] =>
  [...pt.events].sort((a, b) => a.at - b.at);

/**
 * Intervalo que cubre la fecha de un evento según su precisión: un evento «de
 * mes» puede haber pasado cualquier día de ese mes. `null` si la precisión no
 * vale para duraciones (`year`, `unknown`).
 */
export const eventRange = (event: InsightStateEvent): { lo: Ms; hi: Ms } | null => {
  if (!DURATION_PRECISIONS.has(event.precision)) return null;
  const d = new Date(event.at);
  if (event.precision === 'datetime') return { lo: event.at, hi: event.at };
  if (event.precision === 'day') {
    const lo = startOfLocalDay(event.at);
    return { lo, hi: new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() - 1 };
  }
  const lo = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  return { lo, hi: new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime() - 1 };
};

export type Outcome = 'completed' | 'dropped' | 'ongoing' | 'unstarted';

/**
 * Cómo está la partida según su último evento: `completed`/`dropped` cierran;
 * `started`, `on_hold` y `resting` la dejan en curso. Sin eventos, una partida
 * con horas está en curso y una sin horas no ha empezado.
 */
export const outcomeOf = (pt: InsightPlaythrough): Outcome => {
  const events = sortedEvents(pt);
  const last = events[events.length - 1];
  if (!last) return pt.hours > 0 ? 'ongoing' : 'unstarted';
  if (last.type === 'completed') return 'completed';
  if (last.type === 'dropped') return 'dropped';
  return 'ongoing';
};

export const isClosed = (o: Outcome): o is 'completed' | 'dropped' =>
  o === 'completed' || o === 'dropped';

/** Partida empezada: tiene horas o algún evento de estado. */
export const isStarted = (pt: InsightPlaythrough): boolean => pt.hours > 0 || pt.events.length > 0;

/** Primer `started` con fecha válida para duraciones. */
export const datedStart = (pt: InsightPlaythrough): InsightStateEvent | null =>
  sortedEvents(pt).find((e) => e.type === 'started' && DURATION_PRECISIONS.has(e.precision)) ??
  null;

/**
 * Las partidas cerradas que cuentan en una tasa de terminados/abandonos, con
 * los `endless` APARTE (regla 3).
 */
export const closedSplit = (
  playthroughs: readonly InsightPlaythrough[],
): {
  closed: { pt: InsightPlaythrough; outcome: 'completed' | 'dropped' }[];
  endlessClosed: { pt: InsightPlaythrough; outcome: 'completed' | 'dropped' }[];
} => {
  const closed: { pt: InsightPlaythrough; outcome: 'completed' | 'dropped' }[] = [];
  const endlessClosed: { pt: InsightPlaythrough; outcome: 'completed' | 'dropped' }[] = [];
  for (const pt of playthroughs) {
    const outcome = outcomeOf(pt);
    if (!isClosed(outcome)) continue;
    (pt.endless ? endlessClosed : closed).push({ pt, outcome });
  }
  return { closed, endlessClosed };
};

/** Tasa de terminados de un grupo cerrado, con sus ids para el desglose. */
export interface RateGroup {
  key: string;
  completed: number;
  dropped: number;
  /** completed + dropped */
  n: number;
  enough: boolean;
  finishRate: number;
  dropRate: number;
  /** Intervalo de Wilson al 95 % de la tasa de terminados. */
  interval: { lo: number; hi: number };
  playthroughIds: string[];
  gameIds: string[];
}

export const rateGroup = (
  key: string,
  items: readonly { pt: InsightPlaythrough; outcome: 'completed' | 'dropped' }[],
  min: number,
): RateGroup => {
  const completed = items.filter((i) => i.outcome === 'completed').length;
  const n = items.length;
  return {
    key,
    completed,
    dropped: n - completed,
    n,
    enough: n >= min,
    finishRate: share(completed, n),
    dropRate: share(n - completed, n),
    interval: wilson(completed, n),
    playthroughIds: items.map((i) => i.pt.playthroughId),
    gameIds: [...new Set(items.map((i) => i.pt.gameId))],
  };
};

/** Horas por juego sumando sus partidas. */
export const hoursByGame = (playthroughs: readonly InsightPlaythrough[]): Map<string, number> => {
  const out = new Map<string, number>();
  for (const pt of playthroughs) out.set(pt.gameId, (out.get(pt.gameId) ?? 0) + pt.hours);
  return out;
};

/** Sesiones medidas válidas (regla 1): descarta manuales y duraciones no positivas. */
export const measuredSessions = <T extends { durationSec: number; manual?: boolean }>(
  sessions: readonly T[],
): T[] => sessions.filter((s) => !s.manual && s.durationSec > 0);

export const WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];
export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
