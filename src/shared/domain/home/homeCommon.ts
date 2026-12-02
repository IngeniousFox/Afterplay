// LO QUE COMPARTEN LAS PANTALLAS DE HOME, sin depender de ninguna.
//
// Nació dentro del televisor (`tonight.ts` y `tonightTime.ts`) y se sacó aquí
// cuando llegó la estantería (`shelf.ts`): la forma mínima de una sesión, cómo
// se miden sus segundos, la mediana, los días de calendario y el pie (última
// sesión, dos semanas, racha y último logro). El televisor lo reexporta con sus
// nombres de siempre, así que quitarlo no obliga a tocar esto.
//
// Puro: sin React, sin IPC, con `now` inyectado y todo en hora LOCAL.

import { DAY_MS, startOfDayMs } from '../../dateMath';
import { playDayMsOf, playDaysBetween } from '../../playDay';

export type Ms = number;

/** Las sesiones más cortas no dicen nada de cuándo ni cuánto juegas. */
export const MIN_SITTING_SEC = 5 * 60;

/** Una sesión como la ve Home: solo lo que hace falta para medir. */
export type HomeSession = {
  gameId: string;
  startedAt: Ms;
  endedAt: Ms | null;
  durationSec: number | null;
  /** Las manuales de la 1.x no son un momento concreto: no cuentan. */
  manual: boolean;
  note: string | null;
  /**
   * Abierta en OTRO dispositivo: hasta dónde cuenta (su última señal,
   * `shared/liveSession` `openSessionEndMs`). Sin él (o null), una abierta es
   * de este PC y cuenta hasta ahora (P3-H2).
   */
  openUntil?: Ms | null;
};

/** Cerrada, medida y de 5 minutos o más. */
export const isSitting = (session: HomeSession): boolean =>
  !session.manual &&
  session.endedAt !== null &&
  session.durationSec !== null &&
  session.durationSec >= MIN_SITTING_SEC;

/**
 * Segundos medidos de una sesión hasta `now`. Una abierta de este PC cuenta
 * hasta ahora; una de otro dispositivo, hasta su última señal (`openUntil`),
 * así que no crece con el reloj de este PC (P3-H2).
 */
export const measuredSeconds = (session: HomeSession, now: Ms): number => {
  if (session.manual) return 0;
  if (session.endedAt !== null) return Math.max(0, session.durationSec ?? 0);
  const end = Math.min(now, session.openUntil ?? now);
  return Math.max(0, (end - session.startedAt) / 1000);
};

/** Mediana; 0 con la lista vacía (quien llama decide antes si hay muestra). */
export const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[middle] ?? 0)
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
};

/** Días de calendario locales de `from` a `to` (sobrevive al cambio de hora). */
export const calendarDays = (from: Ms, to: Ms): number =>
  Math.round((startOfDayMs(new Date(to)) - startOfDayMs(new Date(from))) / DAY_MS);

/** La medianoche local del día de `at`. Para fechas de calendario (logros, finales). */
export const localDay = (at: Ms): Ms => startOfDayMs(new Date(at));

/**
 * ¿Un final con fecha posterior a hoy (P3-H12)? Con su grano: uno «de 2030» o
 * «de marzo de 2030» lo es; uno «de este año» no, aunque su 1 de enero ya pasó.
 * `today` es la medianoche local de hoy.
 */
export const isFutureFinish = (completed: { at: Ms; precision: string }, today: Ms): boolean => {
  const date = new Date(completed.at);
  const now = new Date(today);
  if (completed.precision === 'year') return date.getFullYear() > now.getFullYear();
  if (completed.precision === 'month') {
    return date.getFullYear() * 12 + date.getMonth() > now.getFullYear() * 12 + now.getMonth();
  }
  return localDay(completed.at) > today;
};

// El tiempo JUGADO va por el día de juego (de 06:00 a 06:00, `shared/playDay`):
// una noche que pasa de medianoche es de la tarde en que empezó.

/** La medianoche del día de juego de un instante de sesión. */
export const playDay = (at: Ms): Ms => playDayMsOf(at);

/** Días de juego de `from` a `to` (0 = el mismo día de juego). */
export const playDays = (from: Ms, to: Ms): number => playDaysBetween(from, to);

// ── El pie ──────────────────────────────────────────────────────────────────

export type HomeUnlock = {
  gameId: string;
  gameTitle: string;
  achievementId: string;
  name: string;
  at: Ms;
};

export type HomeFooter = {
  /** Días de juego desde la última sesión medida (0 = hoy). */
  daysSinceLast: number | null;
  twoWeeks: { seconds: number; games: number } | null;
  run: { kind: 'current'; days: number } | { kind: 'last'; days: number; from: Ms; to: Ms } | null;
  achievement: HomeUnlock | null;
};

const TWO_WEEKS_DAYS = 14;

export const footerOf = (
  sessions: readonly HomeSession[],
  unlocks: readonly HomeUnlock[],
  now: Ms,
): HomeFooter => {
  // Sin recortar por `now`: llega redondeado al minuto y una sesión recién abierta
  // empezó segundos después.
  const measured = sessions.filter((session) => !session.manual);
  const last = measured.reduce<Ms | null>(
    (latest, session) =>
      latest === null || session.startedAt > latest ? session.startedAt : latest,
    null,
  );

  // «Hoy» y las dos semanas van por el día de juego: la ventana empieza a las
  // 06:00 de hace trece días.
  const today = playDay(now);
  const windowStart = new Date(today);
  windowStart.setDate(windowStart.getDate() - (TWO_WEEKS_DAYS - 1));
  windowStart.setHours(6);
  let seconds = 0;
  const games = new Set<string>();
  for (const session of measured) {
    if (session.startedAt < windowStart.getTime()) continue;
    const value = measuredSeconds(session, now);
    if (value <= 0) continue;
    seconds += value;
    games.add(session.gameId);
  }

  // Rachas: días con al menos una sesión medida (abierta incluida), como Stats.
  const dayKeys = new Set(measured.map((session) => playDay(session.startedAt)));
  const days = [...dayKeys].sort((a, b) => a - b);
  const runs: { from: Ms; to: Ms; days: number }[] = [];
  for (const day of days) {
    const previous = runs[runs.length - 1];
    if (previous && Math.round((day - previous.to) / DAY_MS) === 1) {
      previous.to = day;
      previous.days += 1;
    } else {
      runs.push({ from: day, to: day, days: 1 });
    }
  }
  // Un solo día no es una racha (HOM-H11: «On a 1-day run»): la racha en
  // marcha se dice desde dos días seguidos; con uno solo, se dice la última
  // de verdad, si la hubo.
  const yesterday = startOfDayMs(new Date(new Date(today).setDate(new Date(today).getDate() - 1)));
  const latestRun = runs[runs.length - 1] ?? null;
  const lastRealRun = [...runs].reverse().find((item) => item.days >= 2) ?? null;
  let run: HomeFooter['run'] = null;
  if (latestRun && latestRun.days >= 2 && (latestRun.to === today || latestRun.to === yesterday)) {
    run = { kind: 'current', days: latestRun.days };
  } else if (lastRealRun) {
    run = { kind: 'last', days: lastRealRun.days, from: lastRealRun.from, to: lastRealRun.to };
  }

  return {
    daysSinceLast: last === null ? null : playDays(last, now),
    twoWeeks: seconds > 0 ? { seconds, games: games.size } : null,
    run,
    achievement: unlocks[0] ?? null,
  };
};
