import { formatHours } from '../../../format';
import type { DhDatePrecision, DhPlaythrough, DhSession, DhStateEvent, DhStateType } from './types';

// PIEZAS COMUNES de los cálculos D-H: muestra mínima, frases con plantilla,
// formato en inglés, estadística básica, reloj con zona y estado de partida.

// ── Muestra ────────────────────────────────────────────────────────────────

// Lo que cada tarjeta sabe de su muestra. Si `enough` es false, la UI se
// reduce a UNA línea (la frase de «faltan N»), nunca a un cero como titular.
export interface DhSample {
  n: number;
  min: number;
  enough: boolean;
  // Cuántos faltan para llegar al mínimo (0 si ya llega).
  missing: number;
}

export const sampleOf = (n: number, min: number): DhSample => ({
  n,
  min,
  enough: n >= min,
  missing: Math.max(0, min - n),
});

// ── Frases ─────────────────────────────────────────────────────────────────

// Frase de conclusión determinista: plantilla en inglés con huecos `{clave}`,
// los valores ya formateados y el texto resultante. Sin IA.
export interface DhSentence {
  template: string;
  values: Record<string, string>;
  text: string;
}

export const fillTemplate = (template: string, values: Record<string, string>): string =>
  template.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole);

export const sentence = (template: string, values: Record<string, string> = {}): DhSentence => ({
  template,
  values,
  text: fillTemplate(template, values),
});

// La línea única de una tarjeta sin muestra suficiente.
export const notEnoughSentence = (sample: DhSample, singular: string, plural: string): DhSentence =>
  sentence('Needs {missing} more {unit} to show this.', {
    missing: String(sample.missing),
    unit: sample.missing === 1 ? singular : plural,
  });

// ── Formato (inglés, determinista) ─────────────────────────────────────────

const round = (value: number, digits: number): number => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

export const fmtNumber = (value: number, digits = 0): string =>
  round(value, digits).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  });

export const fmtMoney = (value: number, currency = 'EUR'): string => {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: Math.abs(value) < 100 ? 2 : 0,
      maximumFractionDigits: Math.abs(value) < 100 ? 2 : 0,
    }).format(value);
  } catch {
    return `${fmtNumber(value, 2)} ${currency}`;
  }
};

// 0.4134 → "41%".
export const fmtPercent = (share: number, digits = 0): string =>
  `${fmtNumber(share * 100, digits)}%`;

// Horas, con la regla de toda la pantalla Stats (`kit/format.ts`
// `formatHoursCompact`): con minutos por debajo de 10 h ("45m", "1h 5m",
// "2h"), enteras y con miles por encima ("312h", "1,204h").
export const fmtHours = (hours: number): string =>
  hours >= 10
    ? `${fmtNumber(hours)}h`
    : // Por debajo de una hora, solo los minutos: «30m», no «0h 30m».
      formatHours(hours).replace(/^0h (?=\d)/, '');

export const fmtDuration = (seconds: number): string => fmtHours(seconds / 3600);

export const pluralize = (count: number, singular: string, plural: string): string =>
  `${fmtNumber(count)} ${count === 1 ? singular : plural}`;

const MONTHS = [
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
export const MONTH_NAMES: readonly string[] = MONTHS;
export const MONTH_SHORT: readonly string[] = MONTHS.map((name) => name.slice(0, 3));

// "Jan 12, 2027" a partir de una clave de día 'YYYY-MM-DD'.
export const fmtDayKey = (dayKey: string): string => {
  const [year, month, day] = dayKey.split('-').map(Number);
  return `${MONTH_SHORT[month - 1]} ${day}, ${year}`;
};

// ── Estadística ────────────────────────────────────────────────────────────

export const sum = (values: readonly number[]): number => {
  let total = 0;
  for (const value of values) total += value;
  return total;
};

export const median = (values: readonly number[]): number | null => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

export const mean = (values: readonly number[]): number | null =>
  values.length === 0 ? null : sum(values) / values.length;

// Desviación típica muestral (n − 1). null con menos de 2 valores.
export const stdDev = (values: readonly number[]): number | null => {
  if (values.length < 2) return null;
  const avg = sum(values) / values.length;
  let squares = 0;
  for (const value of values) squares += (value - avg) ** 2;
  return Math.sqrt(squares / (values.length - 1));
};

// Divide sin dar nunca Infinity ni NaN: sin denominador no hay cociente.
export const safeRatio = (numerator: number, denominator: number): number | null =>
  denominator > 0 && Number.isFinite(numerator) ? numerator / denominator : null;

// ── Reloj con zona ─────────────────────────────────────────────────────────

export interface LocalParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number; // 0-23
  minute: number;
  // 0 = lunes … 6 = domingo.
  weekday: number;
}

