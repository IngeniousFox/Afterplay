// A5 «Constancia, sin culpa»: qué parte de tus días juegas, días activos por
// semana y la racha más larga de cada año. Sustituye al «0 days» gigante: la
// cifra es una proporción, no una cuenta atrás.
//
// Es DIARIA, así que solo usa sesiones MEDIDAS (regla 1). Un día cuenta como
// activo si suma al menos `A5_MIN_DAY_SECONDS` medidos ese día local: así el
// rabo de 2 minutos de una sesión que acaba a las 00:02 no inventa un día.
//
// El tramo va del primer día con sesiones (o el 1 de enero del año elegido)
// hasta `now` (o el 31 de diciembre). Antes de la primera sesión no hay
// medida, y esos días no cuentan como «no jugados».

import {
  measuredSessions,
  notEnoughLine,
  pct,
  sample,
  splitByPlayDay,
  playDayStart,
  startOfLocalWeek,
  yearOf,
  type Sample,
} from './common';
import type { InsightSession, Ms } from './types';

export const A5_MIN_ACTIVE_DAYS = 10;
export const A5_MIN_DAY_SECONDS = 5 * 60;
/** Semanas de la media móvil. */
export const A5_ROLLING_WEEKS = 4;

export interface Consistency {
  sample: Sample;
  year: number | null;
  activeDays: number;
  spanDays: number;
  /** Días activos / días del tramo. */
  activeShare: number;
  perWeek: number;
  weeks: { weekStart: Ms; activeDays: number; rolling: number }[];
  /** Racha más larga de cada año (se corta en el cambio de año). */
  longestStreakByYear: { year: number; days: number; start: Ms }[];
  longestStreak: { year: number; days: number; start: Ms } | null;
  /** Ids de sesiones de cada día activo, por clave de día. */
  sessionIdsByDay: Map<Ms, string[]>;
}

const nextDay = (day: Ms): Ms => {
  const d = new Date(day);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
};

export const consistency = (
  sessions: readonly InsightSession[],
  now: Ms,
  year: number | null = null,
): Consistency => {
  const seconds = new Map<Ms, number>();
  const ids = new Map<Ms, Set<string>>();
  for (const s of measuredSessions(sessions)) {
    for (const chunk of splitByPlayDay(s.startedAt, s.startedAt + s.durationSec * 1000)) {
      seconds.set(chunk.day, (seconds.get(chunk.day) ?? 0) + chunk.ms / 1000);
      if (!ids.has(chunk.day)) ids.set(chunk.day, new Set());
      ids.get(chunk.day)!.add(s.sessionId);
    }
  }
  const active = new Set(
    [...seconds].filter(([, sec]) => sec >= A5_MIN_DAY_SECONDS).map(([d]) => d),
  );
  const firstDay = Math.min(...[...seconds.keys()]);
  // «Hoy» es el día de juego de ahora: a las 02:00 sigue siendo ayer.
  const today = playDayStart(now);
  let from = Number.isFinite(firstDay) ? firstDay : today;
  let to = today;
  if (year !== null) {
    from = Math.max(from, new Date(year, 0, 1).getTime());
    to = Math.min(to, new Date(year, 11, 31).getTime());
  }
  const days: Ms[] = [];
  for (let d = from; d <= to; d = nextDay(d)) days.push(d);
  const activeInSpan = days.filter((d) => active.has(d));

  const weekMap = new Map<Ms, number>();
  for (const d of days) {
    const w = startOfLocalWeek(d);
    weekMap.set(w, (weekMap.get(w) ?? 0) + (active.has(d) ? 1 : 0));
  }
  const weekList = [...weekMap.entries()].sort((a, b) => a[0] - b[0]);
  const weeks = weekList.map(([weekStart, activeDays], i) => {
    const window = weekList.slice(Math.max(0, i - A5_ROLLING_WEEKS + 1), i + 1);
    return {
      weekStart,
      activeDays,
      rolling: window.reduce((sum, [, n]) => sum + n, 0) / window.length,
    };
  });

  const streaks = new Map<number, { year: number; days: number; start: Ms }>();
  let run = { year: 0, days: 0, start: 0 };
  let prev: Ms | null = null;
  for (const d of [...active].sort((a, b) => a - b)) {
    const y = yearOf(d);
    const continues = prev !== null && run.year === y && nextDay(prev) === d;
    run = continues ? { ...run, days: run.days + 1 } : { year: y, days: 1, start: d };
    const best = streaks.get(y);
    if (!best || run.days > best.days) streaks.set(y, run);
    prev = d;
  }
  const longestStreakByYear = [...streaks.values()].sort((a, b) => a.year - b.year);
  const scoped =
    year === null ? longestStreakByYear : longestStreakByYear.filter((s) => s.year === year);
  const longestStreak = scoped.reduce<Consistency['longestStreak']>(
    (best, s) => (!best || s.days > best.days ? s : best),
    null,
  );
  const spanDays = days.length;
  const activeShare = spanDays > 0 ? activeInSpan.length / spanDays : 0;
  const sessionIdsByDay = new Map<Ms, string[]>();
  for (const d of activeInSpan) sessionIdsByDay.set(d, [...(ids.get(d) ?? [])]);
  return {
    sample: sample(activeInSpan.length, A5_MIN_ACTIVE_DAYS),
    year,
    activeDays: activeInSpan.length,
    spanDays,
    activeShare,
    perWeek: activeShare * 7,
    weeks,
    longestStreakByYear,
    longestStreak,
    sessionIdsByDay,
  };
};

export const describeConsistency = (c: Consistency): string => {
  if (!c.sample.enough) return notEnoughLine(c.sample, 'days with measured play');
  const perWeek = (Math.round(c.perWeek * 10) / 10).toFixed(1);
  const streak = c.longestStreak ? ` Longest streak: ${c.longestStreak.days} days.` : '';
  return `You play on ${pct(c.activeShare)} of your days, about ${perWeek} a week.${streak}`;
};
