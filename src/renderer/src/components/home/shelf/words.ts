import {
  weeksAtPace,
  type FinishOdds,
  type ShelfLive,
  type ShelfPace,
} from '../../../../../shared/domain/home/shelf';
import { formatHours } from '../../../lib/format';
import {
  placesInMonth,
  placesOnDay,
  type StateEventDatePrecision,
  type TimeFormat,
} from '../../../../../shared/dateTypes';
import { formatDayMonthYear, formatMonthYear } from '../../../../../shared/format';
import { remoteOpenOf } from '../../../../../shared/liveSession';

/**
 * Un juego abierto en OTRO dispositivo, con la frase de todas partes
 * (SYN-H10): «Playing on PC-A now, since 18:01» con señal fresca y «Still open
 * on PC-A, last seen at 18:40» sin ella. Null si es de este PC.
 */
export const remoteLiveWords = (
  live: ShelfLive,
  now: number,
  timeFormat: TimeFormat,
): string | null =>
  live.remote
    ? remoteOpenOf(
        {
          startedAt: new Date(live.since),
          lastHeartbeatAt:
            live.lastSignal === undefined || live.lastSignal === null
              ? null
              : new Date(live.lastSignal),
        },
        live.deviceName ?? 'another device',
        now,
        timeFormat,
      ).words
    : null;

// LAS PALABRAS DE LA ESTANTERÍA. Puras (sin React), para que las frases de la
// maqueta se puedan probar: horas en «1h 33m», cuánto tarda algo en tus
// unidades (tardes si es corto, semanas a tu ritmo si no) y la frase de la
// probabilidad de la caja. Todo en inglés, como la UI.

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
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
  'twenty',
];
const ORDINALS = [
  'first',
  'second',
  'third',
  'fourth',
  'fifth',
  'sixth',
  'seventh',
  'eighth',
  'ninth',
  'tenth',
];

