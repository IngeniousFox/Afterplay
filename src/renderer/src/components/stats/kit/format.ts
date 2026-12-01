import {
  formatDayMonthYear,
  formatInteger,
  formatMonthYear as houseMonthYear,
} from '../../../../../shared/format';
import { formatHours, formatMoney } from '../../../lib/format';

// FORMATO DE CIFRAS DE LAS TARJETAS DE STATS. Todo en inglés y con 'en-US'
// fijo, como el resto de la app. Si una tarjeta necesita otro formato, se
// añade aquí: dos tarjetas que pintan la misma cifra no pueden escribirla de
// dos maneras.

export { formatHours, formatMoney };

/** Un recuento con separador de miles: 1,013. */
export const formatNumber = (value: number): string => formatInteger(value);

/** Un porcentaje (0-100) redondeado: «42%». Con `decimals`, «41.7%». */
export const formatPercent = (percent: number, decimals = 0): string =>
  `${percent.toFixed(decimals)}%`;

/** Una fracción (0-1) como porcentaje: «42%». */
export const formatShare = (fraction: number, decimals = 0): string =>
  formatPercent(fraction * 100, decimals);

/** Un ratio frente a una referencia: «1.3×». */
export const formatRatio = (ratio: number): string => `${ratio.toFixed(1)}×`;

/** Horas redondeadas a la hora entera con miles: «5,408h» (cifras grandes). */
export const formatWholeHours = (hours: number): string => `${formatNumber(hours)}h`;

/**
 * La regla de la pantalla para una cifra de horas suelta: con minutos por
 * debajo de 10 h («1h 5m», «45m»), entera por encima («240h»).
 * Las frases de los cálculos (`insights/dh`, `fmtHours`) siguen la misma.
 */
export const formatHoursCompact = (hours: number): string =>
  hours >= 10 ? formatWholeHours(hours) : formatHours(hours).replace(/^0h (?=\d)/, '');

// Las fechas de Stats son las de la casa (shared/format.ts, decisión F).

/** «Jul 2026». */
export const formatMonthYear = (date: Date | number): string => houseMonthYear(new Date(date));

/** «Jul 2026»: se llamaba «larga» cuando decía «July 2026»; un mes se dice igual en toda la app. */
export const formatLongMonthYear = formatMonthYear;

/** «14 Nov 2026». */
export const formatDay = (date: Date | number): string => formatDayMonthYear(new Date(date));

/**
 * Un día como clave de URL de Sessions (`?day=2026-11-14`). Recibe la
 * medianoche de un día de juego (`shared/playDay`), no el instante de una sesión.
 */
export const dayParam = (date: Date | number): string => {
  const value = new Date(date);
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${value.getFullYear()}-${month}-${day}`;
};

/**
 * Qué cubre una gráfica de sesiones medidas: «Measured sessions only, since
 * Jul 2026». Sin días medidos, «No measured sessions yet». Lo llevan TODAS
 * las gráficas temporales: las horas manuales no tienen reloj y nunca entran.
 */
export const measuredCoverageLabel = (
  days: readonly { dayMs: number; closed: number }[],
): string => {
  const first = firstMeasuredDay(days);
  return first === null
    ? 'No measured sessions yet'
    : `Measured sessions only, since ${formatMonthYear(first)}`;
};

/** El primer día (ms) con una sesión medida y cerrada, o null. */
export const firstMeasuredDay = (
  days: readonly { dayMs: number; closed: number }[],
): number | null => {
  let first: number | null = null;
  for (const day of days) {
    if (day.closed === 0) continue;
    if (first === null || day.dayMs < first) first = day.dayMs;
  }
  return first;
};
