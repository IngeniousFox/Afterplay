import { formatMonthYear } from '../../../../shared/format';
import { placesInMonth, type EventDatePrecision } from '../../../../shared/dateTypes';
import { useMemo } from 'react';
import { monthKey, twelveMonthWindow } from '../../lib/dateMath';
import { formatMoney } from '../../lib/format';
import { useDayNow } from '../../hooks/useDayNow';
import { CategoryBarChart } from './CategoryBarChart';
import type { Year } from './YearPicker';

type ChartSpendEvent = {
  amount: number;
  occurredAt: Date;
  datePrecision?: EventDatePrecision;
};

type SpendByMonthChartProps = {
  spendEvents: ChartSpendEvent[];
  year: Year;
};

// El gasto respeta el rango elegido: con un año, sus doce meses («Spent per
// month in 2026»); con «All time», una barra por año desde la primera compra
// («Spent per year»), porque doce meses sueltos no son toda la historia. Mismo
// componente de barras que Hours per month, en el ámbar del gasto (Tube).
// Las rebajas de Steam salen como picos clavados.
export const SpendByMonthChart = ({
  spendEvents,
  year,
}: SpendByMonthChartProps): React.JSX.Element => {
  // El mes y el año en curso cambian con Stats abierta; día de juego, como
  // Hours per month, para que las dos ventanas sigan cayendo en el mismo mes.
  const dayNow = useDayNow('play');
  const { bars, totalAmount } = useMemo(() => {
    const thisYear = new Date(dayNow).getFullYear();
    if (year === 'all') {
      const byYear = new Map<number, number>();
      for (const event of spendEvents) {
        const key = event.occurredAt.getFullYear();
        byYear.set(key, (byYear.get(key) ?? 0) + event.amount);
      }
      const years = [...byYear.keys()];
      const first = years.length > 0 ? Math.min(...years) : thisYear;
      const last = Math.max(thisYear, ...years);
      const bars = Array.from({ length: last - first + 1 }, (_, index) => ({
        label: String(first + index)
          .slice(-2)
          .padStart(3, "'"),
        title: String(first + index),
        value: byYear.get(first + index) ?? 0,
      }));
      return { bars, totalAmount: bars.reduce((sum, bar) => sum + bar.value, 0) };
    }

    const amountByKey = new Map<number, number>();
    for (const event of spendEvents) {
      // A purchase dated by its year alone is in no month (2026-12-02).
      if (!placesInMonth(event.datePrecision)) continue;
      const key = monthKey(event.occurredAt);
      amountByKey.set(key, (amountByKey.get(key) ?? 0) + event.amount);
    }
    const bars = twelveMonthWindow(year, new Date(dayNow)).map((date) => ({
      label: date.toLocaleDateString('en-US', { month: 'short' }),
      title: formatMonthYear(date),
      value: amountByKey.get(monthKey(date)) ?? 0,
    }));
    return { bars, totalAmount: bars.reduce((sum, bar) => sum + bar.value, 0) };
  }, [spendEvents, year, dayNow]);

  return (
    <CategoryBarChart
      title={year === 'all' ? 'Spent per year' : `Spent per month in ${year}`}
      subtitle={year === 'all' ? 'Every purchase you logged' : 'Where purchases clustered'}
      headerRight={() => (
        <>
          <strong>{formatMoney(totalAmount)}</strong>
          <small>{year === 'all' ? 'all time' : `${year} total`}</small>
        </>
      )}
      bars={bars}
      formatValue={formatMoney}
      accent="var(--color-tube)"
      tone="tube"
    />
  );
};
