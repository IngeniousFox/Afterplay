import type { TimeFormat } from '../../../../../shared/dateTypes';
import type { DayKey } from './towerTime';
import { dateOfKey } from './towerTime';
import { formatDayMonthYear, formatDuration, formatTime } from '../../../../../shared/format';
import { NO_SIGNAL_AFTER_MS } from '../../../../../shared/liveSession';
import { sessionClockSpan } from '../../../../../shared/sessionClock';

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
// La regla vive en shared/sessionClock.ts (sessionClockSpan, REL-H3), la misma de la
// ficha, el modo TV, el overlay y el móvil.
export const clockSpan = (start: number, end: number, timeFormat: TimeFormat): string =>
  sessionClockSpan(new Date(start), new Date(end), timeFormat);

/** «at 10:00» si fue hoy (de calendario); si no, «on 10 Dec 2026 at 10:00». */
export const lastSeenWhen = (at: number, now: number, timeFormat: TimeFormat): string => {
  const date = new Date(at);
  const today = new Date(now);
  const sameDay =
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate();
  return sameDay
    ? `at ${clockOf(at, timeFormat)}`
    : `on ${formatDayMonthYear(date)} at ${clockOf(at, timeFormat)}`;
};

/**
 * Una sesión abierta en OTRO dispositivo (P3-H2): con señal fresca, «Playing
 * on PC-A now, since 18:01»; sin señal (`shared/liveSession`, más de 3 min),
 * «Still open on PC-A, last seen at 18:40», que es hasta donde cuenta.
 * `lastSeen` es el fin de su luz (su última señal).
 */
export const remoteOpenWords = (
  deviceName: string,
  start: number,
  lastSeen: number,
  now: number,
  timeFormat: TimeFormat,
): string =>
  now - lastSeen > NO_SIGNAL_AFTER_MS
    ? `Still open on ${deviceName}, last seen ${lastSeenWhen(lastSeen, now, timeFormat)}`
    : `Playing on ${deviceName} now, since ${clockOf(start, timeFormat)}`;

/**
 * Lo que dice el tooltip de una luz, en el edificio y en la ficha: en marcha
 * aquí, «Playing now, since 18:01»; abierta en otro PC, `remoteOpenWords` y lo
 * que cuenta; cerrada, «18:01 to 20:10, 2h 9m».
 */
export const lightWhen = (
  light: { start: number; end: number; seconds: number; live: boolean; remote: boolean },
  deviceName: string,
  now: number,
  timeFormat: TimeFormat,
): string => {
  if (!light.live) {
    return `${clockSpan(light.start, light.end, timeFormat)}, ${longDuration(light.seconds)}`;
  }
  if (light.remote) {
    return `${remoteOpenWords(deviceName, light.start, light.end, now, timeFormat)}, ${longDuration(light.seconds)}`;
  }
  return `Playing now, since ${clockOf(light.start, timeFormat)}`;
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

/** Lo de emulador que aún no tiene juego, con las palabras de la bandeja. */
const NOT_LINKED = 'not linked to a game yet';

/**
 * Lo que va dentro de «Played» sin ser una sesión de un juego (P3-H3, P3-H4):
 * «incl. 150h logged by hand and 45m not linked to a game yet», o nada. Y lo
 * de una sesión aún abierta, que Stats no cuenta hasta que se cierra: «12m
 * still being timed».
 */
export const playedDetail = (facts: {
  handSeconds: number;
  pendingSeconds: number;
  liveSeconds?: number;
}): string | undefined => {
  const parts: string[] = [];
  if (facts.handSeconds > 0) parts.push(`${roundHours(facts.handSeconds)} logged by hand`);
  if (facts.pendingSeconds > 0) parts.push(`${roundHours(facts.pendingSeconds)} ${NOT_LINKED}`);
  if ((facts.liveSeconds ?? 0) >= 60) {
    parts.push(`${roundHours(facts.liveSeconds as number)} still being timed`);
  }
  return parts.length > 0 ? `incl. ${listAnd(parts)}` : undefined;
};

/**
 * La cornisa de un mes (P3-H3, P3-H4): lo jugado en sesiones, como el mes de
 * Stats, con lo de emulador sin juego dicho dentro y las horas apuntadas a mano
 * con un día del mes dichas aparte («71h 53m across 31 days; plus 150h logged
 * by hand»).
 */
export const monthFigureLine = (month: {
  seconds: number;
  litDays: number;
  handSeconds: number;
  pendingSeconds: number;
}): string => {
  let line =
    month.litDays === 0
      ? 'No lights'
      : `${roundHours(month.seconds)} across ${plural(month.litDays, 'day')}`;
  if (month.litDays > 0 && month.pendingSeconds > 0) {
    line += `, incl. ${roundHours(month.pendingSeconds)} ${NOT_LINKED}`;
  }
  if (month.handSeconds > 0) line += `; plus ${roundHours(month.handSeconds)} logged by hand`;
  return line;
};

/** Las cifras del marcador: «340h 49m», «190», «13d». */
export const hoursFigure = (seconds: number): string => houseDuration(seconds);
export const countFigure = (value: number): string => String(Math.round(value));
export const daysFigure = (value: number): string => `${Math.round(value)}d`;
