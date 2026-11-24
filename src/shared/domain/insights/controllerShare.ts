// «Controller or keyboard»: qué parte del tiempo jugado tuvo actividad de
// mando (`sessions.controllerSec`, esquema 2; AFTERPLAY-2.0.md §10.9).
//
// La muestra son SOLO las sesiones que tienen el dato: medidas, cerradas, con
// duración y con `controllerSec` no nulo (las de antes de que existiera, las
// importadas de la 1.x, los cronómetros y las de un PC sin lectura de mandos
// no lo tienen). Sobre ellas:
//   · con mando = suma de `controllerSec`;
//   · «teclado y ratón» = el resto de su duración: el tiempo SIN actividad de
//     mando, que no es una medida del teclado.
// El año es el año local del inicio de la sesión, como el resto de lo medido.

import { sample, yearOf, type Sample } from './common';

/** Sesiones con el dato que hacen falta para dar un reparto. */
export const CONTROLLER_MIN_SESSIONS = 3;

/** Lo que el cálculo lee de una sesión (`SessionWithGame` y `Session` lo cumplen). */
export interface ControllerSessionInput {
  readonly gameId?: string;
  readonly startedAt: Date;
  readonly durationSec: number | null;
  readonly controllerSec: number | null;
  readonly isManual?: boolean;
}

export interface ControllerTotals {
  sessions: number;
  /** Duración de las sesiones con el dato (la base del reparto). */
  measuredSec: number;
  controllerSec: number;
}

export interface ControllerShare extends ControllerTotals {
  /** Con mando ÷ duración, de 0 a 1; null sin duración. */
  share: number | null;
  sample: Sample;
  /** Lo mismo por juego (las sesiones sin `gameId` no entran aquí). */
  byGame: Map<string, ControllerTotals>;
}

/** ¿Tiene la sesión el dato y una duración sobre la que repartirlo? */
export const hasControllerData = (session: ControllerSessionInput): boolean =>
  session.controllerSec !== null &&
  session.isManual !== true &&
  session.durationSec !== null &&
  session.durationSec > 0;

/** Segundos con mando de una sesión con el dato, acotados a su duración. */
const controllerOf = (session: ControllerSessionInput): number =>
  Math.max(0, Math.min(session.controllerSec ?? 0, session.durationSec ?? 0));

/** El reparto de un periodo: un año local o todo (`null`). */
export const controllerShareOf = (
  sessions: readonly ControllerSessionInput[],
  year: number | null,
): ControllerShare => {
  const totals: ControllerTotals = { sessions: 0, measuredSec: 0, controllerSec: 0 };
  const byGame = new Map<string, ControllerTotals>();
  for (const session of sessions) {
    if (!hasControllerData(session)) continue;
    if (year !== null && yearOf(session.startedAt.getTime()) !== year) continue;
    const duration = session.durationSec ?? 0;
    const controller = controllerOf(session);
    totals.sessions += 1;
    totals.measuredSec += duration;
    totals.controllerSec += controller;
    if (session.gameId === undefined) continue;
    const game = byGame.get(session.gameId) ?? { sessions: 0, measuredSec: 0, controllerSec: 0 };
    game.sessions += 1;
    game.measuredSec += duration;
    game.controllerSec += controller;
    byGame.set(session.gameId, game);
  }
  return {
    ...totals,
    share: totals.measuredSec > 0 ? totals.controllerSec / totals.measuredSec : null,
    sample: sample(totals.sessions, CONTROLLER_MIN_SESSIONS),
    byGame,
  };
};

/** ¿Se jugó con mando más de la mitad de la sesión? (el icono del diario). */
export const mostlyOnController = (session: ControllerSessionInput): boolean =>
  hasControllerData(session) && controllerOf(session) * 2 > (session.durationSec ?? 0);

/**
 * La línea de la ficha de un juego: «Mostly on controller» o «Mostly on
 * keyboard and mouse» con su porcentaje, o null sin `CONTROLLER_MIN_SESSIONS`
 * sesiones con el dato. Un empate exacto cuenta como mando.
 */
export const controllerVerdictOf = (
  sessions: readonly ControllerSessionInput[],
): { mostly: 'controller' | 'keyboard'; share: number; sessions: number } | null => {
  const result = controllerShareOf(sessions, null);
  if (!result.sample.enough || result.share === null) return null;
  return result.share >= 0.5
    ? { mostly: 'controller', share: result.share, sessions: result.sessions }
    : { mostly: 'keyboard', share: 1 - result.share, sessions: result.sessions };
};
