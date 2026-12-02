// C1 «Curva de supervivencia» y C8 «¿Lo terminarás?».
//
// Avance de una partida = horas totales / `hltbMain`, en %. Son horas totales
// de la partida (manuales incluidas): no se reparten en el tiempo (regla 1).
// Solo partidas empezadas, con HLTB y NO `endless` (regla 3).
//
// C1, Kaplan-Meier sobre el avance:
// - Evento = la partida acabó en `dropped`, en su avance.
// - `completed` = no abandonó nunca: sigue «viva» en todos los puntos (la
//   curva tiende a 1 − tasa de abandono, no a cero).
// - En curso (`started`, `on_hold`, `resting`) = censurada en su avance
//   actual: sabemos que llegó hasta ahí sin abandonar, no más.
// - `safePoint`: el primer avance (de 5 en 5 %) a partir del cual terminas al
//   menos `C1_SAFE_SHARE` de las partidas que llegan ahí. «Llegar» = terminada
//   (llegó al final) o abandonada en ese avance o después.
//
// C8, para cada partida en `started` (jugando ahora):
// - Frecuencia histórica de terminar las que llegaron a su avance (la misma
//   cuenta que `safePoint`). Con menos de `C8_MIN_SIMILAR` casos: `unknown`.
// - Si lleva `C8_IDLE_DAYS` días o más sin sesiones medidas, se multiplica por
//   tu probabilidad de volver tras ese parón (A4), suponiendo que las dos
//   cosas son independientes. Sin sesiones no hay parón medido y no se aplica.

import {
  DAY_MS,
  isStarted,
  measuredSessions,
  median,
  notEnoughLine,
  outcomeOf,
  sample,
  sortedEvents,
  type Outcome,
  type Sample,
} from './common';
import { returnRateAfter, type Returns } from './returns';
import type { InsightPlaythrough, InsightSession, Ms } from './types';

export const C1_MIN_CLOSED = 20;
export const C1_SAFE_SHARE = 0.85;
export const C1_SAFE_MIN_REACHED = 5;
export const C1_GRID_STEP = 5;
export const C1_GRID_MAX = 150;
export const C8_MIN_SIMILAR = 8;
export const C8_IDLE_DAYS = 14;

export interface SurvivalSubject {
  playthroughId: string;
  gameId: string;
  title: string;
  /** Avance en % de `hltbMain`. */
  progress: number;
  outcome: Exclude<Outcome, 'unstarted'>;
}

/** Partidas que entran en C1 y C8. */
export const survivalSubjects = (
  playthroughs: readonly InsightPlaythrough[],
): SurvivalSubject[] => {
  const out: SurvivalSubject[] = [];
  for (const pt of playthroughs) {
    if (pt.endless || pt.hltbMain === null || pt.hltbMain <= 0 || !isStarted(pt)) continue;
    const outcome = outcomeOf(pt);
    if (outcome === 'unstarted') continue;
    out.push({
      playthroughId: pt.playthroughId,
      gameId: pt.gameId,
      title: pt.title,
      progress: (pt.hours / pt.hltbMain) * 100,
      outcome,
    });
  }
  return out;
};

/** Terminadas / (terminadas + abandonadas en `progress` o después). */
export const finishShareFrom = (
  subjects: readonly SurvivalSubject[],
  progress: number,
): { reached: number; completed: number; share: number | null } => {
  const completed = subjects.filter((s) => s.outcome === 'completed').length;
  const reached =
    completed + subjects.filter((s) => s.outcome === 'dropped' && s.progress >= progress).length;
  return { reached, completed, share: reached > 0 ? completed / reached : null };
};

export interface SurvivalCurve {
  sample: Sample;
  /** Escalones: tras `progress` %, sigue viva la fracción `survival`. */
  steps: { progress: number; survival: number; atRisk: number; drops: number }[];
  drops: { progress: number; playthroughId: string; gameId: string; title: string }[];
  /** Mediana del avance al abandonar: «la mitad de tus abandonos, antes del X %». */
  medianDropProgress: number | null;
  safePoint: number | null;
  completed: number;
  censored: number;
  endlessExcluded: number;
  subjects: SurvivalSubject[];
}

export const survivalCurve = (playthroughs: readonly InsightPlaythrough[]): SurvivalCurve => {
  const subjects = survivalSubjects(playthroughs);
  const dropped = subjects.filter((s) => s.outcome === 'dropped');
  const times = [...new Set(dropped.map((s) => s.progress))].sort((a, b) => a - b);
  const steps: SurvivalCurve['steps'] = [
    { progress: 0, survival: 1, atRisk: subjects.length, drops: 0 },
  ];
  let survival = 1;
  for (const t of times) {
    const atRisk = subjects.filter((s) => s.outcome === 'completed' || s.progress >= t).length;
    const drops = dropped.filter((s) => s.progress === t).length;
    survival *= 1 - drops / atRisk;
    steps.push({ progress: t, survival, atRisk, drops });
  }
  let safePoint: number | null = null;
  for (let x = C1_GRID_STEP; x <= C1_GRID_MAX; x += C1_GRID_STEP) {
    const f = finishShareFrom(subjects, x);
    if (f.reached >= C1_SAFE_MIN_REACHED && f.share !== null && f.share >= C1_SAFE_SHARE) {
      safePoint = x;
      break;
    }
  }
  const closed = subjects.filter((s) => s.outcome !== 'ongoing').length;
  return {
    sample: sample(closed, C1_MIN_CLOSED),
    steps,
    drops: dropped
      .map((s) => ({
        progress: s.progress,
        playthroughId: s.playthroughId,
        gameId: s.gameId,
        title: s.title,
      }))
      .sort((a, b) => a.progress - b.progress),
    medianDropProgress: median(dropped.map((s) => s.progress)),
    safePoint,
    completed: subjects.filter((s) => s.outcome === 'completed').length,
    censored: subjects.filter((s) => s.outcome === 'ongoing').length,
    endlessExcluded: playthroughs.filter((pt) => pt.endless && isStarted(pt)).length,
    subjects,
  };
};

