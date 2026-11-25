// LA ESCALA Y LOS HÁBITOS DE LA GUÍA DE HOME ("Tonight's guide").
//
// Puro: sin React, sin IPC y con `now` inyectado. Lo usa `tonight.ts`, que es
// quien monta los canales; aquí solo vive lo que tiene que ver con el reloj:
//
//   · La escala de la guía: desde `now` redondeado hacia abajo a la media hora,
//     270 minutos, un rótulo cada 30. Todo lo que se dibuja en ella pasa por
//     `guidePct`, así que posición, ancho y rótulos salen del mismo cálculo.
//   · Las horas habituales del día de la semana de hoy: minutos por hora del
//     día de las sesiones medidas de 5 minutos o más. Una sesión que cruza la
//     medianoche reparte sus minutos en sus horas reales, pero cuenta para el
//     día en que EMPEZÓ (la rejilla A1 de Stats la reparte entre los dos días;
//     aquí se pregunta «qué hago los miércoles por la noche», y las 00:30 de
//     esa noche son del miércoles).
//   · La sesión habitual con un juego: la mediana de sus sesiones medidas.

import { splitByLocalHour } from '../insights/common';

export type Ms = number;

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

/** Duración de la guía, en minutos. */
export const GUIDE_SPAN_MIN = 270;
/** Un rótulo cada media hora. */
export const GUIDE_TICK_MIN = 30;
/** Las sesiones más cortas no dicen nada de cuándo ni cuánto juegas. */
export const MIN_SITTING_SEC = 5 * 60;
/** Sesiones de ese día de la semana que hacen falta para hablar de él. */
export const USUAL_MIN_SESSIONS = 8;
/** Cuota mínima de una hora para sombrearla. */
export const USUAL_MIN_SHARE = 0.06;
/** Sesiones de un juego que hacen falta para su mediana propia. */
export const SITTING_MIN_SESSIONS = 3;

/** Una sesión como la ve Home: solo lo que hace falta para medir. */
export type TonightSession = {
  gameId: string;
  startedAt: Ms;
  endedAt: Ms | null;
  durationSec: number | null;
  /** Las manuales de la 1.x no son un momento concreto: no cuentan. */
  manual: boolean;
  note: string | null;
};

/** Cerrada, medida y de 5 minutos o más. */
export const isSitting = (session: TonightSession): boolean =>
  !session.manual &&
  session.endedAt !== null &&
  session.durationSec !== null &&
  session.durationSec >= MIN_SITTING_SEC;

/** Segundos medidos de una sesión hasta `now` (una abierta cuenta hasta ahora). */
export const measuredSeconds = (session: TonightSession, now: Ms): number => {
  if (session.manual) return 0;
  if (session.endedAt !== null) return Math.max(0, session.durationSec ?? 0);
  return Math.max(0, (now - session.startedAt) / 1000);
};

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[middle] ?? 0)
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
};

export type Sittings = {
  /** Mediana de todas las sesiones, o null sin ninguna. */
  global: number | null;
  /** Mediana por juego, solo con `SITTING_MIN_SESSIONS` o más. */
  byGame: Map<string, number>;
};

/** Las medianas de la sesión habitual, en segundos. */
export const sittingsOf = (sessions: readonly TonightSession[]): Sittings => {
  const all: number[] = [];
  const perGame = new Map<string, number[]>();
  for (const session of sessions) {
    if (!isSitting(session)) continue;
    const seconds = session.durationSec ?? 0;
    all.push(seconds);
    const list = perGame.get(session.gameId) ?? [];
    list.push(seconds);
    perGame.set(session.gameId, list);
  }
  const byGame = new Map<string, number>();
  for (const [gameId, list] of perGame) {
    if (list.length >= SITTING_MIN_SESSIONS) byGame.set(gameId, median(list));
  }
  return { global: all.length > 0 ? median(all) : null, byGame };
};

/** La sesión habitual con un juego: la suya si hay muestra; si no, la global. */
export const sittingFor = (sittings: Sittings, gameId: string | null): number | null =>
  (gameId !== null ? sittings.byGame.get(gameId) : undefined) ?? sittings.global;

// ── Horas habituales ────────────────────────────────────────────────────────

export const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export type UsualHours = {
  /** 0 = domingo, como `Date.getDay()`. */
  weekday: number;
  /** Sesiones de ese día de la semana que entraron en la cuenta. */
  sessions: number;
  /** Sin muestra suficiente, null: ni se sombrea ni se habla de franja. */
  shaded: boolean[] | null;
  /** El tramo contiguo más largo de horas sombreadas (puede cruzar la medianoche). */
  run: { startHour: number; hours: number } | null;
};

