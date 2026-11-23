import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { H5Result } from '../../../../../shared/domain/insights/dh/records';
import { focusRingInset } from '../../shell/controls';
import { dayParam, formatDay, formatHours, InsightCard, useDrilldown } from '../kit';
import {
  noSessionsLine,
  dayKeyToMs,
  gamesPhrase,
  type MemorableDay,
  type PeriodYear,
} from './whenYouPlayedAdapter';

// H5 «Días para el recuerdo»: los días con más horas MEDIDAS del periodo,
// con sus juegos, y la semana más grande. Cada día enlaza con Sessions en ese
// día (y en el dispositivo elegido). Responde a Year y Device.

const weekdayOf = (ms: number): string =>
  new Date(ms).toLocaleDateString('en-US', { weekday: 'long' });

export const H5MemorableDays = ({
  result,
  days,
  year,
  deviceId,
  coverage,
}: {
  result: H5Result;
  days: readonly MemorableDay[];
  year: PeriodYear;
  deviceId: string | null;
  coverage: string;
}): React.JSX.Element => {
  const drilldown = useDrilldown();
  const week = result.weeks[0];

  const dayHref = (dayMs: number): string => {
    const params = new URLSearchParams({ day: dayParam(dayMs) });
    if (deviceId) params.set('device', deviceId);
    return `/sessions?${params.toString()}`;
  };

  const openDrilldown = (): void => {
    drilldown.open({
      title: 'Your biggest days',
      subtitle: `Measured sessions ${year === 'all' ? 'in every year' : `in ${year}`}`,
      items: days.flatMap((day) =>
        day.games.map((game) => ({
          key: `${game.gameId}-${day.dayKey}`,
          gameId: game.gameId,
          title: game.title,
          coverUrl: game.coverUrl,
          value: formatHours(game.seconds / 3600),
          detail: `${formatDay(day.dayMs)}, ${formatHours(day.seconds / 3600)} that day`,
          sessions: { day: day.dayMs },
        })),
      ),
    });
  };

  return (
    <InsightCard
      id="when-you-played.memorable-days"
      title="Days to remember"
      coverage={coverage}
      conclusion={
        week ? (
          <>
            Your biggest week: <b>{formatHours(week.seconds / 3600)}</b>, the week of{' '}
            {formatDay(dayKeyToMs(week.key))}.
          </>
        ) : undefined
      }
      insufficientText={noSessionsLine(result.n, year)}
      sample={{
        n: result.n,
        unit: 'day with measured play',
        unitPlural: 'days with measured play',
        min: result.min,
      }}
      howCalculated={{
        formula: (
          <>
            Measured time of each local day (a session counts on the day it started), summed per day
            and per Monday-to-Sunday week. The three days with the most time, and the biggest week.
          </>
        ),
        exclusions: [
          'Hours logged by hand and sessions imported from Afterplay 1.x',
          'Sessions still running',
        ],
      }}
      onDrilldown={openDrilldown}
      drilldownLabel="See the games"
    >
      <ol className="afterplay-memorable-days flex flex-col">
        {days.map((day, index) => (
          <li key={day.dayKey} className={cn(index > 0 && 'border-t border-line')}>
            <Link
              to={dayHref(day.dayMs)}
              className={cn(
                'group/day flex items-center gap-4 rounded-sm py-3 pr-1',
                'transition-colors duration-150 hover:bg-raised/60',
                focusRingInset,
              )}
            >
              <span
                className={cn(
                  'w-8 flex-none font-display text-[28px] leading-none font-bold tabular-nums',
                  index === 0 ? 'text-phosphor' : 'text-dust',
                )}
              >
                {index + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-body font-semibold text-bone">
                  {weekdayOf(day.dayMs)}, {formatDay(day.dayMs)}
                </span>
                <span className="block text-small text-dust">
                  {gamesPhrase(day.games.map((game) => game.title))}
                </span>
              </span>
              <span className="flex-none text-body font-semibold text-bone tabular-nums">
                {formatHours(day.seconds / 3600)}
              </span>
              <ChevronRight
                size={16}
                aria-hidden
                className="flex-none text-dust transition-colors duration-150 group-hover/day:text-tube"
              />
            </Link>
          </li>
        ))}
      </ol>
    </InsightCard>
  );
};
