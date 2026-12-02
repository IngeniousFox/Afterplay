import { monthKey, twelveMonthWindow } from '../../lib/dateMath';
import { secondsByMonthOf, type SessionStats } from '../../../../shared/domain/sessionStats';
import { chartCurrencyOf, inCurrency } from '../../../../shared/domain/spend';
import { placesInMonth, type EventDatePrecision } from '../../../../shared/dateTypes';
import { formatMonthYear, type MoneyTotals } from '../../../../shared/format';
import type { Year } from './YearPicker';

// Lo que enseñan las ventanas de Hours per month y Spent per month, para
// saber ANTES de pintar si la tarjeta tendría datos (sin datos, el capítulo la
// reduce a una línea).

/** Segundos medidos en la ventana de Hours per month (doce meses del año o los últimos 12). */
export const hoursByMonthWindowSeconds = (
  stats: Pick<SessionStats, 'days'>,
  year: Year,
  now?: Date,
): number => {
  const secondsByKey = secondsByMonthOf(stats);
  return twelveMonthWindow(year, now).reduce(
    (sum, date) => sum + (secondsByKey.get(monthKey(date)) ?? 0),
    0,
  );
};

/**
 * ¿Hay gasto en el rango de Spent per month / per year (el año o toda la
 * historia)? Se cuenta el importe ABSOLUTO por moneda: sumar importes de
 * monedas distintas no dice nada (V19-M2-1).
 */
export const spendInRange = (
  spendEvents: readonly { amount: number; currency?: string; occurredAt: Date }[],
  year: Year,
): number =>
  spendEvents
    .filter((event) => year === 'all' || event.occurredAt.getFullYear() === year)
    .reduce((sum, event) => sum + Math.abs(event.amount), 0);

export type ChartSpendEvent = {
  amount: number;
  currency?: string;
  occurredAt: Date;
  datePrecision?: EventDatePrecision;
};

export type SpendChartData = {
  bars: { label: string; title: string; value: number }[];
  /** La suma de las barras: la moneda `currency` sola. */
  totalAmount: number;
  /** La moneda de las barras: la más usada del rango. */
  currency: string;
  /** Lo pagado en otras monedas en el rango, fuera de las barras y dicho aparte. */
  others: MoneyTotals;
};

/**
 * Las barras de Spent per year (All time) o per month (un año), en UNA moneda
 * (V19-M2-1): la más usada del rango (`chartCurrencyOf`), y el resto aparte.
 * Antes sumaba los dólares como euros («€9,982.14» frente a «€9,838.17 + $143.97»).
 */
export const spendChartData = (
  spendEvents: readonly ChartSpendEvent[],
  year: Year,
  now: Date,
): SpendChartData => {
  if (year === 'all') {
    const { currency, others } = chartCurrencyOf(spendEvents);
    const byYear = new Map<number, number>();
    for (const event of spendEvents) {
      if (!inCurrency(event, currency)) continue;
      const key = event.occurredAt.getFullYear();
      byYear.set(key, (byYear.get(key) ?? 0) + event.amount);
    }
    const thisYear = now.getFullYear();
    const years = spendEvents.map((event) => event.occurredAt.getFullYear());
    const first = years.length > 0 ? Math.min(...years) : thisYear;
    const last = Math.max(thisYear, ...years);
    const bars = Array.from({ length: last - first + 1 }, (_, index) => ({
      label: String(first + index)
        .slice(-2)
        .padStart(3, "'"),
      title: String(first + index),
      value: byYear.get(first + index) ?? 0,
    }));
    return {
      bars,
      totalAmount: bars.reduce((sum, bar) => sum + bar.value, 0),
      currency,
      others,
    };
  }

  const window = twelveMonthWindow(year, now);
  const windowKeys = new Set(window.map((date) => monthKey(date)));
  const inWindow = spendEvents.filter(
    // A purchase dated by its year alone is in no month (2026-12-02).
    (event) => placesInMonth(event.datePrecision) && windowKeys.has(monthKey(event.occurredAt)),
  );
  const { currency, others } = chartCurrencyOf(inWindow);
  const amountByKey = new Map<number, number>();
  for (const event of inWindow) {
    if (!inCurrency(event, currency)) continue;
    const key = monthKey(event.occurredAt);
    amountByKey.set(key, (amountByKey.get(key) ?? 0) + event.amount);
  }
  const bars = window.map((date) => ({
    label: date.toLocaleDateString('en-US', { month: 'short' }),
    title: formatMonthYear(date),
    value: amountByKey.get(monthKey(date)) ?? 0,
  }));
  return {
    bars,
    totalAmount: bars.reduce((sum, bar) => sum + bar.value, 0),
    currency,
    others,
  };
};
