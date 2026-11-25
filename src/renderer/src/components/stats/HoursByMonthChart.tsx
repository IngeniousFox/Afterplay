import { useMemo } from 'react';
import { monthKey, twelveMonthWindow } from '../../lib/dateMath';
import { formatHours } from '../../lib/format';
import { secondsByMonthOf, type SessionStats } from '../../../../shared/domain/sessionStats';
import { CategoryBarChart } from './CategoryBarChart';
import type { Year } from './YearPicker';

type HoursByMonthChartProps = {
  stats: Pick<SessionStats, 'days'>;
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
  const { bars, totalSeconds } = useMemo(() => {
    const secondsByKey = secondsByMonthOf(stats);

    const bars = twelveMonthWindow(year).map((date) => ({
      label: date.toLocaleDateString('en-US', { month: 'short' }),
      title: date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
      value: secondsByKey.get(monthKey(date)) ?? 0,
    }));

    const totalSeconds = bars.reduce((sum, bar) => sum + bar.value, 0);

    return { bars, totalSeconds };
  }, [stats, year]);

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
