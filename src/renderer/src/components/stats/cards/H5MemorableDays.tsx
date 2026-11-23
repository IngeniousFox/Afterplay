import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { H5Result } from '../../../../../shared/domain/insights/dh/records';
import { focusRingInset } from '../../shell/controls';
import { CoverThumb, dayParam, formatDay, formatHours, InsightCard, useDrilldown } from '../kit';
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
//
// Sin caja (`bare`): la semana más grande de titular y los tres días como
// portadas grandes (el juego que más pesó ese día) con sus horas y sus juegos
// al lado.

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
      variant="bare"
      coverage={coverage}
      headline={
        week ? (
          <>
            <b>{formatHours(week.seconds / 3600)}</b> in one week
          </>
        ) : undefined
      }
      conclusion={
        week ? (
          <>
            The week of {formatDay(dayKeyToMs(week.key))} was the biggest, and these three days
            stood out.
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
      <ol className="afterplay-memorable-days grid gap-3 min-[880px]:grid-cols-3">
        {days.map((day, index) => {
          const lead = day.games[0];
          return (
            <li key={day.dayKey} className="min-w-0">
              <Link
                to={dayHref(day.dayMs)}
                aria-label={`${weekdayOf(day.dayMs)}, ${formatDay(day.dayMs)}: ${formatHours(day.seconds / 3600)}, ${gamesPhrase(day.games.map((game) => game.title))}. Open in Sessions`}
                className={cn(
                  'group/day flex h-full min-w-0 gap-4 rounded-md p-2',
                  'transition-colors duration-150 hover:bg-raised/60',
                  focusRingInset,
                )}
              >
                {lead && (
                  <CoverThumb
                    item={lead}
                    size="lg"
                    className="transition-[translate] duration-150 group-hover/day:-translate-y-0.5 motion-reduce:transition-none"
                  />
                )}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-small text-dust">{weekdayOf(day.dayMs)}</span>
                  <span className="text-body font-semibold text-bone">{formatDay(day.dayMs)}</span>
                  <span
                    className={cn(
                      'mt-2 font-display text-[34px] leading-none font-bold tabular-nums',
                      index === 0 ? 'text-phosphor' : 'text-bone',
                    )}
                  >
                    {formatHours(day.seconds / 3600)}
                  </span>
                  <span className="mt-2 text-small break-words text-dust">
                    {gamesPhrase(day.games.map((game) => game.title))}
                  </span>
                </span>
                <ChevronRight
                  size={16}
                  aria-hidden
                  className="mt-1 flex-none text-dust transition-colors duration-150 group-hover/day:text-tube"
                />
              </Link>
            </li>
          );
        })}
      </ol>
    </InsightCard>
  );
};
