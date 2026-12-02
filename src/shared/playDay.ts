// EL DÍA DE JUEGO: una sola regla para colocar el tiempo jugado en un día.
//
// Un día de juego va de 06:00 a 06:00 hora local: una noche que pasa de
// medianoche se queda en el día en que empezó. La pestaña Sessions la estrenó
// (el edificio: un piso es un día) y la decisión del dueño es que valga en
// TODAS partes donde una sesión se coloca en un día, una semana, un mes o un
// año: Stats (mapas, rachas, récords, meses del Journey), la Home, la ficha de
// un juego, el móvil y el main. Así una partida del 31 de diciembre a las
// 02:00 es de diciembre y de ese año en todas las pantallas a la vez.
//
// LO QUE NO CAMBIA: las fechas de calendario que eligió el usuario (salida,
// compras, cambios de estado, logros, notas) siguen yendo por su medianoche.
// Y una sesión que solo tiene el día, el mes o el año (`datePrecision` distinta
// de 'datetime', o las manuales antiguas) va por su fecha: se guarda a
// medianoche y la regla de las 06:00 la llevaría al día anterior.
//
// Las horas se leen en reloj de pared: en un cambio de hora el día sigue
// empezando a las 06:00 locales.

/** La hora a la que empieza cada día de juego. */
export const DAY_EDGE_HOUR = 6;

const MS_DAY = 86_400_000;

type Instant = Date | number;

const toDate = (at: Instant): Date => (typeof at === 'number' ? new Date(at) : at);

/** El día de calendario desplazado `days` (a medianoche local, DST incluido). */
const shiftDays = (date: Date, days: number): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/**
 * El día de juego de un instante: la medianoche local del día al que pertenece
 * (antes de las 06:00 cuenta el día anterior). Sus getters (`getFullYear`,
 * `getMonth`, `getDate`, `getDay`) dan el año, el mes y el día de la semana de
 * juego.
 */
export const playDayOf = (at: Instant): Date => {
  const date = toDate(at);
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return date.getHours() < DAY_EDGE_HOUR ? shiftDays(day, -1) : day;
};

/** `playDayOf` en ms: la clave de día de juego (medianoche local). */
export const playDayMsOf = (at: Instant): number => playDayOf(at).getTime();

/** El año de juego de un instante. */
export const playYearOf = (at: Instant): number => playDayOf(at).getFullYear();

/** El mes de juego como `año * 12 + mes (0-11)`, igual que `dateMath.monthKey`. */
export const playMonthKeyOf = (at: Instant): number => {
  const day = playDayOf(at);
  return day.getFullYear() * 12 + day.getMonth();
};

/** Día de la semana de juego, lunes = 0 … domingo = 6. */
export const playWeekdayMonOf = (at: Instant): number => (playDayOf(at).getDay() + 6) % 7;

/** El lunes (medianoche local) de la semana de juego de un instante. */
export const playWeekStartOf = (at: Instant): Date => {
  const day = playDayOf(at);
  return shiftDays(day, -((day.getDay() + 6) % 7));
};

/** Las 06:00 (reloj de pared) del día de calendario de `day`: donde empieza su día de juego. */
export const playDayStartOf = (day: Date): Date =>
  new Date(day.getFullYear(), day.getMonth(), day.getDate(), DAY_EDGE_HOUR);

/** Días de juego de `from` a `to` (to − from), sin que un cambio de hora lo tuerza. */
export const playDaysBetween = (from: Instant, to: Instant): number => {
  const a = playDayOf(from);
  const b = playDayOf(to);
  return Math.round(
    (Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) -
      Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) /
      MS_DAY,
  );
};

/** ¿Lleva esta sesión hora? Solo entonces aplica la regla de las 06:00. */
export type SessionDateLike = {
  startedAt: Instant;
  /** 'datetime' | 'day' | 'month' | 'year'. Sin ella decide `isManual`. */
  datePrecision?: string | null;
  isManual?: boolean;
};

const isTimedSession = (session: SessionDateLike): boolean =>
  session.datePrecision != null ? session.datePrecision === 'datetime' : session.isManual !== true;

/**
 * El día de una SESIÓN: el de juego si lleva hora; si solo lleva el día, el mes
 * o el año (o es manual antigua), su fecha de calendario.
 */
export const sessionDayOf = (session: SessionDateLike): Date => {
  if (isTimedSession(session)) return playDayOf(session.startedAt);
  const date = toDate(session.startedAt);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
};

export const sessionDayMsOf = (session: SessionDateLike): number => sessionDayOf(session).getTime();

export const sessionYearOf = (session: SessionDateLike): number =>
  sessionDayOf(session).getFullYear();

export const sessionMonthKeyOf = (session: SessionDateLike): number => {
  const day = sessionDayOf(session);
  return day.getFullYear() * 12 + day.getMonth();
};

/**
 * El día de un «Last played» que llega SIN su fila (`lastPlayedAt` de la
 * biblioteca, `shared/lastPlayedAt.ts`): el fin de la última sesión o la fecha
 * propia del último evento, lo más reciente. No se sabe cuál de las dos fue,
 * pero sí si lleva hora: lo que solo tiene día (un evento con precisión de
 * día, mes o año, una sesión manual sin hora) se guarda a medianoche local en
 * punto y va por su fecha, como `sessionDayOf`; un instante con hora (una
 * sesión medida, un cambio de estado hecho en ese momento) va por su día de
 * juego. Así el fin de una sentada a las 03:07 del miércoles es del martes.
 */