/** «three», «fourteen»; a partir de veinte, la cifra. */
export const num = (n: number): string => WORDS[n] ?? String(n);
/** «first»… con palabra hasta donde llega la lista; después «21st», «22nd», «23rd», «24th». */
export const ordinal = (n: number): string => {
  const word = ORDINALS[n - 1];
  if (word) return word;
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${suffix}`;
};
export const cap = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
export const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

/** «1h 33m», «40m», «12h»: la duración de la casa (shared/format). */
export const hm = (hours: number): string => formatHours(hours);

/** «an hour», «68 hours». */
export const hoursWord = (hours: number): string =>
  hours < 1.5 ? 'an hour' : `${Math.round(hours)} hours`;

/** «1 hour», «28 hours»: una duración habitual (HowLongToBeat). */
export const usualWord = (hours: number): string => {
  const rounded = Math.max(1, Math.round(hours));
  return rounded === 1 ? '1 hour' : `${rounded} hours`;
};

/** «13 November». */
export const dayMonth = (at: number): string =>
  new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
/**
 * When a playthrough was finished, saying only what its date says (decision
 * of 2026-12-02): «on 13 November», «in November 2024», «in 2024».
 */
export const finishedWhen = (at: number, precision: StateEventDatePrecision): string =>
  placesOnDay(precision)
    ? `on ${dayMonth(at)}`
    : placesInMonth(precision)
      ? `in ${formatMonthYear(new Date(at))}`
      : `in ${new Date(at).getFullYear()}`;
/**
 * A finish dated after today (P3-H12: a «Beaten» typed for 2030), said as it
 * was typed, with its year, and why it is on this year's shelf: «on 1 Jan
 * 2030, as it was typed: a date still to come, so it stands with 2026».
 */
export const futureFinishWhen = (
  at: number,
  precision: StateEventDatePrecision,
  year: number,
): string => {
  const date = new Date(at);
  const said = placesOnDay(precision)
    ? `on ${formatDayMonthYear(date)}`
    : placesInMonth(precision)
      ? `in ${formatMonthYear(date)}`
      : `in ${date.getFullYear()}`;
  return `${said}, as it was typed: a date still to come, so it stands with ${year}`;
};
/** «Friday 13 November». */
export const weekdayDayMonth = (at: number): string =>
  `${new Date(at).toLocaleDateString('en-GB', { weekday: 'long' })} ${dayMonth(at)}`;
/** «16 Nov». */
export const shortDay = (at: number): string =>
  new Date(at)
    .toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
    .replace('Sept', 'Sep');
/** «13 November», o «13 November 2025» si no es de este año. */
export const dayMaybeYear = (at: number, now: number): string =>
  new Date(at).getFullYear() === new Date(now).getFullYear()
    ? dayMonth(at)
    : `${dayMonth(at)} ${new Date(at).getFullYear()}`;
/** «1 day», «today». */
export const daysWord = (days: number): string =>
  days <= 0 ? 'today' : days === 1 ? '1 day' : `${days} days`;
/** «today», «yesterday», «12 days ago». */
export const daysAgo = (days: number): string =>
  days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;

// ── El camino a casa (la balda de abajo) ────────────────────────────────────

/** La etiqueta de un paquete llegado: «out today», «out 1 day», «out 11 days». */
export const outWord = (days: number): string =>
  days <= 0 ? 'out today' : `out ${daysWord(days)}`;
/** La de un encargo: «tomorrow», «in 25 days». */
export const inDays = (days: number): string => (days <= 1 ? 'tomorrow' : `in ${days} days`);
/**
 * Tus horas para un paquete, redondeadas a la hora y con la duración de la
 * casa: «about 14h»; sin duración conocida, «not timed yet».
 */
export const aboutHours = (hours: number | null): string =>
  hours === null ? 'not timed yet' : `about ${hm(Math.max(1, Math.round(hours)))}`;
/**
 * El canto de la calle: «4 on their way, the next in 25 days»; con uno solo,
 * «1 on its way, in 25 days». Vacía, nada (la calle ya lo dice). Con más
 * encargos de los que caben en la calle (`total`, ORDER_MAX), lo dice:
 * «the nearest 4 of 7 on their way, the next in 6 days» (P2-H10).
 */
export const onOrderSub = (
  daysLeft: readonly number[],
  total: number = daysLeft.length,
): string | null => {
  if (daysLeft.length === 0) return null;
  const next = inDays(Math.min(...daysLeft));
  if (total > daysLeft.length) {
    return `the nearest ${daysLeft.length} of ${total} on their way, the next ${next}`;
  }
  return daysLeft.length === 1
    ? `1 on its way, ${next}`
    : `${daysLeft.length} on their way, the next ${next}`;
};
/**
 * La calle vacía dice qué va en ella (lectura de Home con 53 juegos): los del
 * Plan que salen en los próximos 90 días y no están en Up next. Los fijados
 * siguen en la pila como «not out yet»; antes, con dos así saliendo en 1 y 6
 * días, la calle decía solo «Nothing on its way.».
 */
export const ORDER_EMPTY =
  'Nothing on order. Plan games that come out in the next 90 days wait here; the ones in Up next stay on the pile.';
/** Sin acentos ni mayúsculas, para buscar por nombre («Ōkami» con «oka»). */
const folded = (text: string): string =>
  text.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase();

/**
 * Las de una lista cuyo nombre contiene lo escrito (P2-H9: el «+62» de las
 * manos y los infinitos sin enchufar llevan un campo para buscar). Vacío, todas.
 */
export const filterByTitle = <T extends { title: string }>(
  entries: readonly T[],
  query: string,
): T[] => {
  const needle = folded(query.trim());
  if (needle === '') return [...entries];
  return entries.filter((entry) => folded(entry.title).includes(needle));
};

/**
 * El canto de «In your hands» (P2-I1): los infinitos no van en las manos sino
 * enchufados, así que con alguno en Playing se dice, y la cuenta de Home cuadra
 * con la de Playing en Library: «66 on the go, plus 4 endless plugged in».
 */
export const handsSub = (hands: number, endlessPlaying: number): string =>
  endlessPlaying > 0
    ? `${num(hands)} on the go, plus ${num(endlessPlaying)} endless plugged in`
    : `${num(hands)} on the go`;

/** El canto del felpudo: «5 out, not on the pile yet». Vacío, nada. */
export const atDoorSub = (count: number): string | null =>
  count === 0 ? null : `${count} out, not on the pile yet`;

const evenings = (hours: number, eveningMin: number): number =>
  Math.max(1, Math.ceil((hours * 60) / eveningMin));

/** Lo que se dice cuando el ritmo da más de un año (`weeksAtPace`). */
export const OVER_A_YEAR = 'more than a year';

/**
 * Cuánto tarda algo en tus unidades: tardes si son cuatro o menos (con tu
 * tarde habitual), semanas a tu ritmo si no (y «more than a year» si pasa del
 * año). Sin un ritmo que valga (`weeksAtPace`, shared/domain/home/shelf.ts),
 * horas.
 */
export const span = (hours: number, pace: Pick<ShelfPace, 'eveningMin' | 'weekHours'>): string => {
  if (pace.eveningMin !== null) {
    const count = evenings(hours, pace.eveningMin);
    if (count <= 4) return `${num(count)} evening${count > 1 ? 's' : ''}`;
  }
  const weeks = weeksAtPace(hours, pace.weekHours);
  if (weeks === 'over-a-year') return OVER_A_YEAR;
  if (weeks !== null) return weeksWord(weeks);
  return `about ${hoursWord(hours)}`;
};

/**
 * `span` con su «about» delante cuando hace falta: «about six weeks», «about
 * two evenings», «about 68 hours», «more than a year» (que ya es un tope).
 */
export const aboutSpan = (
  hours: number,
  pace: Pick<ShelfPace, 'eveningMin' | 'weekHours'>,
): string => {
  const time = span(hours, pace);
  return time === OVER_A_YEAR || time.startsWith('about ') ? time : `about ${time}`;
};

/** «1 hour», «11 hours»: el ritmo de la semana. */
export const weekRateWord = (weekHours: number): string => {
  const rounded = Math.max(1, Math.round(weekHours));
  return rounded === 1 ? '1 hour' : `${rounded} hours`;
};

/** «a week», «six weeks», «six and a half weeks». */
export const weeksWord = (weeks: number): string => {
  const halves = Math.round(weeks * 2) / 2;
  if (halves <= 1) return 'a week';
  return Number.isInteger(halves)
    ? `${num(halves)} weeks`
    : `${num(Math.floor(halves))} and a half weeks`;
};

/** Para lo largo de verdad: «nine weeks», «seven months», «fourteen years». */
export const longWord = (weeks: number): string => {
  if (weeks < 9) return weeksWord(weeks);
  const months = Math.round(weeks / 4.345);
  if (months < 24) return `${num(months)} months`;
  return `${num(Math.round(weeks / 52.18))} years`;
};

/** Con tu ritmo: «about 68 hours for you»; sin él, «about 60 hours at the usual length». */
export const forYou = (hours: number, ratioKnown: boolean): string =>
  ratioKnown
    ? `about ${hoursWord(hours)} for you`
    : `about ${hoursWord(hours)} at the usual length`;

const REACH: Record<string, string> = {
  '1': 'all the way to the usual end',
  '0.75': 'three quarters of the way',
  '0.5': 'halfway',
  '0.25': 'a quarter of the way',
};

const bandWord = (from: number, to: number): string =>
  from <= 0
    ? `under ${to} hours`
    : Number.isFinite(to)
      ? `between ${from} and ${to} hours`
      : `over ${from} hours`;

/** La frase de la probabilidad, con los textos de la maqueta. */
export const oddsSentence = (odds: FinishOdds): string => {
  if (odds.kind === 'reach') {
    const how = REACH[String(odds.share)] ?? `${Math.round(odds.share * 100)}% of the way`;
    return odds.percent === 0
      ? `You took ${num(odds.started)} games ${how} and finished none of them.`
      : `You finish ${odds.percent}% of the games you take ${how}.`;
  }
  const band = bandWord(odds.from, odds.to);
  return odds.percent === 0
    ? `You started ${num(odds.started)} games ${band} and finished none of them.`
    : `You finish ${odds.percent}% of the games ${band} that you start.`;
};

/** «Train Goes Right and Frostrail», «A, B and C». */
export const listWords = (items: readonly string[]): string =>
  items.length < 2
    ? (items[0] ?? '')
    : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

/**
 * Lo que dice la línea de estado tras «Set it down»: QUÉ estado le quedó, que
 * no es el mismo para todos (shared/gameStatus.ts, `setDownStatus`). Un juego
 * con final se queda On Hold; un endless, que no tiene final que aparcar,
 * descansa.
 */
export const setDownSay = (title: string, status: 'on_hold' | 'resting'): string =>
  status === 'resting'
    ? `${title} is Resting. It has no ending to wait for, and it stays in your library.`
    : `${title} is On Hold. It leaves the shelf and stays in your library.`;
