import {
  byDesc,
  playDayKeyOf,
  playYearOfKey,
  fmtDayKey,
  fmtDuration,
  notEnoughSentence,
  sampleOf,
  sentence,
  timedSessions,
  weekKeyOf,
  type DhSample,
  type DhSentence,
} from './core';
import type { DhOptions, DhSession } from './types';

// H2 (línea de récords) y H5 (días y semanas más grandes). Solo sesiones
// medidas y cerradas: las horas manuales no tienen día ni hora.

// ── H2 · Línea de récords ──────────────────────────────────────────────────

export const H2_MIN_SESSIONS = 10;

export interface H2Step {
  // Cuándo se batió (inicio de la sesión, o el día para el récord diario).
  at: Date;
  dayKey: string;
  seconds: number;
  previousSeconds: number;
  gameTitles: string[];
  sessionIds: string[];
}

export interface H2Result extends DhSample {
  basis: 'measured';
  // Cada vez que la sesión más larga se superó (la primera sesión abre la línea).
  longestSession: H2Step[];
  // Cada vez que el día con más horas se superó.
  biggestDay: H2Step[];
  sentence: DhSentence;
}

interface DayTotal {
  dayKey: string;
  firstStart: Date;
  seconds: number;
  sessionIds: string[];
  titles: Map<string, number>;
}

const titlesBySeconds = (titles: Map<string, number>): string[] =>
  [...titles.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([title]) => title);

const dayTotals = (
  sessions: readonly DhSession[],
  timeZone?: string | null,
): Map<string, DayTotal> => {
  const days = new Map<string, DayTotal>();
  for (const session of sessions) {
    const dayKey = playDayKeyOf(session.startedAt, timeZone);
    const day = days.get(dayKey) ?? {
      dayKey,
      firstStart: session.startedAt,
      seconds: 0,
      sessionIds: [],
      titles: new Map<string, number>(),
    };
    const seconds = session.durationSec ?? 0;
    day.seconds += seconds;
    day.sessionIds.push(session.id);
    day.titles.set(session.gameTitle, (day.titles.get(session.gameTitle) ?? 0) + seconds);
    if (session.startedAt.getTime() < day.firstStart.getTime()) day.firstStart = session.startedAt;
    days.set(dayKey, day);
  }
  return days;
};

const chronological = (sessions: readonly DhSession[]): DhSession[] =>
  [...sessions].sort(
    (a, b) => a.startedAt.getTime() - b.startedAt.getTime() || a.id.localeCompare(b.id),
  );

export const recordLine = (sessions: readonly DhSession[], options: DhOptions = {}): H2Result => {
  const timed = chronological(timedSessions(sessions));
  const longestSession: H2Step[] = [];
  let best = 0;
  for (const session of timed) {
    const seconds = session.durationSec ?? 0;
    if (seconds <= best) continue;
    longestSession.push({
      at: session.startedAt,
      dayKey: playDayKeyOf(session.startedAt, options.timeZone),
      seconds,
      previousSeconds: best,
      gameTitles: [session.gameTitle],
      sessionIds: [session.id],
    });
    best = seconds;
  }

  const biggestDay: H2Step[] = [];
  let bestDay = 0;
  const days = [...dayTotals(timed, options.timeZone).values()].sort((a, b) =>
    a.dayKey.localeCompare(b.dayKey),
  );
  for (const day of days) {
    if (day.seconds <= bestDay) continue;
    biggestDay.push({
      at: day.firstStart,
      dayKey: day.dayKey,
      seconds: day.seconds,
      previousSeconds: bestDay,
      gameTitles: titlesBySeconds(day.titles),
      sessionIds: day.sessionIds,
    });
    bestDay = day.seconds;
  }

  const sample = sampleOf(timed.length, H2_MIN_SESSIONS);
  const record = longestSession[longestSession.length - 1];
  // La primera sesión «abre» la línea; las veces que se batió son las demás.
  const raised = Math.max(0, longestSession.length - 1);
  return {
    ...sample,
    basis: 'measured',
    longestSession,
    biggestDay,
    sentence:
      sample.enough && record
        ? sentence(
            raised === 1
              ? 'Your longest session: {duration} of {game} on {date}. You have raised that bar once.'
              : 'Your longest session: {duration} of {game} on {date}. You have raised that bar {times} times.',
            {
              duration: fmtDuration(record.seconds),
              game: record.gameTitles[0],
              date: fmtDayKey(record.dayKey),
              times: String(raised),
            },
          )
        : notEnoughSentence(sample, 'measured session', 'measured sessions'),
  };
};

// ── H5 · Días y semanas más grandes ────────────────────────────────────────

export const H5_MIN_DAYS = 3;
export const H5_TOP = 3;

export interface H5Period {
  // Día 'YYYY-MM-DD' o lunes de la semana.
  key: string;
  seconds: number;
  gameTitles: string[];
  sessionIds: string[];
}

export interface H5Result extends DhSample {
  basis: 'measured';
  days: H5Period[];
  weeks: H5Period[];
  sentence: DhSentence;
}

export interface H5Options extends DhOptions {
  year?: number;
  limit?: number;
}

export const biggestDays = (sessions: readonly DhSession[], options: H5Options = {}): H5Result => {
  const timed = timedSessions(sessions).filter(
    (session) =>
      options.year === undefined ||
      playYearOfKey(session.startedAt, options.timeZone) === options.year,
  );
  const limit = options.limit ?? H5_TOP;
  const days = [...dayTotals(timed, options.timeZone).values()];

  const weekMap = new Map<string, DayTotal>();
  for (const day of days) {
    const key = weekKeyOf(day.dayKey);
    const week = weekMap.get(key) ?? {
      dayKey: key,
      firstStart: day.firstStart,
      seconds: 0,
      sessionIds: [],
      titles: new Map<string, number>(),
    };
    week.seconds += day.seconds;
    week.sessionIds.push(...day.sessionIds);
    for (const [title, seconds] of day.titles)
      week.titles.set(title, (week.titles.get(title) ?? 0) + seconds);
    weekMap.set(key, week);
  }

  const toPeriod = (item: DayTotal): H5Period => ({
    key: item.dayKey,
    seconds: item.seconds,
    gameTitles: titlesBySeconds(item.titles),
    sessionIds: item.sessionIds,
  });
  const order = byDesc<DayTotal>(
    (item) => item.seconds,
    (item) => item.dayKey,
  );
  const topDays = [...days].sort(order).slice(0, limit).map(toPeriod);
  const topWeeks = [...weekMap.values()].sort(order).slice(0, limit).map(toPeriod);
  const sample = sampleOf(days.length, H5_MIN_DAYS);
  const day = topDays[0];
  const week = topWeeks[0];

  return {
    ...sample,
    basis: 'measured',
    days: topDays,
    weeks: topWeeks,
    sentence:
      sample.enough && day && week
        ? sentence(
            'Your biggest day: {date}, {dayHours} of {games}. Your biggest week: {weekHours}, from {weekDate}.',
            {
              date: fmtDayKey(day.key),
              dayHours: fmtDuration(day.seconds),
              games: day.gameTitles.slice(0, 2).join(' and '),
              weekHours: fmtDuration(week.seconds),
              weekDate: fmtDayKey(week.key),
            },
          )
        : notEnoughSentence(sample, 'day with measured play', 'days with measured play'),
  };
};
