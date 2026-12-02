import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { formatMoneyIn, type MoneyTotals } from '../../../../shared/format';
import { formatHours } from '../../lib/format';

export type YearMetrics = {
  totalGames: number;
  totalHours: number;
  spent: MoneyTotals;
  costPerHourBy: MoneyTotals | null;
};

export type YearComparisonBaseline = { year: number; metrics: YearMetrics };

type ComparedMetric = 'totalGames' | 'totalHours' | 'totalSpent' | 'costPerHour';

type YearMetricComparisonProps = {
  metric: ComparedMetric;
  current: number | null;
  previous: number | null;
  previousYear: number;
  /** For money: the one currency both years were paid in. */
  currency?: string;
};

// Keep each comparison attached to the value it explains. The caller only
// supplies a baseline when that previous year actually has recorded activity.
export const YearMetricComparison = ({
  metric,
  current,
  previous,
  previousYear,
  currency = 'EUR',
}: YearMetricComparisonProps): React.JSX.Element => {
  const formatMoney = (amount: number): string => formatMoneyIn(amount, currency);
  const delta = current !== null && previous !== null ? current - previous : null;
  const threshold = metric === 'totalGames' ? 1 : metric === 'totalHours' ? 0.05 : 0.005;
  const unchanged = delta !== null && Math.abs(delta) < threshold;
  const inverse = metric === 'totalSpent' || metric === 'costPerHour';
  const favorable = delta !== null && (inverse ? delta < 0 : delta > 0);
  const neutral = delta === null || unchanged;
  const Icon = neutral ? Minus : favorable ? TrendingUp : TrendingDown;
  const color = neutral
    ? 'var(--color-dust)'
    : favorable
      ? 'var(--color-phosphor)'
      : 'var(--color-live)';
  let label: string;
  if (delta === null) label = `No comparison for ${previousYear}`;
  else if (unchanged) label = `Same as ${previousYear}`;
  else if (metric === 'totalGames') {
    label = `${Math.abs(delta)} ${delta > 0 ? 'more' : 'fewer'} than ${previousYear}`;
  } else if (metric === 'totalHours') {
    label = `${formatHours(Math.abs(delta))} ${delta > 0 ? 'more' : 'less'} than ${previousYear}`;
  } else if (metric === 'totalSpent') {
    label = `${formatMoney(Math.abs(delta))} ${delta > 0 ? 'more' : 'less'} than ${previousYear}`;
  } else {
    label = `${formatMoney(Math.abs(delta))} ${delta > 0 ? 'more' : 'cheaper'} per hour vs ${previousYear}`;
  }

  return (
    <div
      className="mt-1.5 flex min-w-0 items-start gap-1.5 text-micro"
      data-year-comparison={metric}
    >
      <Icon size={12} className="mt-0.5 flex-none" style={{ color }} />
      <span className="min-w-0 text-dust">{label}</span>
    </div>
  );
};
