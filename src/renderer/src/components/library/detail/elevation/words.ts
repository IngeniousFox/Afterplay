// LAS PALABRAS DE LA FICHA (el edificio de un juego). Puras, sin React: horas
// en «17h 16m», duraciones en «1h 33m», días en «Thu 12 Nov» o «Thursday
// 15 October», fechas según su precisión, y el día de juego que empieza a las
// 06:00 (una noche que cruza la medianoche sigue siendo la misma tarde).

import { playDayMsOf } from '../../../../../../shared/playDay';
import { formatDayMonthYear, formatHours, shortMonthName } from '../../../../lib/format';

export type Precision = 'datetime' | 'day' | 'month' | 'year' | 'unknown';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

// Las duraciones, en el formato de la casa (el de Home, Library, Stats y
// `formatHours`): «17h 53m», «45m», «12h». Nunca «0h 38m» ni «1 h 33 min».

/** «17h 53m», «12h», «45m»: la duración de la casa (shared/format). */
export const hrs = (hours: number): string => formatHours(hours);

/** Lo mismo, a partir de segundos: «1h 33m», «45m», «2h». */
export const dur = (seconds: number): string => hrs(seconds / 3600);

/** «12h»: una duración de HowLongToBeat, redondeada a la hora. */
export const roundH = (hours: number): string => `${Math.max(1, Math.round(hours))}h`;

const sameYear = (at: number, now: number): boolean =>
  new Date(at).getFullYear() === new Date(now).getFullYear();
const yearTail = (at: number, now: number): string =>
  sameYear(at, now) ? '' : ` ${new Date(at).getFullYear()}`;

// Las fechas, con la fecha de la casa (decisión F, shared/format): «15 Oct»,
// «15 Oct 2025», «Oct 2021». La única con el mes largo es la cabecera con día
// de la semana («Thursday 15 October»): las cabeceras con día de la semana son
// una de las excepciones a propósito de esa regla.

/** «15 Oct», o «15 Oct 2025» si no es de este año. */
export const dayMonth = (at: number, now: number): string => {
  const date = new Date(at);
  return `${date.getDate()} ${shortMonthName(date)}${yearTail(at, now)}`;
};

/** «Thursday 15 October» (con el año si no es este): una cabecera con día de la semana. */
export const longDay = (at: number, now: number): string => {
  const date = new Date(at);
  const weekday = date.toLocaleDateString('en-GB', { weekday: 'long' });
  const month = date.toLocaleDateString('en-GB', { month: 'long' });
  return `${weekday} ${date.getDate()} ${month}${yearTail(at, now)}`;
};

/** «Thu 12 Nov» (con el año si no es este). */
export const shortDay = (at: number, now: number): string => {
  const date = new Date(at);
  const weekday = date.toLocaleDateString('en-GB', { weekday: 'short' });
  const month = date.toLocaleDateString('en-GB', { month: 'short' }).replace('Sept', 'Sep');
  return `${weekday} ${date.getDate()} ${month}${yearTail(at, now)}`;
};

/**
 * «11 Nov» (con el año si no es este: «17 Apr 2024», formatDayMonthYear, la
 * misma forma que enseña el selector de fechas del alta).
 */
export const dayMonthShort = (at: number, now: number): string => {
  const date = new Date(at);
  return `${date.getDate()} ${shortMonthName(date)}${yearTail(at, now)}`;
};

/** «28 Jan 2027». */
export const fullDate = (at: number): string => formatDayMonthYear(new Date(at));

/** «Oct», «Oct 2021». */
const monthOf = (at: number, now: number): string =>
  `${shortMonthName(new Date(at))}${yearTail(at, now)}`;

/**
 * Una fecha con la precisión que de verdad se sabe: «15 Oct», «Oct 2021»,
 * «2021». Null cuando no se sabe (no hay nada que decir).
 */
export const dateByPrecision = (at: number, precision: Precision, now: number): string | null => {
  if (precision === 'unknown') return null;
  if (precision === 'year') return String(new Date(at).getFullYear());
  if (precision === 'month') return monthOf(at, now);
  return dayMonth(at, now);
};

/** «on 15 Oct», «in Oct 2021», «in 2021», o nada. */
export const whenByPrecision = (at: number, precision: Precision, now: number): string => {
  const said = dateByPrecision(at, precision, now);
  if (said === null) return '';
  return precision === 'month' || precision === 'year' ? ` in ${said}` : ` on ${said}`;
};

/** «a and b», «a, b and c». */
export const listAnd = (items: readonly string[]): string =>
  items.length < 2
    ? (items[0] ?? '')
    : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

const WORDS = [
  'no',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
];
/** «three»; a partir de trece, la cifra. */
export const num = (n: number): string => WORDS[n] ?? String(n);
export const cap = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
export const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

/** El día de juego: de 06:00 a 06:00 en hora local. Devuelve la medianoche de ese día. */
// La regla compartida (`shared/playDay`): restar seis horas de reloj real se
// equivocaba de día en la mañana de un cambio de hora.
export const playDayOf = (at: number): number => playDayMsOf(at);

/** Días de calendario entre dos medianoches locales (inmune al cambio de hora). */
export const daysApart = (from: number, to: number): number => Math.round((to - from) / DAY_MS);

/** «three days ago», «four months ago», «a year ago». */
export const agoWord = (from: number, now: number): string => {
  const days = Math.max(0, Math.floor((now - from) / DAY_MS));
  if (days === 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 14) return `${num(days)} days ago`;
  if (days < 61) return `${num(Math.round(days / 7))} weeks ago`;
  const months = Math.round(days / 30.44);
  if (months < 12) return `${num(months)} months ago`;
  const years = Math.round(days / 365.25);
  return years <= 1 ? 'a year ago' : `${num(years)} years ago`;
};
