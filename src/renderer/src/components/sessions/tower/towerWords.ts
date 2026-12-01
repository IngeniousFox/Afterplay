import type { TimeFormat } from '../../../../../shared/dateTypes';
import type { DayKey } from './towerTime';
import { dateOfKey } from './towerTime';
import { formatDuration, formatTime } from '../../../../../shared/format';

// CÓMO HABLA EL EDIFICIO: duraciones, días y tramos en frases cortas, en
// inglés llano. Puro: las frases se prueban solas.

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const NUMBER_WORDS = [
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

const pad = (n: number): string => String(n).padStart(2, '0');

/** «three», o «14» de trece en adelante. */
export const numberWord = (n: number): string => NUMBER_WORDS[n] ?? String(n);

export const plural = (n: number, one: string, many = `${one}s`): string =>
  `${n} ${n === 1 ? one : many}`;

/**
 * La duración de la casa (la de Home, Library, Stats y `formatHours`):
 * «2h 30m», «45m», «12h»; nunca «0h 38m» ni «2 h 30». Al menos «1m» si hubo algo.
 */
export const houseDuration = (seconds: number): string => formatDuration(seconds);

/** En una frase: «under a minute» por debajo del minuto; si no, la duración de la casa. */
export const longDuration = (seconds: number): string =>
  seconds > 0 && seconds < 60 ? 'under a minute' : houseDuration(seconds);

/** La cifra de un piso o de una sesión: la duración de la casa. */
export const shortDuration = (seconds: number): string => houseDuration(seconds);

/** Un total grande (cornisas, temporadas): la duración de la casa. */
export const roundHours = (seconds: number): string => houseDuration(seconds);

/** «18:01» o «6:01 PM», según el ajuste de la app. */
export const clockOf = (ms: number, timeFormat: TimeFormat): string =>
  formatTime(new Date(ms), timeFormat);

/**
 * «18:01 to 20:10». Si en medio cambió la hora, lo dice (SES-H19): en el
 * cambio de otoño una sesión de tres minutos se leía «02:58 to 02:02».
 */
export const clockSpan = (start: number, end: number, timeFormat: TimeFormat): string => {
  const span = `${clockOf(start, timeFormat)} to ${clockOf(end, timeFormat)}`;
  const shift = new Date(start).getTimezoneOffset() - new Date(end).getTimezoneOffset();
  if (shift === 0) return span;
  return `${span} (the clocks went ${shift < 0 ? 'back' : 'forward'})`;
};

/** «19:00» o «7 PM». */
export const hourOf = (hour: number, timeFormat: TimeFormat): string =>
  timeFormat === '24h' ? `${pad(hour)}:00` : `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`;

/** La marca de la regla: «06» o «6 AM». */
export const scaleLabel = (hour: number, timeFormat: TimeFormat): string =>
  timeFormat === '24h' ? pad(hour) : `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`;

/** « 2025» si no es el año de hoy; nada si lo es. */
const yearTail = (date: Date, today: Date): string =>
  date.getFullYear() === today.getFullYear() ? '' : ` ${date.getFullYear()}`;

/** «Saturday 14 November» (con el año si no es este). */
export const longDay = (key: DayKey, today: Date): string => {
  const date = dateOfKey(key);
  return `${WEEKDAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}${yearTail(date, today)}`;
};

/** «Fri 2 Oct» (con el año si no es este). */
export const shortDay = (key: DayKey, today: Date): string => {
  const date = dateOfKey(key);
  return `${(WEEKDAYS[date.getDay()] as string).slice(0, 3)} ${date.getDate()} ${(MONTHS[date.getMonth()] as string).slice(0, 3)}${yearTail(date, today)}`;
};

/** «14 November» (con el año si no es este). */
export const dayMonth = (key: DayKey, today: Date): string => {
  const date = dateOfKey(key);
  return `${date.getDate()} ${MONTHS[date.getMonth()]}${yearTail(date, today)}`;
};

/** «18 July 2026», siempre con el año. */
export const fullDate = (key: DayKey): string => {
  const date = dateOfKey(key);
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
};

/** La etiqueta de un piso: «Sat 14». */
export const floorLabel = (key: DayKey): string => {
  const date = dateOfKey(key);
  return `${(WEEKDAYS[date.getDay()] as string).slice(0, 3)} ${date.getDate()}`;
};

/** La etiqueta de un piso en la ficha, donde no hay cornisa de mes: «21 Oct». */
export const floorLabelWithMonth = (key: DayKey): string => {
  const date = dateOfKey(key);
  return `${date.getDate()} ${(MONTHS[date.getMonth()] as string).slice(0, 3)}`;
};

export const weekdayOf = (key: DayKey): number => dateOfKey(key).getDay();

/** «2 to 22 October», «30 October to 3 November», «21 December 2024 to 8 January 2025». */
export const daySpan = (from: DayKey, to: DayKey, today: Date): string => {
  if (from === to) return dayMonth(from, today);
  const a = dateOfKey(from);
  const b = dateOfKey(to);
  const sameYear = a.getFullYear() === b.getFullYear();
  if (sameYear && a.getMonth() === b.getMonth()) {
    return `${a.getDate()} to ${b.getDate()} ${MONTHS[b.getMonth()]}${yearTail(b, today)}`;
  }
  return `${a.getDate()} ${MONTHS[a.getMonth()]}${sameYear ? '' : ` ${a.getFullYear()}`} to ${b.getDate()} ${MONTHS[b.getMonth()]}${sameYear ? yearTail(b, today) : ` ${b.getFullYear()}`}`;
};

/** «A, B and C». */
export const listAnd = (items: readonly string[]): string =>
  items.length < 2
    ? (items[0] ?? '')
    : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

/** «at 18:00», «at 18:00 and 18:20», o «from 18:00 to 20:10» con más de tres. */
export const timesPhrase = (times: readonly number[], timeFormat: TimeFormat): string => {
  if (times.length === 0) return '';
  if (times.length <= 3) {
    return `at ${listAnd(times.map((ms) => clockOf(ms, timeFormat)))}`;
  }
  return `from ${clockOf(times[0] as number, timeFormat)} to ${clockOf(times[times.length - 1] as number, timeFormat)}`;
};

/** «And three starts of under two minutes, at 18:00, 18:05 and 18:30.» */
export const blipsSentence = (starts: readonly number[], timeFormat: TimeFormat): string => {
  const count = starts.length;
  const what = count === 1 ? 'one start' : `${numberWord(count)} starts`;
  const when =
    count <= 3
      ? `, ${timesPhrase(
          [...starts].sort((a, b) => a - b),
          timeFormat,
        )}`
      : '';
  return `And ${what} of under two minutes${when}.`;
};

/** «Monday», en plural para la frase de la semana: «Mondays». */
export const weekdayName = (weekday: number): string => WEEKDAYS[weekday] as string;

/** El nombre de un mes (0-11). */
export const monthName = (month: number): string => MONTHS[month] as string;

/** Las cifras del marcador: «340h 49m», «190», «13d». */
export const hoursFigure = (seconds: number): string => houseDuration(seconds);
export const countFigure = (value: number): string => String(Math.round(value));
export const daysFigure = (value: number): string => `${Math.round(value)}d`;
