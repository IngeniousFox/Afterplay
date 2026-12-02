import type {
  DatePrecision,
  EventDatePrecision,
  StateEventDatePrecision,
  TimeFormat,
} from './dateTypes';
import { sessionDayOf } from './playDay';

// Lo que se pinta en vez de una fecha cuando el evento no la tiene: 'unknown'
// es "no consta cuándo pasó" (un alta o una promoción sin fecha). La fecha que
// lleva la fila es solo un ancla para ordenar; enseñarla sería inventarla.
export const UNKNOWN_DATE_LABEL = 'Date unknown';

// "1 game" / "3 games" — usado en las cabeceras de las columnas de nav
// (Library/Sessions/Stats) y en la vista de Sesiones.
export const pluralize = (count: number, noun: string): string =>
  `${count} ${noun}${count === 1 ? '' : 's'}`;

// LA DURACIÓN DE LA CASA (§2.5), una sola para toda la app: «2h 30m», «45m»,
// «12h». Nunca «0h 6m», ni «2h 0m», ni «11h 04m», ni «2 h 30». Había copias
// a mano en el toast, la notificación de Windows, Home, la torre de sesiones,
// la ficha… y cada una se torcía a su manera (ARM-H4, H5).
//
//   · Nada (o negativo: un reloj corregido) es «0m».
//   · Menos de un minuto, pero algo, es «under 1m»: anunciar «1m» de una
//     sesión de 9 s es mentir, y «0m» se lee como un fallo (ARM-H5).
//   · Lo demás se redondea UNA vez a minutos y se parte en horas y minutos;
//     las horas llevan separador de millares («1,204h»).
export const UNDER_A_MINUTE = 'under 1m';

export const formatDuration = (rawSeconds: number): string => {
  // Al milisegundo: 60 s que llegan como horas (60 / 3600 · 3600) pueden ser
  // 59,999999 y no deben caer en «under 1m».
  const seconds = Math.round(rawSeconds * 1000) / 1000;
  if (!Number.isFinite(seconds) || seconds < 1) return '0m';
  if (seconds < 60) return UNDER_A_MINUTE;
  const totalMinutes = Math.round(seconds / 60);
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const hours = Math.floor(totalMinutes / 60).toLocaleString('en-GB');
  const minutes = totalMinutes % 60;
  return minutes ? `${hours}h ${minutes}m` : `${hours}h`;
};

// Lo mismo desde horas (los totales vienen en horas con decimales).
export const formatHours = (hours: number): string => formatDuration(hours * 3600);

// Mismo separador decimal que el placeholder "0.00" del campo de gasto —
// nunca coma, sin importar el locale del sistema — y con separador de miles,
// como el resto de cifras de la app («€1,001,072.48»; TRA-H5, DAT-54).
// 'en-US' fijo por lo mismo que formatInteger.
// Un importe negativo (una devolución) lleva el signo menos DELANTE del
// símbolo, con el menos tipográfico: «−€59.99», nunca «€-59.99» (V19-M2-1).
const MINUS = '−';
const twoDecimals = (amount: number): string =>
  amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const isNegativeAmount = (amount: number): boolean => amount < 0 && twoDecimals(-amount) !== '0.00';

export const formatMoney = (amount: number): string =>
  isNegativeAmount(amount) ? `${MINUS}€${twoDecimals(-amount)}` : `€${twoDecimals(Math.abs(amount) < 0.005 ? 0 : amount)}`;

// MONEY IN ITS OWN CURRENCY (P2-H5). Each spend row keeps the currency it was
// paid in and there are no exchange rates, so a total is a list of amounts,
// one per currency, and never a sum across them: «€9,120.40 + $861.74».
// Same shape as formatMoney (two decimals, en-US separators); the symbol comes
// from the currency code («$», «£», «CA$»), or the code itself if Intl does not
// know it.
export type MoneyAmount = { currency: string; amount: number };
/** Amounts per currency, most-used currency first; empty when nothing was spent. */
export type MoneyTotals = readonly MoneyAmount[];

export const formatMoneyIn = (amount: number, currency: string): string => {
  if (currency === 'EUR') return formatMoney(amount);
  if (isNegativeAmount(amount)) return `${MINUS}${formatMoneyIn(-amount, currency)}`;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
  }
};

/** «€9,120.40 + $861.74»; «€0.00» when there is nothing. */
export const formatMoneyTotals = (totals: MoneyTotals): string =>
  totals.length === 0
    ? formatMoney(0)
    : totals.map((total) => formatMoneyIn(total.amount, total.currency)).join(' + ');

