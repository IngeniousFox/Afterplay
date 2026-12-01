// A1 «Mapa hora × día de la semana» y A8 «Tu reloj, según tus logros».
//
// Las dos son una rejilla 7×24 (lunes a domingo × 0-23 h, hora LOCAL), pero
// de fuentes que nunca se mezclan (regla 4):
// - A1 es MEDIDA: segundos de sesiones repartidos por minuto real. Una sesión
//   de 23:30 a 02:00 pinta tres celdas y las de 0 h y 1 h caen en el día
//   siguiente. Las horas manuales no entran (regla 1).
// - A8 es RECONSTRUIDA: hora de cada logro con fecha fiable. Para que una
//   ráfaga de 40 logros en una tarde no valga 40 tardes, cada celda cuenta
//   «horas con logro» distintas: (juego, día, hora) una sola vez.
//
// La frase principal es la franja de 3 horas seguidas con más peso dentro de
// un mismo día de la semana (no cruza al día siguiente).

import { playWeekdayMonOf, playYearOf } from '../../playDay';
import {
  measuredSessions,
  notEnoughLine,
  pct,
  sample,
  share,
  splitByLocalHour,
  startOfLocalDay,
  weekdayMon,
  WEEKDAYS,
  yearOf,
  type Sample,
} from './common';
import type { InsightSession, InsightUnlock } from './types';

export const A1_MIN_SESSIONS = 20;
export const A8_MIN_UNLOCKS = 50;
/** Ancho de la franja destacada, en horas. */
export const PEAK_WINDOW_HOURS = 3;

export interface HourWeekGrid {
  /** `values[día][hora]`, día 0 = lunes. */
  values: number[][];
  total: number;
  /** Ids que forman cada celda (sesiones en A1, juegos en A8). */
  ids: string[][][];
  peak: PeakWindow | null;
}

export interface PeakWindow {
  /** 0 = lunes. */
  day: number;
  startHour: number;
  /** Exclusiva: 21 → 24 es «21–24 h». */
  endHour: number;
  value: number;
  share: number;
}

const emptyGrid = (): { values: number[][]; ids: Set<string>[][] } => ({
  values: Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0)),
  ids: Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => new Set<string>())),
});

const finishGrid = (values: number[][], idSets: Set<string>[][]): HourWeekGrid => {
  const total = values.reduce((sum, row) => sum + row.reduce((a, b) => a + b, 0), 0);
  return {
    values,
    total,
    ids: idSets.map((row) => row.map((s) => [...s])),
    peak: peakWindow(values, total),
  };
};

/** Franja de `PEAK_WINDOW_HOURS` horas con más peso. Empates: la primera (lunes, hora más temprana). */
export const peakWindow = (values: number[][], total: number): PeakWindow | null => {
  if (total <= 0) return null;
  let best: PeakWindow | null = null;
  for (let day = 0; day < 7; day++) {
    for (let start = 0; start + PEAK_WINDOW_HOURS <= 24; start++) {
      let value = 0;
      for (let h = start; h < start + PEAK_WINDOW_HOURS; h++) value += values[day]![h]!;
      if (!best || value > best.value)
        best = {
          day,
          startHour: start,
          endHour: start + PEAK_WINDOW_HOURS,
          value,
          share: share(value, total),
        };
    }
  }
  return best;
};

// ── A1 ──────────────────────────────────────────────────────────────────────

export interface SessionHourGrid extends HourWeekGrid {
  sample: Sample;
  /** Segundos totales en la rejilla. */
  totalSeconds: number;
  year: number | null;
}

/**
 * A1. Segundos de sesiones medidas por día de la semana y hora. Con `year`,
 * solo los trozos de sesión que caen en ese año (una sesión de Nochevieja se
 * reparte entre los dos).
 */
