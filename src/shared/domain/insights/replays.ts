// C6 «Rejugadas»: qué juegos son tu casa.
//
// Juegos con dos partidas o más. Cada partida trae su inicio (primer
// `started` con cualquier precisión menos `unknown`, para situarla en el eje
// de años) y sus horas totales. Los años ENTRE partidas son una duración: solo
// se calculan si los dos inicios tienen precisión de mes, día o fecha y hora
// (regla 2); si no, `null`.
//
// Orden: más partidas primero; a igualdad, más horas.

import {
  DURATION_PRECISIONS,
  notEnoughLine,
  sample,
  sortedEvents,
  yearOf,
  type Sample,
} from './common';
import type { InsightPlaythrough, InsightStateEvent } from './types';

export const C6_MIN_GAMES = 2;
const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000;

export interface ReplayRun {
  playthroughId: string;
  start: InsightStateEvent | null;
  year: number | null;
  hours: number;
}

export interface ReplayGame {
  gameId: string;
  title: string;
  runs: ReplayRun[];
  hours: number;
  /** Media de años entre inicios consecutivos con fecha precisa; `null` si no hay. */
  yearsBetween: number | null;
}

export interface Replays {
  sample: Sample;
  games: ReplayGame[];
  home: ReplayGame | null;
}

export const replays = (playthroughs: readonly InsightPlaythrough[]): Replays => {
  const byGame = new Map<string, InsightPlaythrough[]>();
  for (const pt of playthroughs) {
    if (!byGame.has(pt.gameId)) byGame.set(pt.gameId, []);
    byGame.get(pt.gameId)!.push(pt);
  }
  const games: ReplayGame[] = [];
  for (const [gameId, list] of byGame) {
    if (list.length < 2) continue;
    const runs: ReplayRun[] = list
      .map((pt) => {
        const start =
          sortedEvents(pt).find((e) => e.type === 'started' && e.precision !== 'unknown') ?? null;
        return {
          playthroughId: pt.playthroughId,
          start,
          year: start ? yearOf(start.at) : null,
          hours: pt.hours,
        };
      })
      .sort((a, b) => (a.start?.at ?? Infinity) - (b.start?.at ?? Infinity));
    const gaps: number[] = [];
    for (let i = 1; i < runs.length; i++) {
      const a = runs[i - 1]!.start;
      const b = runs[i]!.start;
      if (a && b && DURATION_PRECISIONS.has(a.precision) && DURATION_PRECISIONS.has(b.precision))
        gaps.push((b.at - a.at) / YEAR_MS);
    }
    games.push({
      gameId,
      title: list[0]!.title,
      runs,
      hours: runs.reduce((s, r) => s + r.hours, 0),
      yearsBetween: gaps.length > 0 ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null,
    });
  }
  games.sort(
    (a, b) => b.runs.length - a.runs.length || b.hours - a.hours || a.title.localeCompare(b.title),
  );
  return { sample: sample(games.length, C6_MIN_GAMES), games, home: games[0] ?? null };
};

export const describeReplays = (r: Replays): string => {
  if (!r.sample.enough || !r.home) return notEnoughLine(r.sample, 'games played more than once');
  const every =
    r.home.yearsBetween !== null && r.home.yearsBetween >= 1
      ? `, one every ${Math.round(r.home.yearsBetween)} years`
      : '';
  return `${r.home.title} is your home: ${r.home.runs.length} playthroughs${every}.`;
};
