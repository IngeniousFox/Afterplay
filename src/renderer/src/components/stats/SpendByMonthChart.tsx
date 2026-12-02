import { formatMoneyIn, formatMoneyTotals } from '../../../../shared/format';
import { useMemo } from 'react';
import { useDayNow } from '../../hooks/useDayNow';
import { CategoryBarChart } from './CategoryBarChart';
import { spendChartData, type ChartSpendEvent } from './chartWindows';
import type { Year } from './YearPicker';

type SpendByMonthChartProps = {
  spendEvents: ChartSpendEvent[];
  year: Year;
};

// El gasto respeta el rango elegido: con un año, sus doce meses («Spent per
// month in 2026»); con «All time», una barra por año desde la primera compra
// («Spent per year»), porque doce meses sueltos no son toda la historia. Mismo
// componente de barras que Hours per month, en el ámbar del gasto (Tube).
// Las rebajas de Steam salen como picos clavados.
//
// UN EJE, UNA MONEDA (V19-M2-1): las barras son la moneda más usada del rango
// y lo dicen; lo pagado en otras monedas se dice aparte, nunca sumado como si
// fuera la misma («€9,982.14» con $143.97 dentro).
export const SpendByMonthChart = ({
  spendEvents,
  year,
}: SpendByMonthChartProps): React.JSX.Element => {
  // El mes y el año en curso cambian con Stats abierta; día de juego, como
  // Hours per month, para que las dos ventanas sigan cayendo en el mismo mes.
  const dayNow = useDayNow('play');
  const { bars, totalAmount, currency, others } = useMemo(
    () => spendChartData(spendEvents, year, new Date(dayNow)),
    [spendEvents, year, dayNow],
  );

  const format = (amount: number): string => formatMoneyIn(amount, currency);
  const total =
    others.length > 0
      ? formatMoneyTotals([{ currency, amount: totalAmount }, ...others])
      : format(totalAmount);

  return (
    <CategoryBarChart
      title={year === 'all' ? 'Spent per year' : `Spent per month in ${year}`}
      subtitle={year === 'all' ? 'Every purchase you logged' : 'Where purchases clustered'}
      coverage={
        others.length > 0
          ? `Bars in ${currency}, the currency you used most; ${formatMoneyTotals(others)} paid in other currencies is not in them`
          : undefined
      }
      headerRight={() => (
        <>
          <strong>{total}</strong>
          <small>{year === 'all' ? 'all time' : `${year} total`}</small>
        </>
      )}
      bars={bars}
      formatValue={format}
      accent="var(--color-tube)"
      tone="tube"
    />
  );
};
