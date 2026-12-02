import { useMemo } from 'react';
import { monthKey, twelveMonthWindow } from '../../lib/dateMath';
import { formatHours, formatMonthYear } from '../../lib/format';
import { useDayNow } from '../../hooks/useDayNow';
import {
  pendingSecondsByMonthOf,
  secondsByMonthOf,
  type SessionStats,
} from '../../../../shared/domain/sessionStats';
import { notLinkedNote } from '../../../../shared/domain/statsTotals';
import { CategoryBarChart } from './CategoryBarChart';
import type { Year } from './YearPicker';

type HoursByMonthChartProps = {
  stats: Pick<SessionStats, 'days' | 'pendingDays'>;
  year: Year;
  /** Qué cubre («Measured sessions only, since Jul 2026»). */
  coverage?: string;
};

// Horas jugadas por mes, 12 barras: con un año, sus doce meses; con «All
// time», los últimos 12 meses, y el TÍTULO lo dice («last 12 months»), para
// que no parezca toda la historia. Solo sesiones medidas y cerradas (ver
// sessionStats.ts): las horas manuales no tienen mes.
export const HoursByMonthChart = ({
  stats,
  year,
  coverage,
}: HoursByMonthChartProps): React.JSX.Element => {
  // El mes en curso cambia con Stats abierta (día de juego, como Spent per month).
  const dayNow = useDayNow('play');
  const { bars, totalSeconds } = useMemo(() => {
    const secondsByKey = secondsByMonthOf(stats);
    // P3-H4: un mes con tiempo de emulador sin juego lo lleva dentro, y lo dice.
    const pendingByKey = pendingSecondsByMonthOf(stats);

    const bars = twelveMonthWindow(year, new Date(dayNow)).map((date) => ({
      label: date.toLocaleDateString('en-US', { month: 'short' }),
      title: formatMonthYear(date),
      value: secondsByKey.get(monthKey(date)) ?? 0,
      note: notLinkedNote((pendingByKey.get(monthKey(date)) ?? 0) / 3600) ?? undefined,
    }));

    const totalSeconds = bars.reduce((sum, bar) => sum + bar.value, 0);

    return { bars, totalSeconds };
  }, [stats, year, dayNow]);

  return (
    <CategoryBarChart
      title={year === 'all' ? 'Hours per month, last 12 months' : `Hours per month in ${year}`}
      subtitle="Your measured rhythm"
      coverage={coverage}
      headerRight={() => (
        <>
          <strong>{formatHours(totalSeconds / 3600)}</strong>
          <small>{year === 'all' ? 'last 12 months' : `${year} total`}</small>
        </>
      )}
      bars={bars}
      formatValue={(seconds) => formatHours(seconds / 3600)}
    />
  );
};