const formatters = new Map<string, Intl.DateTimeFormat | null>();

const formatterFor = (timeZone: string): Intl.DateTimeFormat | null => {
  const cached = formatters.get(timeZone);
  if (cached !== undefined) return cached;
  let formatter: Intl.DateTimeFormat | null;
  try {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      calendar: 'gregory',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      hourCycle: 'h23',
    });
  } catch {
    formatter = null;
  }
  formatters.set(timeZone, formatter);
  return formatter;
};

const weekdayOf = (year: number, month: number, day: number): number =>
  (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;

// Las piezas de un instante en el reloj del que mira. Sin zona (o con una
// zona inválida) se usa el reloj del proceso, como `yearOf`.
export const localParts = (date: Date, timeZone?: string | null): LocalParts => {
  const formatter = timeZone ? formatterFor(timeZone) : null;
  if (formatter) {
    const parts: Record<string, number> = {};
    for (const piece of formatter.formatToParts(date)) {
      if (piece.type !== 'literal') parts[piece.type] = Number(piece.value);
    }
    const year = parts.year;
    const month = parts.month;
    const day = parts.day;
    if (Number.isFinite(year) && Number.isFinite(month) && Number.isFinite(day)) {
      return {
        year,
        month,
        day,
        hour: parts.hour % 24,
        minute: parts.minute,
        weekday: weekdayOf(year, month, day),
      };
    }
  }
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
    hour: date.getHours(),
    minute: date.getMinutes(),
    weekday: (date.getDay() + 6) % 7,
  };
};

const pad = (value: number): string => String(value).padStart(2, '0');

const DAY_EDGE_HOUR = 6;

export const dayKeyOf = (date: Date, timeZone?: string | null): string => {
  const parts = localParts(date, timeZone);
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
};

export const monthKeyOf = (date: Date, timeZone?: string | null): string => {
  const parts = localParts(date, timeZone);
  return `${parts.year}-${pad(parts.month)}`;
};

// Número de día absoluto (días desde 1970-01-01) de una clave de día: sirve
// para restar fechas de calendario sin que el cambio de hora reste una hora.
export const dayNumberOfKey = (dayKey: string): number => {
  const [year, month, day] = dayKey.split('-').map(Number);
  return Math.round(Date.UTC(year, month - 1, day) / 86_400_000);
};

export const dayKeyOfNumber = (dayNumber: number): string => {
  const date = new Date(dayNumber * 86_400_000);
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
};

