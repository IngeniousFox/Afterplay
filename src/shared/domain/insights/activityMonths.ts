// A9 «Trece años de un vistazo»: una celda por mes con la ACTIVIDAD
// reconstruida de tres fuentes que existen desde 2012: cambios de estado,
// logros y compras.
//
// Es actividad, no horas, y por eso nunca se mezcla con lo medido (regla 4):
// ni las sesiones ni las horas manuales entran aquí.
//
// Puntuación de un mes = eventos de estado + compras + «días con logro»
// (juego, día) distintos. Contar días con logro en vez de logros evita que una
// tarde de 40 logros pese más que empezar y terminar un juego.
//
// Precisión: los eventos de estado `year` y `unknown` no dicen qué mes fue y
// se descartan (se cuentan en `skippedImprecise`). Los de mes, día o fecha y
// hora sí entran. Los logros sin fecha fiable tampoco entran.

import {
  DURATION_PRECISIONS,
  monthKeyOf,
  MONTHS,
  notEnoughLine,
  sample,
  startOfLocalDay,
  type Sample,
} from './common';
import type { InsightPlaythrough, InsightUnlock } from './types';

export const A9_MIN_ACTIVE_MONTHS = 12;

export interface ActivityMonth {
  /** `año * 12 + mes`. */
  monthKey: number;
  year: number;
  /** 0-11 */
  month: number;
  score: number;
  stateEvents: number;
  purchases: number;
  unlockDays: number;
  unlocks: number;
  gameIds: string[];
}

export interface ActivityMonths {
  sample: Sample;
  /** Años de la rejilla, del primero al último con actividad, sin huecos. */
  years: number[];
  /** `grid[i][m]`: el mes `m` del año `years[i]`. Los meses vacíos tienen score 0. */
  grid: ActivityMonth[][];
  /** Meses con actividad, por clave. */
  months: Map<number, ActivityMonth>;
  busiestYear: { year: number; score: number } | null;
  busiestMonth: ActivityMonth | null;
  maxScore: number;
  skippedImprecise: number;
}

const emptyMonth = (monthKey: number): ActivityMonth => ({
  monthKey,
  year: Math.floor(monthKey / 12),
  month: monthKey % 12,
  score: 0,
  stateEvents: 0,
  purchases: 0,
  unlockDays: 0,
  unlocks: 0,
  gameIds: [],
});

export const activityMonths = (
  playthroughs: readonly InsightPlaythrough[],
  unlocks: readonly InsightUnlock[],
  /** With it, nothing dated after this month counts: a date typed in the future
   *  (a «Beaten» in 2030) adds no years to the grid (P3-H12). */
  untilMonthKey: number | null = null,
): ActivityMonths => {
  const months = new Map<number, ActivityMonth & { games: Set<string> }>();
  const discarded: ActivityMonth & { games: Set<string> } = { ...emptyMonth(0), games: new Set() };
  const cell = (key: number): ActivityMonth & { games: Set<string> } => {
    if (untilMonthKey !== null && key > untilMonthKey) return discarded;
    let c = months.get(key);
    if (!c) {
      c = { ...emptyMonth(key), games: new Set() };
      months.set(key, c);
    }
    return c;
  };
  let skippedImprecise = 0;
  for (const pt of playthroughs) {
    for (const e of pt.events) {
      if (!DURATION_PRECISIONS.has(e.precision)) {
        skippedImprecise++;
        continue;
      }
      const c = cell(monthKeyOf(e.at));
      c.stateEvents++;
      c.games.add(pt.gameId);
    }
    for (const s of pt.spend) {
      const c = cell(monthKeyOf(s.at));
      c.purchases++;
      c.games.add(pt.gameId);
    }
  }
  const unlockDays = new Set<string>();
  for (const u of unlocks) {
    if (!u.dateReliable) continue;
    const c = cell(monthKeyOf(u.unlockedAt));
    c.unlocks++;
    c.games.add(u.gameId);
    const key = `${u.gameId}|${startOfLocalDay(u.unlockedAt)}`;
    if (unlockDays.has(key)) continue;
    unlockDays.add(key);
    c.unlockDays++;
  }

  const out = new Map<number, ActivityMonth>();
  for (const [key, c] of months) {
    const { games, ...rest } = c;
    out.set(key, {
      ...rest,
      score: c.stateEvents + c.purchases + c.unlockDays,
      gameIds: [...games],
    });
  }
  const keys = [...out.keys()].sort((a, b) => a - b);
  const years: number[] = [];
  if (keys.length > 0) {
    for (let y = Math.floor(keys[0]! / 12); y <= Math.floor(keys[keys.length - 1]! / 12); y++)
      years.push(y);
  }
  const grid = years.map((y) =>
    Array.from({ length: 12 }, (_, m) => out.get(y * 12 + m) ?? emptyMonth(y * 12 + m)),
  );

  let busiestYear: { year: number; score: number } | null = null;
  for (const [i, row] of grid.entries()) {
    const score = row.reduce((sum, m) => sum + m.score, 0);
    if (!busiestYear || score > busiestYear.score) busiestYear = { year: years[i]!, score };
  }
  let busiestMonth: ActivityMonth | null = null;
  for (const key of keys) {
    const m = out.get(key)!;
    if (!busiestMonth || m.score > busiestMonth.score) busiestMonth = m;
  }
  const active = [...out.values()].filter((m) => m.score > 0).length;
  return {
    sample: sample(active, A9_MIN_ACTIVE_MONTHS),
    years,
    grid,
    months: out,
    busiestYear,
    busiestMonth,
    maxScore: busiestMonth?.score ?? 0,
    skippedImprecise,
  };
};

export const describeActivityMonths = (a: ActivityMonths): string => {
  if (!a.sample.enough || !a.busiestYear || !a.busiestMonth)
    return notEnoughLine(a.sample, 'months with activity');
  const m = a.busiestMonth;
  return `${a.busiestYear.year} was your busiest year; your busiest month was ${MONTHS[m.month]} ${m.year}. Activity counts started and finished games, achievements and purchases, not hours.`;
};
