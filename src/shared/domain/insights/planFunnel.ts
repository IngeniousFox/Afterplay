// B6 «Del Plan al mando»: ¿juegas lo que te apuntas? ¿Cuánto espera un juego?
//
// Embudo por juego (si un juego se apuntó dos veces, cuenta su primera
// entrada): apuntado → promocionado a la biblioteca → empezado → terminado.
// Cada escalón es un subconjunto del anterior: solo cuenta como empezado un
// juego promocionado, y como terminado uno empezado. Terminado = alguna
// partida `completed` de un juego NO `endless` (regla 3).
//
// Tiempo de espera y acierto de Up next: la fecha de alta del Plan de los
// datos importados es la de la importación, no la real. Por eso solo cuentan
// las entradas apuntadas DESPUÉS de `importedAt` (+1 día de margen): antes no
// hay espera que medir. Con `importedAt = null` cuentan todas.
// - Espera = días de calendario de `plannedAt` a `promotedAt`.
// - Up next acierta si el juego se empieza (primera sesión o primer `started`
//   fechado, ver B3) en los `B6_UP_NEXT_DAYS` días siguientes a fijarlo. Solo
//   se juzgan las fijadas hace al menos ese plazo, o las que ya se jugaron.

import {
  calendarDays,
  DAY_MS,
  isStarted,
  median,
  notEnoughLine,
  outcomeOf,
  pct,
  sample,
  type Sample,
} from './common';
import { firstPlayByGame } from './releaseDelay';
import type { InsightPlanEntry, InsightPlaythrough, InsightSession, Ms } from './types';

export const B6_MIN_PLANNED = 10;
export const B6_MIN_WAITS = 5;
export const B6_MIN_PINNED = 5;
export const B6_UP_NEXT_DAYS = 60;

export interface FunnelStep {
  label: string;
  count: number;
  /** Respecto a los apuntados. */
  share: number;
  gameIds: string[];
}

export interface PlanFunnel {
  sample: Sample;
  steps: FunnelStep[];
  wait: { sample: Sample; medianDays: number | null; gameIds: string[] };
  /** Lo que lleva esperando lo apuntado y aún no promocionado (solo entradas fiables). */
  waitingNow: { n: number; medianDays: number | null };
  upNext: { sample: Sample; hits: number; rate: number | null; gameIds: string[] };
}

export const planFunnel = (
  entries: readonly InsightPlanEntry[],
  playthroughs: readonly InsightPlaythrough[],
  sessions: readonly InsightSession[],
  now: Ms,
  importedAt: Ms | null,
): PlanFunnel => {
  const first = new Map<string, InsightPlanEntry>();
  for (const e of entries) {
    const prev = first.get(e.gameId);
    if (!prev || e.plannedAt < prev.plannedAt) first.set(e.gameId, e);
  }
  const plan = [...first.values()];
  const playsByGame = new Map<string, InsightPlaythrough[]>();
  for (const pt of playthroughs) {
    if (!playsByGame.has(pt.gameId)) playsByGame.set(pt.gameId, []);
    playsByGame.get(pt.gameId)!.push(pt);
  }
  const firstPlay = firstPlayByGame(playthroughs, sessions);
  const sessionGames = new Set(
    sessions.filter((s) => !s.manual && s.durationSec > 0).map((s) => s.gameId),
  );

  const promoted = plan.filter((e) => e.promotedAt !== null);
  const started = promoted.filter(
    (e) => sessionGames.has(e.gameId) || (playsByGame.get(e.gameId) ?? []).some(isStarted),
  );
  const completed = started.filter((e) =>
    (playsByGame.get(e.gameId) ?? []).some((pt) => !pt.endless && outcomeOf(pt) === 'completed'),
  );
  const step = (label: string, list: InsightPlanEntry[]): FunnelStep => ({
    label,
    count: list.length,
    share: plan.length > 0 ? list.length / plan.length : 0,
    gameIds: list.map((e) => e.gameId),
  });

  const trusted = (at: Ms): boolean => importedAt === null || at > importedAt + DAY_MS;
  const waits = promoted.filter((e) => trusted(e.plannedAt));
  const waitingNow = plan.filter((e) => e.promotedAt === null && trusted(e.plannedAt));

  const pinned = plan.filter((e) => e.pinnedAt !== null && trusted(e.pinnedAt));
  const judged: { entry: InsightPlanEntry; hit: boolean }[] = [];
  for (const e of pinned) {
    const pinAt = e.pinnedAt!;
    const fp = firstPlay.get(e.gameId);
    const hit = !!fp && fp.at >= pinAt - DAY_MS && fp.at - pinAt <= B6_UP_NEXT_DAYS * DAY_MS;
    if (hit || now - pinAt >= B6_UP_NEXT_DAYS * DAY_MS) judged.push({ entry: e, hit });
  }
  const hits = judged.filter((j) => j.hit);
  const upSample = sample(judged.length, B6_MIN_PINNED);
  return {
    sample: sample(plan.length, B6_MIN_PLANNED),
    steps: [
      step('Planned', plan),
      step('Promoted', promoted),
      step('Started', started),
      step('Finished', completed),
    ],
    wait: {
      sample: sample(waits.length, B6_MIN_WAITS),
      medianDays: median(waits.map((e) => calendarDays(e.plannedAt, e.promotedAt!))),
      gameIds: waits.map((e) => e.gameId),
    },
    waitingNow: {
      n: waitingNow.length,
      medianDays: median(waitingNow.map((e) => calendarDays(e.plannedAt, now))),
    },
    upNext: {
      sample: upSample,
      hits: hits.length,
      rate: upSample.enough ? hits.length / judged.length : null,
      gameIds: hits.map((j) => j.entry.gameId),
    },
  };
};

export const describePlanFunnel = (p: PlanFunnel): string => {
  if (!p.sample.enough) return notEnoughLine(p.sample, 'games in your Plan');
  const started = p.steps[2]!;
  const parts = [`${pct(started.share)} of what you plan gets started.`];
  if (p.wait.sample.enough && p.wait.medianDays !== null)
    parts.push(`A game waits a median of ${Math.round(p.wait.medianDays)} days in your Plan.`);
  if (p.upNext.rate !== null)
    parts.push(`Up next is right ${Math.round(p.upNext.rate * 10)} times in 10.`);
  return parts.join(' ');
};
