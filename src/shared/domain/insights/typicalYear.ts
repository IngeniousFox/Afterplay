// A2 «Tu año tipo»: la media de cada mes del calendario sobre los demás años,
// con el año elegido encima. Separa «este año juego menos» de «en primavera
// siempre juego menos».
//
// Dos bases que NUNCA se suman (regla 4):
// - `measured`: horas de sesiones medidas, repartidas por día local (una sesión
//   que cruza la medianoche del 31 se parte entre los dos meses). Se usa si
//   hay al menos `A2_MIN_YEARS` años, aparte del elegido, con sesiones.
// - `activity`: la actividad reconstruida de A9 (estados, logros, compras). Es
//   la que sale con años de historial sin sesiones. La unidad cambia y la
//   frase lo dice.
// Las horas manuales no entran: no tienen mes fiable (regla 1).
//
// La media de un mes solo cuenta los años en los que ese mes estaba dentro del
// tramo con datos (del primer al último mes con datos), para que un año a
// medias no hunda la media con ceros que no son ceros.

import type { ActivityMonths } from './activityMonths';
import {
  measuredSessions,
  monthKeyOf,
  MONTHS,
  notEnoughLine,
  sample,
  splitByLocalDay,
  type Sample,
} from './common';
import type { InsightSession } from './types';

export const A2_MIN_YEARS = 2;

export interface TypicalYear {
  basis: 'measured' | 'activity';
  unit: 'hours' | 'activity';
  sample: Sample;
  year: number;
  /** Media de cada mes (0-11) sobre los otros años; `null` si ningún año lo cubre. */
  average: (number | null)[];
  /** Valor de cada mes del año elegido; `null` fuera del tramo con datos. */
  selected: (number | null)[];
  /** Años que forman la media. */
  averageYears: number[];
  /** Mes con la media más alta y cuánto supera la media de los 12. */
  peak: { month: number; value: number; aboveMean: number } | null;
  /** Ids de cada mes del calendario: sesiones (`measured`) o juegos (`activity`). */
  ids: string[][];
}

interface MonthSeries {
  values: Map<number, number>;
  ids: Map<number, Set<string>>;
}

const measuredSeries = (sessions: readonly InsightSession[]): MonthSeries => {
  const values = new Map<number, number>();
  const ids = new Map<number, Set<string>>();
  for (const s of measuredSessions(sessions)) {
    for (const chunk of splitByLocalDay(s.startedAt, s.startedAt + s.durationSec * 1000)) {
      const key = monthKeyOf(chunk.day);
      values.set(key, (values.get(key) ?? 0) + chunk.ms / 3_600_000);
      if (!ids.has(key)) ids.set(key, new Set());
      ids.get(key)!.add(s.sessionId);
    }
  }
  return { values, ids };
};

const activitySeries = (activity: ActivityMonths | null): MonthSeries => {
  const values = new Map<number, number>();
  const ids = new Map<number, Set<string>>();
  for (const [key, m] of activity?.months ?? []) {
    if (m.score <= 0) continue;
    values.set(key, m.score);
    ids.set(key, new Set(m.gameIds));
  }
  return { values, ids };
};

const otherYears = (series: MonthSeries, year: number): number[] => {
  const years = new Set<number>();
  for (const key of series.values.keys()) years.add(Math.floor(key / 12));
  years.delete(year);
  return [...years].sort((a, b) => a - b);
};

const build = (series: MonthSeries, basis: 'measured' | 'activity', year: number): TypicalYear => {
  const keys = [...series.values.keys()].sort((a, b) => a - b);
  const first = keys[0] ?? 0;
  const last = keys[keys.length - 1] ?? -1;
  const years = otherYears(series, year);
  const average: (number | null)[] = [];
  const selected: (number | null)[] = [];
  const ids: string[][] = [];
  for (let m = 0; m < 12; m++) {
    const covered = years.filter((y) => y * 12 + m >= first && y * 12 + m <= last);
    const sum = covered.reduce((acc, y) => acc + (series.values.get(y * 12 + m) ?? 0), 0);
    average.push(covered.length > 0 ? sum / covered.length : null);
    const own = year * 12 + m;
    selected.push(own >= first && own <= last ? (series.values.get(own) ?? 0) : null);
    const monthIds = new Set<string>();
    for (const [key, set] of series.ids) if (key % 12 === m) for (const id of set) monthIds.add(id);
    ids.push([...monthIds]);
  }
  const known = average.filter((v): v is number => v !== null);
  const mean = known.length > 0 ? known.reduce((a, b) => a + b, 0) / known.length : 0;
  let peak: TypicalYear['peak'] = null;
  for (const [m, v] of average.entries()) {
    if (v === null) continue;
    if (!peak || v > peak.value)
      peak = { month: m, value: v, aboveMean: mean > 0 ? v / mean - 1 : 0 };
  }
  return {
    basis,
    unit: basis === 'measured' ? 'hours' : 'activity',
    sample: sample(years.length, A2_MIN_YEARS),
    year,
    average,
    selected,
    averageYears: years,
    peak,
    ids,
  };
};

/**
 * A2. `activity` es el resultado de `activityMonths` (A9); con `null` solo se
 * prueba la base medida.
 */
export const typicalYear = (
  sessions: readonly InsightSession[],
  activity: ActivityMonths | null,
  year: number,
): TypicalYear => {
  const measured = measuredSeries(sessions);
  if (otherYears(measured, year).length >= A2_MIN_YEARS) return build(measured, 'measured', year);
  return build(activitySeries(activity), 'activity', year);
};

export const describeTypicalYear = (t: TypicalYear): string => {
  if (!t.sample.enough || !t.peak) return notEnoughLine(t.sample, 'years of history');
  const above = Math.round(t.peak.aboveMean * 100);
  const what = t.unit === 'hours' ? 'measured hours' : 'activity';
  return `${MONTHS[t.peak.month]} is your month: +${above}% ${what} over your monthly average.`;
};
