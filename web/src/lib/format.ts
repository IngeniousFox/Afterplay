import type {
  DatePrecision,
  EventDatePrecision,
  StateEventDatePrecision,
} from '../../../src/shared/dateTypes';
import { DAY_MS, startOfDayMs } from '../../../src/shared/dateMath';
import { pluralize } from '../../../src/shared/format';
import { playDaysBetween, sessionDayOf } from '../../../src/shared/playDay';
import {
  formatTime as formatDateTime,
  formatDateOnly as formatDateOnlyValue,
  formatByPrecision as formatDateByPrecision,
  formatDayMonthYear,
  formatSessionStart as formatSessionStartValue,
  formatMoney,
  formatMoneyIn,
  formatMoneyTotals,
  type MoneyAmount,
} from '../../../src/shared/format';
import { sessionEndClock } from '../../../src/shared/sessionClock';

export {
  formatHours,
  formatElapsed,
  pluralize,
  formatMoney,
  formatMoneyTotals,
  formatCount,
  formatBytes,
} from '../../../src/shared/format';
export { daysBetween, humanizeSpan, humanizeSpanByPrecision } from '../../../src/shared/dateMath';

/**
 * A money figure for a `FigureCell` (P2-H5). The hub sends it per currency
 * (`spentBy`, `costPerHourBy`); an older hub sends only the EUR number. One
 * currency counts up; several are written whole («€20.00 + $15.00»), never
 * added; nothing is `empty`.
 */
export const moneyCell = (
  totals: readonly MoneyAmount[] | null | undefined,
  legacy: number | null,
  empty: number | string,
): { value: number | string; format: (value: number) => string } => {
  if (totals === undefined) {
    return legacy === null
      ? { value: empty, format: formatMoney }
      : { value: legacy, format: formatMoney };
  }
  if (totals === null || totals.length === 0) return { value: empty, format: formatMoney };
  if (totals.length === 1) {
    const [only] = totals;
    return { value: only.amount, format: (value) => formatMoneyIn(value, only.currency) };
  }
  return { value: formatMoneyTotals(totals), format: formatMoney };
};

/** One payment in the currency it was paid in; an older hub sends none (EUR). */
export const formatSpendAmount = (event: { amount: number; currency?: string }): string =>
  formatMoneyIn(event.amount, event.currency ?? 'EUR');
export { formatRelease } from './releaseDate';

// The API transports milliseconds. Only these adapters differ from desktop.
// «17 Apr 2024», la fecha de la casa (src/shared/format.ts), como el escritorio.
export const formatDate = (ms: number): string => formatDayMonthYear(new Date(ms));

// 24h is deliberate: the desktop clock preference belongs to electron-store
// on that PC and is not synchronized to the PWA. Match its default here.
export const formatTime = (ms: number): string => formatDateTime(new Date(ms), '24h');

// El fin de una sesión junto a su inicio, con la misma regla que el escritorio
// (REL-H3): «02:01 (clocks went back)» si el reloj leía menos al acabar; «now»
// si sigue abierta.
export const sessionEndText = (startedMs: number, endedMs: number | null): string =>
  endedMs === null ? 'now' : sessionEndClock(new Date(startedMs), new Date(endedMs), '24h');

export const formatDateOnly = (ms: number, precision: DatePrecision | 'unknown'): string =>
  formatDateOnlyValue(new Date(ms), precision);

// Los eventos de estado pueden venir sin fecha ('unknown'): el formateador
// compartido lo pinta como el escritorio.
export const formatByPrecision = (ms: number, precision: StateEventDatePrecision): string =>
  formatDateByPrecision(new Date(ms), precision, '24h');

// El DÍA de una sesión, como el escritorio: de 06:00 a 06:00 si lleva hora
// (`shared/playDay`; una sentada de las 03:05 del miércoles es del martes), y
// su fecha con su precisión si no la lleva.
export const formatSessionDay = (session: {
  startedAt: number;
  datePrecision: EventDatePrecision;
  isManual?: boolean;
}): string =>
  session.datePrecision === 'datetime'
    ? formatDayMonthYear(sessionDayOf(session))
    : formatDateOnly(session.startedAt, session.datePrecision);

// El inicio de una sesión con su hora («1 Dec 2026 · 03:05»), con el día de
// juego como el escritorio (`formatSessionStart` de shared/format), en 24 h.
export const formatSessionStart = (session: {
  startedAt: number;
  datePrecision: EventDatePrecision;
  isManual?: boolean;
}): string =>
  formatSessionStartValue({ ...session, startedAt: new Date(session.startedAt) }, '24h');

// Escala corta para "hace cuánto" en frases sueltas: redondear sin vergüenza,
// porque a partir de una semana nadie cuenta los días.
const humanizeShort = (days: number): string => {
  if (days < 7) return pluralize(days, 'day');
  if (days < 31) return pluralize(Math.round(days / 7), 'week');
  if (days < 365) return pluralize(Math.round(days / 30), 'month');
  const years = days / 365;
  return years < 1.5 ? 'a year' : pluralize(Math.round(years), 'year');
};

// Días de CALENDARIO, no tramos de 24 h: una sesión de ayer a las 20:00 es
// "yesterday" aunque no hayan pasado 24 horas — que es como lo cuenta
// cualquiera. Medir horas transcurridas hacía decir "today" a lo de anoche.
export const relativeDay = (ms: number): string => {
  const days = Math.round((startOfDayMs(new Date()) - startOfDayMs(new Date(ms))) / DAY_MS);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return `${humanizeShort(days)} ago`;
};

// Lo mismo para una SESIÓN: días de juego (de 06:00 a 06:00, `shared/playDay`),
// la regla del escritorio. Lo de anoche a la 01:00 sigue siendo «Today».
export const relativePlayDay = (ms: number): string => {
  const days = playDaysBetween(ms, Date.now());
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return `${humanizeShort(days)} ago`;
};
