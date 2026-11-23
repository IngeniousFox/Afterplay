// A7 «Tu curva de enganche»: cómo se reparten las horas de un juego por
// semanas desde su primera sesión.
//
// Solo sesiones MEDIDAS (regla 1). Entran los juegos con al menos
// `A7_MIN_SESSIONS_PER_GAME` sesiones y cuya primera sesión fue hace al menos
// `A7_WEEKS` semanas: un juego empezado hace diez días aún no ha podido
// tener semana 5, y meterlo hundiría la cola de la curva (censura).
//
// La semana k cubre [primera sesión + 7k días, + 7(k+1) días). Cada juego
// aporta sus cuotas (suman 1) y la curva es la media de juegos, no de horas:
// un juego de 200 h no tapa a los demás. Lo que pasa después de la semana
// `A7_WEEKS` va a `later`.

import { DAY_MS, measuredSessions, notEnoughLine, pct, sample, type Sample } from './common';
import type { InsightSession, Ms } from './types';

export const A7_MIN_GAMES = 5;
export const A7_MIN_SESSIONS_PER_GAME = 5;
export const A7_WEEKS = 8;
const WEEK_MS = 7 * DAY_MS;

export interface HookCurve {
  sample: Sample;
  /** Cuota media de las horas de un juego en cada semana (0..A7_WEEKS-1). */
  weeks: number[];
  /** Cuota media después de la última semana. */
  later: number;
  /** Cuota media en las dos primeras semanas. */
  firstTwoWeeksShare: number;
  /** `retained[k]`: parte de los juegos con algo de juego en la semana k o después (k = 1..A7_WEEKS). */
  retained: { week: number; share: number }[];
  gameIds: string[];
}

export const hookCurve = (sessions: readonly InsightSession[], now: Ms): HookCurve => {
  const byGame = new Map<string, InsightSession[]>();
  for (const s of measuredSessions(sessions)) {
    if (!byGame.has(s.gameId)) byGame.set(s.gameId, []);
    byGame.get(s.gameId)!.push(s);
  }
  const perGame: { gameId: string; shares: number[]; lastWeek: number }[] = [];
  for (const [gameId, list] of byGame) {
    if (list.length < A7_MIN_SESSIONS_PER_GAME) continue;
    const first = Math.min(...list.map((s) => s.startedAt));
    if (now - first < A7_WEEKS * WEEK_MS) continue;
    const buckets = Array.from({ length: A7_WEEKS + 1 }, () => 0);
    let total = 0;
    let lastWeek = 0;
    for (const s of list) {
      // Reparto por semanas exactas: una sesión que cruza el borde aporta a las dos.
      let cursor = s.startedAt;
      const end = s.startedAt + s.durationSec * 1000;
      while (cursor < end) {
        const k = Math.floor((cursor - first) / WEEK_MS);
        const stop = Math.min(end, first + (k + 1) * WEEK_MS);
        buckets[Math.min(k, A7_WEEKS)]! += stop - cursor;
        total += stop - cursor;
        lastWeek = Math.max(lastWeek, k);
        cursor = stop;
      }
    }
    perGame.push({ gameId, shares: buckets.map((b) => b / total), lastWeek });
  }
  const mean = (i: number): number =>
    perGame.length > 0 ? perGame.reduce((sum, g) => sum + g.shares[i]!, 0) / perGame.length : 0;
  const weeks = Array.from({ length: A7_WEEKS }, (_, i) => mean(i));
  return {
    sample: sample(perGame.length, A7_MIN_GAMES),
    weeks,
    later: mean(A7_WEEKS),
    firstTwoWeeksShare: (weeks[0] ?? 0) + (weeks[1] ?? 0),
    retained: Array.from({ length: A7_WEEKS }, (_, i) => ({
      week: i + 1,
      share:
        perGame.length > 0 ? perGame.filter((g) => g.lastWeek >= i + 1).length / perGame.length : 0,
    })),
    gameIds: perGame.map((g) => g.gameId),
  };
};

export const describeHookCurve = (h: HookCurve): string => {
  if (!h.sample.enough) return notEnoughLine(h.sample, 'games with five measured sessions');
  return `${pct(h.firstTwoWeeksShare)} of a game's hours land in its first two weeks.`;
};