export const usualHoursOf = (sessions: readonly TonightSession[], now: Ms): UsualHours => {
  const weekday = new Date(now).getDay();
  const ofDay = sessions.filter(
    (session) => isSitting(session) && new Date(session.startedAt).getDay() === weekday,
  );
  if (ofDay.length < USUAL_MIN_SESSIONS) {
    return { weekday, sessions: ofDay.length, shaded: null, run: null };
  }
  const minutes = Array.from({ length: 24 }, () => 0);
  for (const session of ofDay) {
    const end = session.startedAt + (session.durationSec ?? 0) * 1000;
    for (const chunk of splitByLocalHour(session.startedAt, end)) {
      const hour = new Date(chunk.at).getHours();
      minutes[hour] = (minutes[hour] ?? 0) + chunk.ms / MINUTE_MS;
    }
  }
  const total = minutes.reduce((sum, value) => sum + value, 0);
  const shaded = minutes.map((value) => total > 0 && value / total >= USUAL_MIN_SHARE);
  return { weekday, sessions: ofDay.length, shaded, run: longestRun(shaded) };
};

/** El tramo contiguo más largo, cíclico (22-23-0-1 es uno solo). Empate: el primero del día. */
export const longestRun = (shaded: readonly boolean[]): UsualHours['run'] => {
  const count = shaded.filter(Boolean).length;
  if (count === 0) return null;
  if (count === 24) return { startHour: 0, hours: 24 };
  let best: { startHour: number; hours: number } | null = null;
  for (let hour = 0; hour < 24; hour++) {
    if (!shaded[hour] || shaded[(hour + 23) % 24]) continue;
    let length = 0;
    while (length < 24 && shaded[(hour + length) % 24]) length++;
    if (!best || length > best.hours) best = { startHour: hour, hours: length };
  }
  return best;
};

/** La medianoche local del día de `at` más `hour` horas (las horas > 23 caen al día siguiente). */
const atHourOf = (at: Ms, hour: number): Ms => {
  const date = new Date(at);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour).getTime();
};

/**
 * Lo que queda de la franja habitual de hoy, en ms, con sus extremos. Si la
 * franja ya pasó, null. Una franja que cruza la medianoche y empezó ayer
 * (son las 00:30 y la franja va de 21 a 2) también cuenta.
 */
export const usualWindowLeft = (
  usual: UsualHours,
  now: Ms,
): { from: Ms; to: Ms; leftMs: number } | null => {
  if (!usual.run) return null;
  const { startHour, hours } = usual.run;
  for (const dayShift of [-1, 0]) {
    const from = atHourOf(now, startHour + dayShift * 24);
    const to = atHourOf(now, startHour + dayShift * 24 + hours);
    if (to > now) return { from, to, leftMs: to - Math.max(from, now) };
  }
  return null;
};

// ── La escala ───────────────────────────────────────────────────────────────

export type GuideScale = {
  start: Ms;
  end: Ms;
  now: Ms;
};

/** `now` redondeado hacia abajo a la media hora y 270 minutos desde ahí. */
export const guideScaleOf = (now: Ms): GuideScale => {
  const date = new Date(now);
  const start = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    date.getHours(),
    date.getMinutes() < 30 ? 0 : 30,
  ).getTime();
  return { start, end: start + GUIDE_SPAN_MIN * MINUTE_MS, now };
};

/** Posición en la guía, en % de su ancho, recortada a [0, 100]. */
export const guidePct = (scale: GuideScale, at: Ms): number =>
  Math.min(100, Math.max(0, ((at - scale.start) / (scale.end - scale.start)) * 100));

/** Los rótulos: uno cada media hora, extremos incluidos. */
export const guideTicks = (scale: GuideScale): { at: Ms; pct: number }[] => {
  const ticks: { at: Ms; pct: number }[] = [];
  for (let minute = 0; minute <= GUIDE_SPAN_MIN; minute += GUIDE_TICK_MIN) {
    const at = scale.start + minute * MINUTE_MS;
    ticks.push({ at, pct: guidePct(scale, at) });
  }
  return ticks;
};

/**
 * Las horas sombreadas que caen dentro de la guía, unidas en tramos. Las horas
 * de después de medianoche usan la misma fila de hoy: son la continuación de la
 * noche que empezó hoy.
 */
export const shadedSpans = (
  scale: GuideScale,
  usual: UsualHours,
): { left: number; width: number }[] => {
  const { shaded } = usual;
  if (!shaded) return [];
  const spans: { left: number; width: number }[] = [];
  let cursor = scale.start;
  let open: Ms | null = null;
  while (cursor < scale.end) {
    const date = new Date(cursor);
    const next = Math.min(
      scale.end,
      new Date(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours() + 1).getTime(),
    );
    const lit = shaded[date.getHours()] === true;
    if (lit && open === null) open = cursor;
    if (!lit && open !== null) {
      spans.push({
        left: guidePct(scale, open),
        width: guidePct(scale, cursor) - guidePct(scale, open),
      });
      open = null;
    }
    cursor = next > cursor ? next : cursor + HOUR_MS;
  }
  if (open !== null) {
    spans.push({ left: guidePct(scale, open), width: 100 - guidePct(scale, open) });
  }
  return spans;
};
