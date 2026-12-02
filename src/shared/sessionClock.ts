import type { EventDatePrecision, TimeFormat } from './dateTypes';
import { formatTime } from './format';

// LA HORA DE UNA SESIÓN DE PRINCIPIO A FIN (REL-H3). En el cambio de hora de
// otoño (o con el reloj atrasado a mano) una sesión de 3 min de las 02:58
// acaba a las 02:01 de la pared: «02:58 to 02:01» parecía un error aunque la
// duración fuera la buena. El fin se dice tal cual, con el porqué al lado:
// «02:58 to 02:01 (clocks went back)». La hora de pared no se toca (es la que
// la persona vio), ni el inicio, ni la duración. Todas las filas que escriben
// el inicio y el fin de una sesión pasan por aquí: ficha, diario de Sessions,
// sus avisos, la bandeja de pendientes, el modo TV, el overlay y el móvil.
// Módulo aparte de format.ts: ninguna pantalla del arranque lo necesita.

/** La hora de pared como número (sin zona): sirve para comparar lo que dice el reloj. */
const wallClockOf = (date: Date): number =>
  Date.UTC(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
  );

/** ¿El fin se lee en el reloj antes que el inicio, aunque llegue después? */
export const clocksWentBack = (startedAt: Date, endedAt: Date): boolean =>
  endedAt.getTime() >= startedAt.getTime() && wallClockOf(endedAt) < wallClockOf(startedAt);

export const CLOCKS_WENT_BACK = '(clocks went back)';
export const CLOCKS_WENT_FORWARD = '(clocks went forward)';

/**
 * Lo que se dice al lado del fin si el reloj cambió en medio: la hora de
 * verano (el desfase de la zona cambió, SES-H19) o un reloj que leía menos al
 * acabar que al empezar. null si no cambió nada.
 */
export const clockChangeNote = (startedAt: Date, endedAt: Date): string | null => {
  const shift = startedAt.getTimezoneOffset() - endedAt.getTimezoneOffset();
  if (shift > 0) return CLOCKS_WENT_FORWARD;
  if (shift < 0 || clocksWentBack(startedAt, endedAt)) return CLOCKS_WENT_BACK;
  return null;
};

/** «02:01», o «02:01 (clocks went back)» cuando el reloj cambió en medio. */
export const sessionEndClock = (startedAt: Date, endedAt: Date, timeFormat: TimeFormat): string => {
  const note = clockChangeNote(startedAt, endedAt);
  const end = formatTime(endedAt, timeFormat);
  return note ? `${end} ${note}` : end;
};

/** «21:04 to 23:10», «02:58 to 02:01 (clocks went back)». */
export const sessionClockSpan = (startedAt: Date, endedAt: Date, timeFormat: TimeFormat): string =>
  `${formatTime(startedAt, timeFormat)} to ${sessionEndClock(startedAt, endedAt, timeFormat)}`;

/** La hora de fin de una fila de sesión (null en marcha o sin hora), con la nota del reloj. */
export const sessionEndTimeOf = (
  session: { startedAt: Date; endedAt: Date | null; datePrecision: EventDatePrecision },
  timeFormat: TimeFormat,
): string | null =>
  session.endedAt && session.datePrecision === 'datetime'
    ? sessionEndClock(session.startedAt, session.endedAt, timeFormat)
    : null;
