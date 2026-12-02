// EL DÍA DE UN EVENTO DE ESTADO: el de su calendario, salvo el que escribió una
// sesión.
//
// Una fecha que tecleó la persona (Started 2 Dec, Beaten en marzo) es de su
// calendario. Pero la primera sesión de un juego escribe ella misma su
// `started` (`resolvePlaythroughForSession`), con hora, en el instante en que
// arranca: eso no es una fecha tecleada, es cuándo se jugó, y va por el día de
// juego (de 06:00 a 06:00, `shared/playDay`) como la sesión. Así «Started» de
// una primera partida a las 00:27 del día 2 es del día 1 en la ficha, en su
// historial, en Edit y en el Journey a la vez.
//
// Cómo se reconoce: un `started` con precisión 'datetime' a menos de
// SESSION_START_SLACK_MS del arranque de una sesión MEDIDA (no manual) del
// mismo juego. Las manuales son horas tecleadas, nunca escriben eventos.

import { playDayOf } from './playDay';

/** Lo que puede separar un `started` escrito por una sesión del arranque de esa sesión. */
export const SESSION_START_SLACK_MS = 60_000;

type Instant = Date | number;

const msOf = (at: Instant): number => (typeof at === 'number' ? at : at.getTime());

export type SessionStartLike = { startedAt: Instant; isManual?: boolean | null };

export type StateEventDayLike = {
  type: string;
  occurredAt: Instant;
  datePrecision?: string | null;
};

/** Los arranques (ms) de las sesiones MEDIDAS de un juego. */
export const measuredSessionStarts = (sessions: Iterable<SessionStartLike>): number[] => {
  const starts: number[] = [];
  for (const session of sessions) {
    if (session.isManual) continue;
    starts.push(msOf(session.startedAt));
  }
  return starts;
};

/** ¿Escribió este evento una sesión al arrancar? `sessionStarts`: las del mismo juego. */
export const writtenBySession = (
  event: StateEventDayLike,
  sessionStarts: readonly number[],
): boolean => {
  if (event.type !== 'started' || event.datePrecision !== 'datetime') return false;
  const at = msOf(event.occurredAt);
  return sessionStarts.some((start) => Math.abs(start - at) <= SESSION_START_SLACK_MS);
};

/**
 * El día que se dice de un evento de estado (medianoche local): el de juego si
 * lo escribió una sesión, el de su calendario si no.
 */
export const stateEventDayOf = (
  event: StateEventDayLike,
  sessionStarts: readonly number[],
): Date => {
  if (writtenBySession(event, sessionStarts)) return playDayOf(event.occurredAt);
  const date = new Date(msOf(event.occurredAt));
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
};
