import type { StatsAchievementSeries } from '../../../../../shared/domain/statsInsights';
import type { InsightSession, InsightUnlock } from '../../../../../shared/domain/insights/types';
import type { DhSession } from '../../../../../shared/domain/insights/dh/types';
import type { FocusWeek } from '../../../../../shared/domain/insights/focus';
import type { Consistency } from '../../../../../shared/domain/insights/consistency';
import type { H5Result } from '../../../../../shared/domain/insights/dh/records';
import {
  monthKeyOf,
  sample as sampleOf,
  splitByLocalDay,
  yearOf,
  type Sample,
} from '../../../../../shared/domain/insights/common';
import {
  A8_MIN_UNLOCKS,
  type HourWeekGrid,
  type PeakWindow,
  type UnlockHourGrid,
} from '../../../../../shared/domain/insights/hourGrid';

// EL ADAPTADOR DE «WHEN YOU PLAYED» (Overview › capítulo 1): de lo que el
// renderer ya tiene (las sesiones de `sessions:getRange` y el DTO de
// `stats:getInsights`) a las entradas de los cálculos A1, A3, A5, A8 y H5, y
// de sus salidas a lo que pintan las tarjetas (desgloses, tiras, series).
//
// Puro y sin React: se prueba en `__tests__/whenYouPlayedAdapter.test.ts`.
//
// Reglas que aplica aquí (stats-plan.md):
// - Solo sesiones MEDIDAS y CERRADAS (`isManual` fuera, abiertas fuera): las
//   horas manuales y las importadas de la 1.x no tienen reloj.
// - El filtro Device se aplica a las sesiones. Los logros no llevan
//   dispositivo: A8 enseña todos y la tarjeta lo dice.
// - Solo logros con fecha fiable (`reliableAt`); los rescates no son fecha.

export type PeriodYear = number | 'all';

/** Lo que el adaptador lee de una sesión (`SessionWithGame` lo cumple). */
export type ChapterSessionRow = {
  id: string;
  gameId: string;
  gameTitle: string;
  coverUrl: string | null;
  startedAt: Date;
  endedAt: Date | null;
  durationSec: number | null;
  isManual: boolean;
  deviceId?: string | null;
};

/** Lo que el desglose necesita de un juego. */
export type GameRef = { gameId: string; title: string; coverUrl: string | null };

export const yearOrNull = (year: PeriodYear): number | null => (year === 'all' ? null : year);

/**
 * El rango de `sessions:getRange` que trae TODA la historia medida (las
 * sesiones medidas empiezan, como muy pronto, con la 1.x). Una consulta para
 * todos los años: el filtro Year se aplica en el renderer y los titulares
 * comparan el año con los demás. El fin es el día siguiente a `today`, así que
 * la clave de la consulta solo cambia de un día a otro.
 */
export const allSessionsRange = (today: Date): { from: Date; to: Date } => ({
  from: new Date(2000, 0, 1),
  to: new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1),
});

/**
 * La línea de una tarjeta de sesiones sin NINGUNA en el periodo: en un año
 * pasado no faltan «20 sesiones más», no hay ninguna medida. Con alguna, la
 * línea automática de muestra (undefined).
 */
export const noSessionsLine = (n: number, year: PeriodYear): string | undefined =>
  n === 0 ? `No measured sessions ${year === 'all' ? 'yet' : `in ${year}`}.` : undefined;

/** Medidas, cerradas, con duración y del dispositivo elegido (o de todos). */
export const closedMeasuredSessions = <T extends ChapterSessionRow>(
  sessions: readonly T[],
  deviceId: string | null,
): T[] =>
  sessions.filter(
    (session) =>
      !session.isManual &&
      session.endedAt !== null &&
      session.durationSec !== null &&
      session.durationSec > 0 &&
      (deviceId === null || session.deviceId === deviceId),
  );

export const toInsightSessions = (sessions: readonly ChapterSessionRow[]): InsightSession[] =>
  sessions.map((session) => ({
    sessionId: session.id,
    gameId: session.gameId,
    startedAt: session.startedAt.getTime(),
    durationSec: session.durationSec ?? 0,
    deviceId: session.deviceId ?? null,
  }));

/**
 * Las mismas sesiones en la forma de los cálculos D-H. El nombre y el tipo
 * del dispositivo no los usa H5; van neutros.
 */
export const toDhSessions = (sessions: readonly ChapterSessionRow[]): DhSession[] =>
  sessions.map((session) => ({
    id: session.id,
    gameId: session.gameId,
    gameTitle: session.gameTitle,
    startedAt: session.startedAt,
    durationSec: session.durationSec,
    deviceId: session.deviceId ?? '',
    deviceName: '',
    deviceKind: 'desktop',
    measured: !session.isManual,
  }));

