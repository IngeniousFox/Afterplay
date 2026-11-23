// A3 «¿Monógamo o picoteador?»: por semana (lunes a domingo, hora local),
// cuántos juegos distintos jugaste y qué cuota se llevó el dominante.
//
// Solo sesiones MEDIDAS (regla 1), repartidas por día local: una sesión que
// cruza la medianoche del domingo cuenta en las dos semanas. Una semana
// cuenta si tiene tiempo medido; las semanas sin jugar no son ni monógamas ni
// picoteadoras y no entran en el porcentaje.

import {
  measuredSessions,
  median,
  notEnoughLine,
  pct,
  sample,
  splitByLocalDay,
  startOfLocalWeek,
  yearOf,
  type Sample,
} from './common';
import type { InsightSession, Ms } from './types';

export const A3_MIN_WEEKS = 8;

export interface FocusWeek {
  weekStart: Ms;
  seconds: number;
  games: number;
  dominantGameId: string;
  /** Cuota del juego dominante (0-1). */
  dominantShare: number;
  sessionIds: string[];
}

export interface Focus {
  sample: Sample;
  weeks: FocusWeek[];
  /** Semanas de un solo juego / semanas con juego. */
  singleGameShare: number;
  /** Mediana de la cuota del dominante. */
  medianConcentration: number | null;
  medianGames: number | null;
  /** Mediana de la concentración por año (año del lunes de la semana). */
  byYear: { year: number; medianConcentration: number; weeks: number }[];
  year: number | null;
}

export const focus = (sessions: readonly InsightSession[], year: number | null = null): Focus => {
  const weeks = new Map<Ms, { perGame: Map<string, number>; ids: Set<string> }>();
  for (const s of measuredSessions(sessions)) {
    for (const chunk of splitByLocalDay(s.startedAt, s.startedAt + s.durationSec * 1000)) {
      const week = startOfLocalWeek(chunk.day);
      let w = weeks.get(week);
      if (!w) {
        w = { perGame: new Map(), ids: new Set() };
        weeks.set(week, w);
      }
      w.perGame.set(s.gameId, (w.perGame.get(s.gameId) ?? 0) + chunk.ms / 1000);
      w.ids.add(s.sessionId);
    }
  }
  const all: FocusWeek[] = [...weeks.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([weekStart, w]) => {
      let seconds = 0;
      let dominantGameId = '';
      let dominant = -1;
      for (const [gameId, sec] of w.perGame) {
        seconds += sec;
        if (sec > dominant) {
          dominant = sec;
          dominantGameId = gameId;
        }
      }
      return {
        weekStart,
        seconds,
        games: w.perGame.size,
        dominantGameId,
        dominantShare: seconds > 0 ? dominant / seconds : 0,
        sessionIds: [...w.ids],
      };
    });
  const byYearMap = new Map<number, number[]>();
  for (const w of all) {
    const y = yearOf(w.weekStart);
    if (!byYearMap.has(y)) byYearMap.set(y, []);
    byYearMap.get(y)!.push(w.dominantShare);
  }
  const picked = year === null ? all : all.filter((w) => yearOf(w.weekStart) === year);
  return {
    sample: sample(picked.length, A3_MIN_WEEKS),
    weeks: picked,
    singleGameShare:
      picked.length > 0 ? picked.filter((w) => w.games === 1).length / picked.length : 0,
    medianConcentration: median(picked.map((w) => w.dominantShare)),
    medianGames: median(picked.map((w) => w.games)),
    byYear: [...byYearMap.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([y, shares]) => ({
        year: y,
        medianConcentration: median(shares)!,
        weeks: shares.length,
      })),
    year,
  };
};

export const describeFocus = (f: Focus): string => {
  if (!f.sample.enough) return notEnoughLine(f.sample, 'weeks with measured play');
  const label =
    f.singleGameShare >= 0.5 ? 'You play one game at a time' : 'You juggle several games';
  return `${label}: ${pct(f.singleGameShare)} of your weeks are single-game weeks.`;
};