export const describeSurvivalCurve = (c: SurvivalCurve): string => {
  if (!c.sample.enough)
    return notEnoughLine(c.sample, 'finished or dropped games with an HLTB time');
  if (c.medianDropProgress === null) return 'You have not dropped a game with an HLTB time yet.';
  const half = `Half of your drops happen before ${Math.round(c.medianDropProgress)}% of the story.`;
  return c.safePoint !== null ? `${half} Past ${c.safePoint}%, you almost always finish.` : half;
};

// ── C8 ──────────────────────────────────────────────────────────────────────

export interface FinishChance {
  playthroughId: string;
  gameId: string;
  title: string;
  progress: number | null;
  idleDays: number | null;
  similar: number;
  finishRate: number | null;
  returnRate: number | null;
  chance: number | null;
  verdict: 'likely' | 'toss-up' | 'unlikely' | 'unknown';
  /** Partidas parecidas que forman la cifra. */
  similarIds: string[];
}

export interface FinishChances {
  sample: Sample;
  items: FinishChance[];
}

export const finishChances = (
  playthroughs: readonly InsightPlaythrough[],
  sessions: readonly InsightSession[],
  returnsData: Returns | null,
  now: Ms,
): FinishChances => {
  const subjects = survivalSubjects(playthroughs);
  const lastSession = new Map<string, Ms>();
  for (const s of measuredSessions(sessions)) {
    const end = s.startedAt + s.durationSec * 1000;
    lastSession.set(s.gameId, Math.max(lastSession.get(s.gameId) ?? 0, end));
  }
  const playing = playthroughs.filter((pt) => {
    if (pt.endless) return false;
    const events = sortedEvents(pt);
    return events[events.length - 1]?.type === 'started';
  });
  const items = playing.map((pt): FinishChance => {
    const last = lastSession.get(pt.gameId);
    const idleDays = last !== undefined ? Math.max(0, now - last) / DAY_MS : null;
    const base = { playthroughId: pt.playthroughId, gameId: pt.gameId, title: pt.title, idleDays };
    if (pt.hltbMain === null || pt.hltbMain <= 0)
      return {
        ...base,
        progress: null,
        similar: 0,
        finishRate: null,
        returnRate: null,
        chance: null,
        verdict: 'unknown',
        similarIds: [],
      };
    const progress = (pt.hours / pt.hltbMain) * 100;
    const pool = subjects.filter(
      (s) => s.outcome === 'completed' || (s.outcome === 'dropped' && s.progress >= progress),
    );
    const f = finishShareFrom(subjects, progress);
    if (f.reached < C8_MIN_SIMILAR || f.share === null)
      return {
        ...base,
        progress,
        similar: f.reached,
        finishRate: null,
        returnRate: null,
        chance: null,
        verdict: 'unknown',
        similarIds: pool.map((s) => s.playthroughId),
      };
    const returnRate =
      idleDays !== null && idleDays >= C8_IDLE_DAYS && returnsData
        ? returnRateAfter(returnsData, idleDays)
        : null;
    const chance = f.share * (returnRate ?? 1);
    return {
      ...base,
      progress,
      similar: f.reached,
      finishRate: f.share,
      returnRate,
      chance,
      verdict: chance >= 0.65 ? 'likely' : chance >= 0.35 ? 'toss-up' : 'unlikely',
      similarIds: pool.map((s) => s.playthroughId),
    };
  });
  const perGame = oneChancePerGame(items);
  return { sample: sample(perGame.length, 1), items: perGame };
};

/**
 * «Games you are playing» cuenta JUEGOS: uno con dos partidas abiertas es un
 * juego (decía 17 con 16 en Playing). Se queda la partida más avanzada (sin
 * HLTB, la primera), en el orden en que llegaron.
 */
export const oneChancePerGame = (items: readonly FinishChance[]): FinishChance[] => {
  const kept = new Map<string, FinishChance>();
  for (const item of items) {
    const known = kept.get(item.gameId);
    if (!known || (item.progress ?? -1) > (known.progress ?? -1)) kept.set(item.gameId, item);
  }
  return items.filter((item) => kept.get(item.gameId) === item);
};

export const describeFinishChance = (c: FinishChance): string => {
  if (c.chance === null || c.progress === null)
    return `${c.title}: not sure yet, too few games like it.`;
  const where = `You're at ${Math.round(c.progress)}% of the story`;
  const idle =
    c.returnRate !== null && c.idleDays !== null ? ` and ${Math.floor(c.idleDays)} days away` : '';
  return `${c.title}: ${where}${idle}. You finish ${Math.round(c.chance * 10)} in 10 that get this far.`;
};