// Un CONTEO grande en un hueco pequeño: "416K reviews" en vez de "415,946
// reviews". Nació de un recorte real — el tile de Steam de la RatingsCard
// mide 81px y la muestra de Hollow Knight (415.946 reseñas) se cortaba a la
// mitad, con lo que el número dejaba de decir nada. Redondear una MUESTRA no
// pierde nada: lo que informa de ella es el orden de magnitud, y el valor
// exacto sigue estando en el title al pasar el ratón.
//
// 'en-US' fijo, mismo motivo que las fechas de este archivo: el resto de la
// UI está en inglés sin i18n, y con el locale del sistema en español "415,946"
// salía como "415.946", que un lector inglés lee como un decimal.
//
// Cada tramo se elige por lo que se va a ESCRIBIR, no por el valor crudo, y
// esa es la corrección: mirando el valor crudo, 99.999 caía en el tramo del
// decimal y su redondeo lo sacaba de él — "100.0K" justo antes de que
// 100.000 dijera "100K". El mismo escalón un piso más arriba escribía
// "1000K" para 999.999 en vez de "1.0M". Los cortes de abajo son los valores
// a partir de los cuales el redondeo YA cambia de tramo (99,95 millares
// redondean a 100; 999,5 millares redondean a 1,0 millones).
export const formatCount = (value: number): string => {
  const thousands = value / 1000;
  if (thousands >= 999.5) return `${(value / 1_000_000).toFixed(1)}M`;
  if (thousands >= 99.95) return `${Math.round(thousands)}K`;
  if (value >= 10_000) return `${thousands.toFixed(1)}K`;
  return value.toLocaleString('en-US');
};

// UNA CIFRA ENTERA CON SUS MILES, la de toda la app: «1,055,210», «1,849».
// 'en-US' fijo por lo mismo que formatCount: un toLocaleString() sin locale
// escribía «1.055.210» con Windows en español y «1849» sin separador en otro
// sitio (PLN-H10). Para cuentas exactas; formatCount es para las que se
// redondean a «416K» en un hueco pequeño.
export const formatInteger = (value: number): string => Math.round(value).toLocaleString('en-US');

// 'en-US' fijo (mismo motivo que abajo) — hour12 es lo único que cambia
// según el ajuste de Settings (slider 12h/24h, 24h por defecto).
//
// Desktop supplies its preference; the PWA adapter deliberately uses 24h.
//
// «17:54» en 24 h y «5:54 PM» en 12 h: sin cero delante de la hora en 12 h
// (ARM-H19; `hour: '2-digit'` escribía «05:54 PM»). A mano y no con
// toLocaleTimeString: así no depende de cómo trate cada motor la medianoche
// («24:00» con hour12:false) ni cabe otra variante.
const pad2 = (value: number): string => String(value).padStart(2, '0');
export const formatTime = (date: Date, timeFormat: TimeFormat): string => {
  const hours = date.getHours();
  const minutes = pad2(date.getMinutes());
  if (timeFormat === '24h') return `${pad2(hours)}:${minutes}`;
  return `${hours % 12 || 12}:${minutes} ${hours < 12 ? 'AM' : 'PM'}`;
};

// LA FECHA DE LA CASA (decisión F), una sola forma para toda la app: un día
// completo es «17 Apr 2024» (día, mes corto, año), un mes es «Apr 2024», y sin
// año, «17 Apr». Había «April 17, 2024», «Apr 17, 2024», «17 April 2024» y
// «Sept 2024» según la pantalla. Se escriben a mano (no con el locale del
// sistema): la UI está en inglés sin i18n, y con el sistema en español salía
// «15 de julio de 2026» en medio de una interfaz en inglés.
//
// Formas distintas a propósito, que NO pasan por aquí: las relativas
// («yesterday», «3 days ago»), las cabeceras con día de la semana y las
// marcas de los ejes de las gráficas (solo el mes, «Apr»).

// «Apr», «Sep»: el mes corto. en-GB escribe «Sept» para septiembre; la app
// dice «Sep», como los otros once.
export const shortMonthName = (date: Date): string =>
  date.toLocaleDateString('en-GB', { month: 'short' }).replace('Sept', 'Sep');

/** «17 Apr 2024»: una fecha completa. */
export const formatDayMonthYear = (date: Date): string =>
  `${date.getDate()} ${shortMonthName(date)} ${date.getFullYear()}`;

/** «Apr 2024»: un mes. */
export const formatMonthYear = (date: Date): string =>
  `${shortMonthName(date)} ${date.getFullYear()}`;

/** «17 Apr»: un día cuando el año se sobrentiende (este año, un rango corto). */
export const formatDayMonth = (date: Date): string => `${date.getDate()} ${shortMonthName(date)}`;

/** Una fecha con la precisión que se sabe de ella: «17 Apr 2024», «Apr 2024», «2024». */
export const formatDateOnly = (date: Date, precision: DatePrecision | 'unknown'): string => {
  if (precision === 'unknown') return UNKNOWN_DATE_LABEL;
  if (precision === 'year') return String(date.getFullYear());
  if (precision === 'month') return formatMonthYear(date);
  return formatDayMonthYear(date);
};