// EL DÍA DE JUEGO en el reloj del que mira (de 06:00 a 06:00, la regla de
// `shared/playDay`): una sesión a las 02:00 es de la noche anterior. Para el
// tiempo jugado; las fechas de calendario siguen con `dayKeyOf`.
export const playDayKeyOf = (date: Date, timeZone?: string | null): string => {
  const parts = localParts(date, timeZone);
  const key = `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
  return parts.hour < DAY_EDGE_HOUR ? dayKeyOfNumber(dayNumberOfKey(key) - 1) : key;
};

/** El año de juego de un instante de sesión, en el reloj del que mira. */
export const playYearOfKey = (date: Date, timeZone?: string | null): number =>
  Number(playDayKeyOf(date, timeZone).slice(0, 4));

/** El año de una sesión: el de juego si es medida; si es manual antigua (fecha gruesa), su fecha. */
export const sessionYearOf = (
  session: { startedAt: Date; measured: boolean },
  timeZone?: string | null,
): number =>
  session.measured
    ? playYearOfKey(session.startedAt, timeZone)
    : localParts(session.startedAt, timeZone).year;

// Lunes de la semana de un día (clave 'YYYY-MM-DD').
export const weekKeyOf = (dayKey: string): string => {
  const number = dayNumberOfKey(dayKey);
  const weekday = (new Date(number * 86_400_000).getUTCDay() + 6) % 7;
  return dayKeyOfNumber(number - weekday);
};

// Mes siguiente de una clave 'YYYY-MM'.
export const nextMonthKey = (monthKey: string): string => {
  const [year, month] = monthKey.split('-').map(Number);
  return month === 12 ? `${year + 1}-01` : `${year}-${pad(month + 1)}`;
};

// Días de calendario entre dos instantes, en el reloj del que mira.
export const calendarDaysBetween = (from: Date, to: Date, timeZone?: string | null): number =>
  dayNumberOfKey(dayKeyOf(to, timeZone)) - dayNumberOfKey(dayKeyOf(from, timeZone));

// ¿Sirve esta fecha para medir una duración? Solo con día u hora.
export const isDurationPrecision = (precision: DhDatePrecision | undefined): boolean =>
  precision === undefined || precision === 'day' || precision === 'datetime';

// ¿Sirve para situarla en un mes? Día, hora o mes.
export const isMonthPrecision = (precision: DhDatePrecision | undefined): boolean =>
  isDurationPrecision(precision) || precision === 'month';

// ¿Sirve para situarla en un año? Todo menos `unknown`.
export const isYearPrecision = (precision: DhDatePrecision | undefined): boolean =>
  precision !== 'unknown';

// ── Estado de una partida ──────────────────────────────────────────────────

export type DhRealState = Exclude<DhStateType, 'plan_to_play'>;

// Eventos REALES (sin `plan_to_play`) en orden cronológico estable.
export const realEvents = (events: readonly DhStateEvent[]): DhStateEvent[] =>
  events
    .map((event, index) => ({ event, index }))
    .filter(({ event }) => event.type !== 'plan_to_play')
    .sort(
      (a, b) => a.event.occurredAt.getTime() - b.event.occurredAt.getTime() || a.index - b.index,
    )
    .map(({ event }) => event);

// Último estado real de la partida (aunque su fecha sea `unknown`: el estado
// actual se sabe aunque no se sepa cuándo cambió).
export const currentState = (playthrough: Pick<DhPlaythrough, 'events'>): DhRealState | null => {
  const events = realEvents(playthrough.events);
  const last = events[events.length - 1];
  return last ? (last.type as DhRealState) : null;
};

// Primer evento de un tipo con una precisión aceptable.
export const firstEventOf = (
  playthrough: Pick<DhPlaythrough, 'events'>,
  type: DhRealState,
  accept: (precision: DhDatePrecision) => boolean,
): DhStateEvent | null =>
  realEvents(playthrough.events).find((event) => event.type === type && accept(event.precision)) ??
  null;

export const lastEventOf = (
  playthrough: Pick<DhPlaythrough, 'events'>,
  type: DhRealState,
  accept: (precision: DhDatePrecision) => boolean,
): DhStateEvent | null => {
  const matches = realEvents(playthrough.events).filter(
    (event) => event.type === type && accept(event.precision),
  );
  return matches[matches.length - 1] ?? null;
};

export const totalHoursOf = (
  playthrough: Pick<DhPlaythrough, 'measuredHours' | 'manualHours'>,
): number => Math.max(0, playthrough.measuredHours) + Math.max(0, playthrough.manualHours);

// Horas por juego sumando sus partidas (medidas + manuales, por separado).
export interface DhGameHours {
  gameId: string;
  title: string;
  measuredHours: number;
  manualHours: number;
  totalHours: number;
  endless: boolean;
  playthroughIds: string[];
}

export const hoursByGame = (playthroughs: readonly DhPlaythrough[]): Map<string, DhGameHours> => {
  const byGame = new Map<string, DhGameHours>();
  for (const playthrough of playthroughs) {
    const entry = byGame.get(playthrough.gameId) ?? {
      gameId: playthrough.gameId,
      title: playthrough.title,
      measuredHours: 0,
      manualHours: 0,
      totalHours: 0,
      endless: false,
      playthroughIds: [],
    };
    entry.measuredHours += Math.max(0, playthrough.measuredHours);
    entry.manualHours += Math.max(0, playthrough.manualHours);
    entry.totalHours = entry.measuredHours + entry.manualHours;
    entry.endless = entry.endless || playthrough.endless;
    entry.playthroughIds.push(playthrough.id);
    byGame.set(playthrough.gameId, entry);
  }
  return byGame;
};

// Sesiones que valen para lo horario y lo diario: medidas y cerradas.
export const timedSessions = (sessions: readonly DhSession[]): DhSession[] =>
  sessions.filter(
    (session) => session.measured && session.durationSec !== null && session.durationSec > 0,
  );

// Ordena de mayor a menor por un valor y desempata por una clave de texto,
// para que dos ejecuciones den siempre el mismo orden.
export const byDesc =
  <T>(value: (item: T) => number, tie: (item: T) => string) =>
  (a: T, b: T): number =>
    value(b) - value(a) || tie(a).localeCompare(tie(b));