/** Los desbloqueos con fecha fiable (los únicos que entran en lo temporal). */
export const toInsightUnlocks = (
  achievements: readonly StatsAchievementSeries[],
): InsightUnlock[] =>
  achievements.flatMap((series) =>
    series.reliableAt.map((unlockedAt) => ({
      gameId: series.gameId,
      unlockedAt,
      dateReliable: true,
    })),
  );

/** Logros fiables por juego en el periodo, de más a menos. */
export const unlocksByGame = (
  achievements: readonly StatsAchievementSeries[],
  year: number | null,
): { gameId: string; count: number }[] =>
  achievements
    .map((series) => ({
      gameId: series.gameId,
      count:
        year === null
          ? series.reliableAt.length
          : series.reliableAt.filter((at) => yearOf(at) === year).length,
    }))
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count || a.gameId.localeCompare(b.gameId));

/** Segundos medidos por juego en el periodo, cortando las sesiones por día local. */
export const secondsByGame = (
  sessions: readonly ChapterSessionRow[],
  year: number | null,
): Map<string, number> => {
  const out = new Map<string, number>();
  for (const session of sessions) {
    const start = session.startedAt.getTime();
    const seconds =
      year === null
        ? (session.durationSec ?? 0)
        : splitByLocalDay(start, start + (session.durationSec ?? 0) * 1000)
            .filter((chunk) => yearOf(chunk.day) === year)
            .reduce((sum, chunk) => sum + chunk.ms / 1000, 0);
    if (seconds > 0) out.set(session.gameId, (out.get(session.gameId) ?? 0) + seconds);
  }
  return out;
};

/** El título y la portada de cada juego que aparece en las sesiones. */
export const gameRefsOf = (sessions: readonly ChapterSessionRow[]): Map<string, GameRef> => {
  const out = new Map<string, GameRef>();
  for (const session of sessions) {
    if (!out.has(session.gameId))
      out.set(session.gameId, {
        gameId: session.gameId,
        title: session.gameTitle,
        coverUrl: session.coverUrl,
      });
  }
  return out;
};

// ── A1 y A8: la rejilla 7 × 24 ─────────────────────────────────────────────

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** «21:00» (24 → «24:00», el final exclusivo de una franja). */
export const hourLabel = (hour: number): string => `${String(hour).padStart(2, '0')}:00`;

/** «Saturdays, 16:00–19:00». */
export const peakLabel = (peak: PeakWindow): string =>
  `${DAY_NAMES[peak.day]}s, ${hourLabel(peak.startHour)}–${hourLabel(peak.endHour)}`;

/** A8: la rejilla y la muestra del periodo (todos los años o uno). */
export const unlockGridFor = (
  unlocks: UnlockHourGrid,
  year: PeriodYear,
): { grid: HourWeekGrid | null; sample: Sample } => {
  const y = yearOrNull(year);
  if (y === null) return { grid: unlocks.all, sample: unlocks.sample };
  const grid = unlocks.byYear.get(y);
  return grid ? { grid, sample: grid.sample } : { grid: null, sample: sampleOf(0, A8_MIN_UNLOCKS) };
};

// ── A3: la tira semanal ────────────────────────────────────────────────────

export const FOCUS_STRIP_WEEKS = 52;

export type FocusStrip = {
  weeks: FocusWeek[];
  /** Hay más semanas con juego que las que enseña la tira. */
  truncated: boolean;
  /** Etiquetas de mes: dónde empieza (0-1, por horas acumuladas) cada mes nuevo. */
  months: { label: string; at: number }[];
};

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/** El jueves de una semana (lunes a domingo): el mes al que pertenece casi toda. */
const midWeek = (weekStart: number): number => {
  const d = new Date(weekStart);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 3).getTime();
};

/**
 * Las últimas `limit` semanas con juego. Cada semana es tan ancha como sus
 * horas, así que una etiqueta de mes va donde empieza su primera semana (por
 * horas acumuladas). Se salta la que caería a menos de `minGap` de la anterior.
 */
export const focusStrip = (
  weeks: readonly FocusWeek[],
  limit = FOCUS_STRIP_WEEKS,
  minGap = 0.09,
): FocusStrip => {
  const shown = weeks.slice(-limit);
  const total = shown.reduce((sum, week) => sum + week.seconds, 0);
  const months: FocusStrip['months'] = [];
  let cumulative = 0;
  let lastKey: number | null = null;
  for (const week of shown) {
    const mid = midWeek(week.weekStart);
    const key = monthKeyOf(mid);
    const at = total > 0 ? cumulative / total : 0;
    if (key !== lastKey) {
      const previous = months[months.length - 1];
      if (!previous || at - previous.at >= minGap)
        months.push({ label: MONTH_SHORT[new Date(mid).getMonth()]!, at });
      lastKey = key;
    }
    cumulative += week.seconds;
  }
  return { weeks: shown, truncated: weeks.length > shown.length, months };
};

