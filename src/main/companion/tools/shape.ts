import type { StateEventType } from '../../db/v2/schema';
import { lastPlayedDayOf, playDayOf, sessionDayOf } from '../../../shared/playDay';

// Ayudas para que las salidas sean compactas y estables: fechas como día
// local, textos recortados, estados con palabras y sesiones resumidas por
// tardes en vez de enumeradas.

/** Día local `YYYY-MM-DD` (lo que el jugador llama «una tarde»). */
export function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * La tarde de una sesión: su día de juego `YYYY-MM-DD` (de 06:00 a 06:00,
 * `shared/playDay`), así una noche que pasa de medianoche es una sola tarde.
 */
export const eveningKey = (date: Date): string => dayKey(playDayOf(date));

export const dayOrNull = (date: Date | null | undefined): string | null =>
  date ? dayKey(date) : null;

/**
 * El día de un «last played» sin su sesión: de juego si lleva hora, su fecha si
 * es de solo día (`lastPlayedDayOf`). Lo mismo que dicen la ficha y Sessions.
 */
export const lastPlayedDayOrNull = (date: Date | null | undefined): string | null =>
  date ? dayKey(lastPlayedDayOf(date)) : null;

/**
 * El día en que empezó un playthrough: si lo marcó una sesión medida, su día
 * de juego; si es la fecha tecleada de un evento, su calendario.
 */
export const playthroughStartDay = (
  playthrough: { startedAt: Date | null; startedBySession: boolean } | null | undefined,
): string | null => {
  if (!playthrough?.startedAt) return null;
  return playthrough.startedBySession
    ? eveningKey(playthrough.startedAt)
    : dayKey(playthrough.startedAt);
};

/** Recorta un texto largo a `max` caracteres con «…». Null se queda null. */
export function clip(text: string | null | undefined, max: number): string | null {
  if (text === null || text === undefined) return null;
  const trimmed = text.trim();
  if (trimmed === '') return null;
  return trimmed.length <= max ? trimmed : `${trimmed.slice(0, max - 1).trimEnd()}…`;
}

export const round1 = (value: number): number => Math.round(value * 10) / 10;

/**
 * El nombre de un playthrough solo si la persona se lo puso. «Playthrough 5»
 * es una etiqueta automática que cuenta también los borrados: el modelo la
 * repetía y la persona no reconocía esos nombres (TLK-H15).
 */
export const ownPlaythroughName = (label: string | null | undefined): string | null =>
  !label || /^Playthrough \d+$/.test(label.trim()) ? null : label;

/** El estado actual con la palabra que usa la app. */
export const STATUS_OF: Record<StateEventType, string> = {
  started: 'playing',
  completed: 'finished',
  dropped: 'dropped',
  on_hold: 'on_hold',
  resting: 'resting',
};

export const LIBRARY_STATUSES = [
  'playing',
  'finished',
  'dropped',
  'on_hold',
  'resting',
  'not_started',
] as const;
export type LibraryStatus = (typeof LIBRARY_STATUSES)[number];

/** Acepta también el plan_to_play de los DTO 1.x: no es un estado de juego. */
export const statusOf = (state: string | null): LibraryStatus => {
  const status = state === null ? undefined : (STATUS_OF as Record<string, string>)[state];
  return (status as LibraryStatus | undefined) ?? 'not_started';
};

export interface SessionLike {
  readonly startedAt: Date;
  readonly durationSec: number | null;
  /** Con ellas, una sesión sin hora va por su fecha (`sessionDayOf`). */
  readonly datePrecision?: string | null;
  readonly isManual?: boolean;
}

export interface EveningsSummary {
  /** Sesiones contadas (las abiertas cuentan, sin duración). */
  sessions: number;
  /** Días distintos con sesiones. */
  evenings: number;
  firstDay: string | null;
  lastDay: string | null;
  /** Mediana de minutos por tarde (sumando las sesiones del mismo día). */
  typicalMinutesPerEvening: number | null;
  longestEveningMinutes: number | null;
  /** El mayor hueco entre dos tardes seguidas, en días. */
  longestGapDays: number | null;
  /** Huecos de más de 30 días: cuántas veces lo dejó y volvió. */
  breaksOver30Days: number;
  /** Las últimas tardes, de la más reciente hacia atrás (acotado). */
  recentEvenings: { day: string; minutes: number }[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Resume sesiones por tardes y huecos. `recent` acota la lista de tardes. */
export function summariseEvenings(sessions: readonly SessionLike[], recent = 8): EveningsSummary {
  const byDay = new Map<string, number>();
  for (const session of sessions) {
    // El día de la sesión: de juego si lleva hora, su fecha si solo lleva el día.
    const key = dayKey(sessionDayOf(session));
    byDay.set(key, (byDay.get(key) ?? 0) + (session.durationSec ?? 0));
  }
  const days = [...byDay.keys()].sort();
  const minutes = days.map((day) => Math.round((byDay.get(day) ?? 0) / 60));
  const sorted = [...minutes].sort((a, b) => a - b);
  const median =
    sorted.length === 0
      ? null
      : sorted.length % 2 === 1
        ? sorted[(sorted.length - 1) / 2]
        : Math.round((sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2);
  let longestGap: number | null = null;
  let breaks = 0;
  for (let i = 1; i < days.length; i++) {
    const gap = Math.round(
      (Date.parse(`${days[i]}T12:00:00`) - Date.parse(`${days[i - 1]}T12:00:00`)) / DAY_MS,
    );
    longestGap = longestGap === null ? gap : Math.max(longestGap, gap);
    if (gap > 30) breaks += 1;
  }
  return {
    sessions: sessions.length,
    evenings: days.length,
    firstDay: days[0] ?? null,
    lastDay: days[days.length - 1] ?? null,
    typicalMinutesPerEvening: median,
    longestEveningMinutes: sorted.length > 0 ? sorted[sorted.length - 1] : null,
    longestGapDays: longestGap,
    breaksOver30Days: breaks,
    recentEvenings: days
      .slice(-recent)
      .reverse()
      .map((day) => ({ day, minutes: Math.round((byDay.get(day) ?? 0) / 60) })),
  };
}
