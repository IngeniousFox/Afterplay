// A6 «Tus eras»: qué juego ha mandado en cada época.
//
// Se reconstruye con las FECHAS de las partidas: cada partida con inicio y fin
// fechados reparte sus horas por igual entre los dos (por milisegundo, así que
// un mes entero pesa más que tres días). El juego con más peso de un mes manda
// si se lleva al menos `A6_DOMINANCE` del mes; si no, el mes es de picoteo.
// Los meses seguidos con el mismo juego forman una era.
//
// Reglas:
// - Inicio = primer `started` con precisión de mes, día o fecha y hora; fin =
//   último `completed`, `dropped`, `on_hold` o `resting` posterior, con la
//   misma exigencia (regla 2). Un inicio «de mes» empieza el día 1 y un fin «de
//   mes» acaba el último día. Las partidas sin fin (en curso, o `endless` sin
//   fechas) no entran: no hay intervalo que repartir.
// - Lo medido y lo reconstruido no se suman (regla 4): las partidas reparten
//   solo sus horas NO medidas (`hours - measuredHours`), y un mes con
//   sesiones medidas se decide SOLO con sus sesiones. Cada mes dice su
//   `source`. Repartir horas manuales en un intervalo da un peso mensual, no
//   una cifra diaria: ningún día ni ninguna hora se pinta con ellas (regla 1).

import {
  eventRange,
  measuredSessions,
  monthKeyOf,
  monthKeyStart,
  notEnoughLine,
  sample,
  sortedEvents,
  splitByLocalDay,
  type Sample,
} from './common';
import type { InsightPlaythrough, InsightSession } from './types';

export const A6_DOMINANCE = 0.4;
export const A6_MIN_ERA_MONTHS = 2;
export const A6_MIN_MONTHS = 6;

const END_TYPES = new Set(['completed', 'dropped', 'on_hold', 'resting']);

export interface EraMonth {
  monthKey: number;
  source: 'measured' | 'reconstructed';
  /** Juego dominante, o `null` si es un mes de picoteo. */
  gameId: string | null;
  share: number;
  /** Peso total del mes (horas, medidas o repartidas según `source`). */
  weight: number;
  /** Ids del desglose: sesiones (`measured`) o partidas (`reconstructed`). */
  ids: string[];
}

export interface EraSegment {
  gameId: string | null;
  title: string | null;
  startMonth: number;
  endMonth: number;
  months: number;
  /** `empty` = meses sin nada entre dos tramos con datos. */
  kind: 'game' | 'mixed' | 'empty';
  sources: ('measured' | 'reconstructed')[];
  ids: string[];
}

export interface Eras {
  sample: Sample;
  months: EraMonth[];
  /** Toda la tira, de principio a fin, sin huecos. */
  segments: EraSegment[];
  /** Tramos de un juego de al menos `A6_MIN_ERA_MONTHS` meses. */
  eras: EraSegment[];
  longest: EraSegment | null;
  firstYear: number | null;
  /** Partidas que repartieron horas y las que no tenían intervalo fechado. */
  used: number;
  skipped: number;
}

interface Interval {
  pt: InsightPlaythrough;
  lo: number;
  hi: number;
}

const intervalOf = (pt: InsightPlaythrough): Interval | null => {
  const events = sortedEvents(pt);
  const start = events.find((e) => e.type === 'started' && eventRange(e) !== null);
  if (!start) return null;
  const lo = eventRange(start)!.lo;
  const end = [...events]
    .reverse()
    .find((e) => END_TYPES.has(e.type) && eventRange(e) !== null && e.at >= start.at);
  if (!end) return null;
  const hi = eventRange(end)!.hi;
  return hi > lo ? { pt, lo, hi } : null;
};