/**
 * A typed date (a finish, a state change) as precise as it was said, shorter
 * when its year is already on screen (P3-H13: a «Beaten · 2025» showed as
 * «1 Jan»): «17 Apr 2024» or «17 Apr», «Apr 2024» or «Apr», and «2024» either
 * way. Null for a date nobody said (`unknown`): show no date at all.
 */
export const formatTypedDate = (
  date: Date,
  precision: StateEventDatePrecision | null | undefined,
  yearOnScreen: boolean,
): string | null => {
  if (precision === 'unknown') return null;
  if (precision === 'year') return String(date.getFullYear());
  if (precision === 'month') return yearOnScreen ? shortMonthName(date) : formatMonthYear(date);
  return yearOnScreen ? formatDayMonth(date) : formatDayMonthYear(date);
};

// Lo que enseña el selector de fechas de Add game y Edit game: la fecha que
// luego dice la página del juego, con la misma forma (ALT-29: el selector decía
// «April 17, 2024» y la página «17 Apr 2024»): «17 Apr 2024», «Apr 2024», «2024».
export const formatPickedDate = (date: Date, precision: DatePrecision): string =>
  formatDateOnly(date, precision);

// Fechas de eventos/sesiones (Date real, no el isoDate del picker) según su
// datePrecision, con la fecha de la casa («17 Apr 2024 · 17:54»): el resto de
// la UI está en inglés sin i18n. timeFormat es obligatorio (no opcional con
// default) a propósito: así el compilador señala cualquier llamada que se me
// olvide actualizar si este archivo cambia, en vez de dejarla colada en 24h
// en silencio.
export const formatByPrecision = (
  date: Date,
  precision: StateEventDatePrecision,
  timeFormat: TimeFormat,
): string => {
  if (precision !== 'datetime') return formatDateOnly(date, precision);
  return `${formatDayMonthYear(date)} · ${formatTime(date, timeFormat)}`;
};

// El inicio de una SESIÓN con su día de juego (`shared/playDay`): una sentada
// de las 03:05 del miércoles 2 es «1 Dec 2026 · 03:05», del martes, como la
// archiva el diario de Sessions. Una sin hora (día, mes o año) va por su fecha,
// igual que formatByPrecision.
export const formatSessionStart = (
  session: { startedAt: Date; datePrecision: EventDatePrecision; isManual?: boolean },
  timeFormat: TimeFormat,
): string => {
  if (session.datePrecision !== 'datetime')
    return formatDateOnly(session.startedAt, session.datePrecision);
  return `${formatDayMonthYear(sessionDayOf(session))} · ${formatTime(session.startedAt, timeFormat)}`;
};

// Hora de fin de una sesión, para pintarla justo debajo de la de inicio en
// cualquier fila de sesión — solo la hora (no repite la fecha, casi siempre
// el mismo día) y solo tiene sentido con precisión 'datetime' (año/mes/día
// no llevan hora que mostrar). null si no aplica (sesión en marcha, o sin
// hora que dar).
export const formatSessionEndTime = (
  endedAt: Date | null,
  datePrecision: EventDatePrecision,
  timeFormat: TimeFormat,
): string | null => {
  if (!endedAt || datePrecision !== 'datetime') return null;
  return formatTime(endedAt, timeFormat);
};

// GB si llega a 1000MB, MB si llega a 1, y KB por debajo. Los KB entraron
// con las partidas guardadas: una carpeta de instalación nunca baja de 1 MB,
// pero la MEDIANA de una partida guardada son 322 KB (medido sobre la
// biblioteca real), y "0 MB" no es una talla, es un error de redondeo.
//
// El salto a GB es a los 1000 y no a los 1024 exactos: el valor sigue siendo
// en base 1024 (0.99 GB, no 1.01), solo se cambia CUÁNDO se cambia de unidad.
// Los 24 MB de tierra de nadie salían como "1009 MB", que nadie lee como una
// talla — se lee como un número suelto.
//
// El cero se contesta antes que nada: el suelo de 1 KB de la última línea
// está para que una partida guardada diminuta no se redondee a "0", no para
// inventarle tamaño a lo que no existe. Sin esta guarda una carpeta vacía
// decía "1 KB", y el "Freed 1 KB" de una limpieza que no liberó nada era el
// mismo texto que el de una que liberó un fichero de verdad.
export const formatBytes = (bytes: number): string => {
  if (bytes <= 0) return '0 KB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1000) return `${(mb / 1024).toFixed(1)} GB`;
  if (mb >= 1) return `${mb.toFixed(0)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
};

// HH:MM:SS con ceros a la izquierda — el contador en vivo de una sesión
// abierta (mismo formato que el prototipo, fmtTimer).
export const formatElapsed = (seconds: number): string => {
  const total = Math.max(0, Math.floor(seconds));
  const pad = (n: number): string => String(n).padStart(2, '0');
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
};
