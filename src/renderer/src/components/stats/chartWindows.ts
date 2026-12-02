import { monthKey, twelveMonthWindow } from '../../lib/dateMath';
import { secondsByMonthOf, type SessionStats } from '../../../../shared/domain/sessionStats';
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

/** Gasto del rango de Spent per month / per year (el año o toda la historia). */
export const spendInRange = (
  spendEvents: readonly { amount: number; occurredAt: Date }[],
  year: Year,
): number =>
  spendEvents
    .filter((event) => year === 'all' || event.occurredAt.getFullYear() === year)
    .reduce((sum, event) => sum + event.amount, 0);