export const sessionHourGrid = (
  sessions: readonly InsightSession[],
  year: number | null = null,
): SessionHourGrid => {
  const { values, ids } = emptyGrid();
  const counted = new Set<string>();
  for (const s of measuredSessions(sessions)) {
    for (const chunk of splitByLocalHour(s.startedAt, s.startedAt + s.durationSec * 1000)) {
      // El año y el día de la semana van por el día de juego (de 06:00 a
      // 06:00): las 02:00 del sábado son la noche del viernes. La hora, la del reloj.
      if (year !== null && playYearOf(chunk.at) !== year) continue;
      const day = playWeekdayMonOf(chunk.at);
      const hour = new Date(chunk.at).getHours();
      values[day]![hour]! += chunk.ms / 1000;
      ids[day]![hour]!.add(s.sessionId);
      counted.add(s.sessionId);
    }
  }
  const grid = finishGrid(values, ids);
  return { ...grid, totalSeconds: grid.total, year, sample: sample(counted.size, A1_MIN_SESSIONS) };
};

const hourLabel = (h: number): string => `${h}`;

const windowLabel = (p: PeakWindow): string =>
  `${WEEKDAYS[p.day]}, ${hourLabel(p.startHour)}–${hourLabel(p.endHour)} h`;

export const describeSessionHourGrid = (g: SessionHourGrid): string => {
  if (!g.sample.enough || !g.peak) return notEnoughLine(g.sample, 'measured sessions');
  return `Your slot: ${windowLabel(g.peak)} (${pct(g.peak.share)} of your measured time).`;
};

// ── A8 ──────────────────────────────────────────────────────────────────────

export interface UnlockHourGrid {
  sample: Sample;
  /** Rejilla de todos los años. Los valores son «horas con logro» distintas. */
  all: HourWeekGrid;
  /** Una rejilla por año con logros. */
  byYear: Map<number, HourWeekGrid & { sample: Sample }>;
  years: number[];
  /** Logros fiables usados. */
  unlocks: number;
  firstYear: number | null;
}

/** A8. Rejilla de «horas con logro» a partir de los desbloqueos con fecha fiable. */
export const unlockHourGrid = (unlocks: readonly InsightUnlock[]): UnlockHourGrid => {
  const reliable = unlocks.filter((u) => u.dateReliable);
  const all = emptyGrid();
  const perYear = new Map<number, { grid: ReturnType<typeof emptyGrid>; n: number }>();
  const seen = new Set<string>();
  for (const u of reliable) {
    const year = yearOf(u.unlockedAt);
    let bucket = perYear.get(year);
    if (!bucket) {
      bucket = { grid: emptyGrid(), n: 0 };
      perYear.set(year, bucket);
    }
    bucket.n++;
    const day = weekdayMon(u.unlockedAt);
    const hour = new Date(u.unlockedAt).getHours();
    const slot = `${u.gameId}|${startOfLocalDay(u.unlockedAt)}|${hour}`;
    if (seen.has(slot)) continue;
    seen.add(slot);
    for (const g of [all, bucket.grid]) {
      g.values[day]![hour]! += 1;
      g.ids[day]![hour]!.add(u.gameId);
    }
  }
  const byYear = new Map<number, HourWeekGrid & { sample: Sample }>();
  const years = [...perYear.keys()].sort((a, b) => a - b);
  for (const y of years) {
    const b = perYear.get(y)!;
    byYear.set(y, {
      ...finishGrid(b.grid.values, b.grid.ids),
      sample: sample(b.n, A8_MIN_UNLOCKS),
    });
  }
  return {
    sample: sample(reliable.length, A8_MIN_UNLOCKS),
    all: finishGrid(all.values, all.ids),
    byYear,
    years,
    unlocks: reliable.length,
    firstYear: years[0] ?? null,
  };
};

export const describeUnlockHourGrid = (g: UnlockHourGrid, year: number | null = null): string => {
  const grid = year === null ? g.all : g.byYear.get(year);
  const s = year === null ? g.sample : (g.byYear.get(year)?.sample ?? sample(0, A8_MIN_UNLOCKS));
  if (!s.enough || !grid?.peak) return notEnoughLine(s, 'dated achievements');
  const since = year === null && g.firstYear !== null ? ` since ${g.firstYear}` : ` in ${year}`;
  return `From ${s.n} dated achievements${since}: you unlock most on ${windowLabel(grid.peak)}. It shows when achievements land, not how long you play.`;
};