export const lastPlayedDayOf = (at: Instant): Date => {
  const date = toDate(at);
  const atMidnight =
    date.getHours() === 0 &&
    date.getMinutes() === 0 &&
    date.getSeconds() === 0 &&
    date.getMilliseconds() === 0;
  return atMidnight
    ? new Date(date.getFullYear(), date.getMonth(), date.getDate())
    : playDayOf(date);
};

/**
 * Corta [start, end) por días de juego (de 06:00 a 06:00 locales). Cada trozo
 * lleva la medianoche de su día de juego y lo que dura en ms. Una noche de
 * 23:00 a 02:00 es un trozo; una de 05:00 a 07:00, dos.
 */
export const splitByPlayDay = (start: number, end: number): { day: number; ms: number }[] => {
  const chunks: { day: number; ms: number }[] = [];
  let cursor = start;
  while (cursor < end) {
    const day = playDayOf(cursor);
    const next = playDayStartOf(shiftDays(day, 1)).getTime();
    // Un día de juego nunca dura más de 25 h, aunque el cambio de hora líe
    // el reloj de pared.
    const boundary = next > cursor ? next : cursor + MS_DAY;
    const stop = Math.min(boundary, end);
    chunks.push({ day: day.getTime(), ms: stop - cursor });
    cursor = stop;
  }
  return chunks;
};

// ── En el reloj de otro (el hub no tiene zona) ─────────────────────────────

const zonedFormatters = new Map<string, Intl.DateTimeFormat | null>();

const zonedFormatter = (timeZone: string): Intl.DateTimeFormat | null => {
  const cached = zonedFormatters.get(timeZone);
  if (cached !== undefined) return cached;
  let formatter: Intl.DateTimeFormat | null;
  try {
    // Locale y calendario fijos: se extraen números, no se formatea nada.
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      calendar: 'gregory',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      hourCycle: 'h23',
    });
  } catch {
    formatter = null;
  }
  zonedFormatters.set(timeZone, formatter);
  return formatter;
};

/**
 * El año de juego de un instante en la zona `timeZone` (sin ella, la del
 * proceso): las 02:00 del 1 de enero son aún del año anterior. Lo usan el
 * resumen del móvil y su clave de caché en el hub, que leen el año en el
 * reloj de quien mira.
 */
export const playYearIn = (at: Instant, timeZone?: string | null): number => {
  const date = toDate(at);
  const formatter = timeZone ? zonedFormatter(timeZone) : null;
  if (!formatter) return playYearOf(date);
  const parts: Record<string, number> = {};
  for (const piece of formatter.formatToParts(date)) {
    if (piece.type !== 'literal') parts[piece.type] = Number(piece.value);
  }
  const { year, month, day, hour } = parts;
  if (![year, month, day, hour].every(Number.isFinite)) return playYearOf(date);
  return month === 1 && day === 1 && (hour as number) % 24 < DAY_EDGE_HOUR
    ? (year as number) - 1
    : (year as number);
};

const wallFormatters = new Map<string, Intl.DateTimeFormat | null>();

const wallFormatter = (timeZone: string): Intl.DateTimeFormat | null => {
  const cached = wallFormatters.get(timeZone);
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
      second: 'numeric',
      hourCycle: 'h23',
    });
  } catch {
    formatter = null;
  }
  wallFormatters.set(timeZone, formatter);
  return formatter;
};

/**
 * El reloj de pared de `at` en `timeZone`, como una fecha LOCAL de este proceso
 * con esa misma hora: sus getters (`getFullYear`, `getDate`, `getHours`…) dan lo
 * que vería quien está en esa zona. Así las reglas escritas con getters locales
 * (`playDayOf`, `sessionDayOf`, los grupos de Sesiones) valen tal cual en el
 * hub, que no tiene zona. Sin zona (o con una desconocida), `at` sin tocar.
 */
export const wallClockIn = (at: Instant, timeZone?: string | null): Date => {
  const date = toDate(at);
  const formatter = timeZone ? wallFormatter(timeZone) : null;
  if (!formatter) return date;
  const parts: Record<string, number> = {};
  for (const piece of formatter.formatToParts(date)) {
    if (piece.type !== 'literal') parts[piece.type] = Number(piece.value);
  }
  const { year, month, day, hour, minute, second } = parts;
  if (![year, month, day, hour, minute, second].every(Number.isFinite)) return date;
  return new Date(
    year as number,
    (month as number) - 1,
    day as number,
    (hour as number) % 24,
    minute as number,
    second as number,
    date.getMilliseconds(),
  );
};

/** El año de una sesión en la zona de quien mira: de juego si lleva hora, su fecha si no. */
export const sessionYearIn = (session: SessionDateLike, timeZone?: string | null): number => {
  if (!timeZone) return sessionYearOf(session);
  if (isTimedSession(session)) return playYearIn(session.startedAt, timeZone);
  const formatter = zonedFormatter(timeZone);
  const year = formatter
    ?.formatToParts(toDate(session.startedAt))
    .find((piece) => piece.type === 'year')?.value;
  return Number.isFinite(Number(year)) ? Number(year) : sessionYearOf(session);
};