/** Semanas en las que cada juego fue el dominante, para el desglose de A3. */
export const dominatedWeeksByGame = (weeks: readonly FocusWeek[]): Map<string, number> => {
  const out = new Map<string, number>();
  for (const week of weeks) out.set(week.dominantGameId, (out.get(week.dominantGameId) ?? 0) + 1);
  return out;
};

// ── A5: la serie de constancia ─────────────────────────────────────────────

/** Días activos de cada juego (un día cuenta una vez por juego), para el desglose de A5. */
export const activeDaysByGame = (
  result: Pick<Consistency, 'sessionIdsByDay'>,
  sessions: readonly ChapterSessionRow[],
): Map<string, number> => {
  const gameOf = new Map(sessions.map((session) => [session.id, session.gameId]));
  const out = new Map<string, number>();
  for (const ids of result.sessionIdsByDay.values()) {
    const games = new Set(ids.map((id) => gameOf.get(id)).filter((id): id is string => !!id));
    for (const gameId of games) out.set(gameId, (out.get(gameId) ?? 0) + 1);
  }
  return out;
};

/**
 * Puntos (0-1 en los dos ejes) de la media móvil de días activos por semana:
 * x por posición de la semana, y = días / 7 (arriba es 7 de 7).
 */
export const consistencyPoints = (
  weeks: Consistency['weeks'],
): { x: number; y: number; weekStart: number; rolling: number }[] => {
  if (weeks.length === 0) return [];
  const last = Math.max(1, weeks.length - 1);
  return weeks.map((week, index) => ({
    x: weeks.length === 1 ? 0.5 : index / last,
    y: 1 - Math.min(7, week.rolling) / 7,
    weekStart: week.weekStart,
    rolling: week.rolling,
  }));
};

/** Etiquetas de mes bajo la serie de A5 (x 0-1), saltando las demasiado juntas. */
export const monthTicks = (
  weekStarts: readonly number[],
  minGap = 0.1,
): { label: string; at: number }[] => {
  if (weekStarts.length === 0) return [];
  const last = Math.max(1, weekStarts.length - 1);
  const ticks: { label: string; at: number }[] = [];
  let lastKey: number | null = null;
  weekStarts.forEach((weekStart, index) => {
    const mid = midWeek(weekStart);
    const key = monthKeyOf(mid);
    if (key === lastKey) return;
    lastKey = key;
    const at = weekStarts.length === 1 ? 0 : index / last;
    const previous = ticks[ticks.length - 1];
    if (!previous || at - previous.at >= minGap)
      ticks.push({ label: MONTH_SHORT[new Date(mid).getMonth()]!, at });
  });
  return ticks;
};

// ── H5: días para el recuerdo ──────────────────────────────────────────────

/** La medianoche local de una clave 'YYYY-MM-DD'. */
export const dayKeyToMs = (dayKey: string): number => {
  const [year, month, day] = dayKey.split('-').map(Number);
  return new Date(year!, month! - 1, day!).getTime();
};

export type MemorableDay = {
  dayKey: string;
  dayMs: number;
  seconds: number;
  /** Los juegos de ese día, de más a menos segundos. */
  games: { gameId: string; title: string; coverUrl: string | null; seconds: number }[];
};

/** Los días de H5 con sus juegos (id, portada y segundos), para pintar y desglosar. */
export const memorableDays = (
  result: Pick<H5Result, 'days'>,
  sessions: readonly ChapterSessionRow[],
): MemorableDay[] => {
  const byId = new Map(sessions.map((session) => [session.id, session]));
  return result.days.map((day) => {
    const games = new Map<string, MemorableDay['games'][number]>();
    for (const id of day.sessionIds) {
      const session = byId.get(id);
      if (!session) continue;
      const entry = games.get(session.gameId) ?? {
        gameId: session.gameId,
        title: session.gameTitle,
        coverUrl: session.coverUrl,
        seconds: 0,
      };
      entry.seconds += session.durationSec ?? 0;
      games.set(session.gameId, entry);
    }
    return {
      dayKey: day.key,
      dayMs: dayKeyToMs(day.key),
      seconds: day.seconds,
      games: [...games.values()].sort(
        (a, b) => b.seconds - a.seconds || a.title.localeCompare(b.title),
      ),
    };
  });
};

/** «Hades», «Hades and Celeste», «Hades, Celeste and 2 more». */
export const gamesPhrase = (titles: readonly string[]): string => {
  if (titles.length <= 1) return titles[0] ?? '';
  if (titles.length === 2) return `${titles[0]} and ${titles[1]}`;
  const rest = titles.length - 2;
  return `${titles[0]}, ${titles[1]} and ${rest} more`;
};