export const eras = (
  playthroughs: readonly InsightPlaythrough[],
  sessions: readonly InsightSession[],
): Eras => {
  const titles = new Map(playthroughs.map((pt) => [pt.gameId, pt.title]));
  type Bucket = { perGame: Map<string, number>; ids: Set<string> };
  const recon = new Map<number, Bucket>();
  const measured = new Map<number, Bucket>();
  const add = (
    map: Map<number, Bucket>,
    key: number,
    gameId: string,
    w: number,
    id: string,
  ): void => {
    let b = map.get(key);
    if (!b) {
      b = { perGame: new Map(), ids: new Set() };
      map.set(key, b);
    }
    b.perGame.set(gameId, (b.perGame.get(gameId) ?? 0) + w);
    b.ids.add(id);
  };

  let used = 0;
  let skipped = 0;
  for (const pt of playthroughs) {
    const unmeasured = Math.max(0, pt.hours - pt.measuredHours);
    if (unmeasured <= 0) continue;
    const iv = intervalOf(pt);
    if (!iv) {
      skipped++;
      continue;
    }
    used++;
    const total = iv.hi - iv.lo;
    let cursor = iv.lo;
    while (cursor < iv.hi) {
      const key = monthKeyOf(cursor);
      const stop = Math.min(monthKeyStart(key + 1), iv.hi);
      add(recon, key, pt.gameId, (unmeasured * (stop - cursor)) / total, pt.playthroughId);
      cursor = stop;
    }
  }
  for (const s of measuredSessions(sessions)) {
    for (const chunk of splitByLocalDay(s.startedAt, s.startedAt + s.durationSec * 1000))
      add(measured, monthKeyOf(chunk.day), s.gameId, chunk.ms / 3_600_000, s.sessionId);
  }

  const keys = [...new Set([...recon.keys(), ...measured.keys()])].sort((a, b) => a - b);
  const months: EraMonth[] = keys.map((monthKey) => {
    const source = measured.has(monthKey) ? 'measured' : 'reconstructed';
    const b = (source === 'measured' ? measured : recon).get(monthKey)!;
    let weight = 0;
    let top: string | null = null;
    let topW = -1;
    for (const [gameId, w] of b.perGame) {
      weight += w;
      if (w > topW) {
        topW = w;
        top = gameId;
      }
    }
    const s = weight > 0 ? topW / weight : 0;
    return {
      monthKey,
      source,
      gameId: s >= A6_DOMINANCE ? top : null,
      share: s,
      weight,
      ids: [...b.ids],
    };
  });

  const segments: EraSegment[] = [];
  const byKey = new Map(months.map((m) => [m.monthKey, m]));
  const first = keys[0];
  const last = keys[keys.length - 1];
  if (first !== undefined && last !== undefined) {
    for (let key = first; key <= last; key++) {
      const m = byKey.get(key);
      const kind: EraSegment['kind'] = !m ? 'empty' : m.gameId ? 'game' : 'mixed';
      const gameId = m?.gameId ?? null;
      const prev = segments[segments.length - 1];
      if (prev && prev.kind === kind && prev.gameId === gameId && prev.endMonth === key - 1) {
        prev.endMonth = key;
        prev.months++;
        if (m) {
          if (!prev.sources.includes(m.source)) prev.sources.push(m.source);
          prev.ids.push(...m.ids.filter((id) => !prev.ids.includes(id)));
        }
      } else {
        segments.push({
          gameId,
          title: gameId ? (titles.get(gameId) ?? null) : null,
          startMonth: key,
          endMonth: key,
          months: 1,
          kind,
          sources: m ? [m.source] : [],
          ids: m ? [...m.ids] : [],
        });
      }
    }
  }
  const eraList = segments.filter((s) => s.kind === 'game' && s.months >= A6_MIN_ERA_MONTHS);
  const longest = eraList.reduce<EraSegment | null>(
    (best, s) => (!best || s.months > best.months ? s : best),
    null,
  );
  return {
    sample: sample(months.length, A6_MIN_MONTHS),
    months,
    segments,
    eras: eraList,
    longest,
    firstYear: first !== undefined ? Math.floor(first / 12) : null,
    used,
    skipped,
  };
};

export const describeEras = (e: Eras): string => {
  if (!e.sample.enough) return notEnoughLine(e.sample, 'months with dated games');
  if (!e.longest)
    return `No single game has ruled two months in a row since ${e.firstYear}: you spread your time.`;
  const n = e.eras.length;
  return `${n} ${n === 1 ? 'era' : 'eras'} since ${e.firstYear}. The longest: ${e.longest.title ?? 'one game'}, ${e.longest.months} months in a row as your main game.`;
};
