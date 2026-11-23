import { useMemo } from 'react';
import { cn } from '@/lib/utils';
import { endlessGames, F5_MIN_GAMES } from '../../../../../shared/domain/insights/dh';
import { chartGroup, growX, growY, useInView } from '../../fx/chart';
import { GlowText } from '../../fx/GlowText';
import { Ticker } from '../../fx/Ticker';
import { InsightCard } from '../kit/InsightCard';
import { useDrilldown } from '../kit/drilldown';
import { formatNumber, formatWholeHours } from '../kit/format';
import { plural } from '../kit/phrases';
import { drilldownItemsOf } from './yourHistoryAdapter';
import { TemplateSentence } from './YourHistorySentence';
import { type YourHistoryData } from './yourHistoryData';

// F5 «Your endless games»: cuánto de tu tiempo va a juegos que no se acaban,
// los que más pesan y a cuántos vuelves cada año. Horas registradas (medidas
// + a mano, dichas por separado en «How it's calculated»): es una cuota de un
// total, no una gráfica temporal. Ver shared/domain/insights/dh/library.ts.

export const F5EndlessGames = ({ data }: { data: YourHistoryData }): React.JSX.Element => {
  const drilldown = useDrilldown();
  const { observe, inView } = useInView();
  const result = useMemo(
    () => endlessGames(data.dhPlaythroughs, data.dhSessions, data.dhAchievements),
    [data.dhPlaythroughs, data.dhSessions, data.dhAchievements],
  );
  const share = result.hoursShare ?? 0;
  const topHours = result.top[0]?.hours ?? 0;
  // Un año por barra, del primero al último, con los años sin vuelta a cero.
  const returns = (() => {
    const list = result.returnsByYear;
    if (list.length === 0) return [];
    const byYear = new Map(list.map((r) => [r.year, r]));
    const out: { year: number; count: number; gameIds: string[] }[] = [];
    for (let y = list[0].year; y <= list[list.length - 1].year; y++)
      out.push(byYear.get(y) ?? { year: y, count: 0, gameIds: [] });
    return out;
  })();
  const maxReturns = Math.max(0, ...returns.map((r) => r.count));

  const openAll = (): void =>
    drilldown.open({
      title: 'Your endless games',
      subtitle: 'Logged hours, measured and by hand',
      items: drilldownItemsOf(
        data.games,
        result.gameIds.map((gameId) => ({
          gameId,
          value: formatWholeHours(data.games.get(gameId)?.totalHours ?? 0),
        })),
      ),
    });

  const openYear = (year: number, gameIds: string[]): void =>
    drilldown.open({
      title: `Endless games you came back to in ${year}`,
      subtitle: 'A measured session, a dated state change or a dated achievement that year',
      items: drilldownItemsOf(
        data.games,
        gameIds.map((gameId) => ({ gameId })),
      ),
    });

  const s = result.sentence;

  return (
    <InsightCard
      id="your-history.endless"
      title="Your endless games"
      conclusion={<TemplateSentence template={s.template} values={s.values} />}
      sample={{ n: result.endlessCount, unit: 'endless game', min: F5_MIN_GAMES }}
      empty={result.totalHours <= 0}
      howCalculated={{
        formula:
          'Hours in games marked endless divided by all your hours. A year counts as a return when an endless game has a measured session, a state change or a dated achievement in it.',
        sample: `${plural(result.endlessCount, 'endless game')}, ${formatWholeHours(result.endlessHours)} of ${formatWholeHours(result.totalHours)}.`,
        exclusions: [
          'Hours mix measured sessions and hours logged by hand: this is a share of your total, not a timeline.',
          'Endless games stay out of the finish and drop rates elsewhere in Stats.',
        ],
      }}
      onDrilldown={result.endlessCount > 0 ? openAll : undefined}
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <GlowText className="font-display text-stat leading-none font-bold text-phosphor">
          <Ticker value={Math.round(share * 100)} format={(v) => `${Math.round(v)}%`} />
        </GlowText>
        <span className="max-w-[26ch] text-body text-dust">
          <b className="font-semibold text-bone">{formatWholeHours(result.endlessHours)}</b> of your{' '}
          {formatWholeHours(result.totalHours)}, measured and logged by hand
        </span>
      </div>

      <div
        ref={observe}
        data-inview={inView || undefined}
        className={cn('mt-5 flex flex-col gap-4', chartGroup)}
      >
        <ol className="flex flex-col gap-2" aria-label="Endless games with the most hours">
          {result.top.map((game, index) => (
            <li
              key={game.gameId}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1"
            >
              <span className="min-w-0 text-body break-words text-bone">{game.title}</span>
              <span className="text-small font-semibold text-bone tabular-nums">
                {formatWholeHours(game.hours)}
              </span>
              <span className="col-span-2 h-1.5 overflow-hidden rounded-full bg-inset">
                <span
                  className={cn(
                    'block h-full rounded-full',
                    index === 0 ? 'bg-phosphor shadow-glow-bar' : 'bg-phosphor/55',
                    growX,
                  )}
                  style={{
                    width: `${topHours > 0 ? Math.max(3, (game.hours / topHours) * 100) : 0}%`,
                    animationDelay: `${index * 50}ms`,
                  }}
                />
              </span>
            </li>
          ))}
        </ol>

        {returns.filter((r) => r.count > 0).length >= 2 && (
          <div>
            <p className="text-small text-dust">
              Endless games you came back to, per year
              {result.averageReturnsPerYear !== null && (
                <>
                  {' '}
                  · about{' '}
                  <b className="font-semibold text-bone">
                    {formatNumber(result.averageReturnsPerYear)}
                  </b>{' '}
                  a year
                </>
              )}
            </p>
            <div className="mt-2 flex h-16 items-end gap-1 border-b border-line-strong">
              {returns.map((r, index) => (
                <button
                  key={r.year}
                  type="button"
                  onClick={() => openYear(r.year, r.gameIds)}
                  disabled={r.count === 0}
                  aria-label={`${r.year}: ${plural(r.count, 'endless game')}. See the games`}
                  className={cn(
                    'group/bar relative flex h-full min-w-0 flex-1 items-end justify-center rounded-t-xs outline-hidden',
                    'transition-colors duration-150 enabled:hover:bg-raised/60',
                    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor',
                  )}
                >
                  <span
                    className={cn(
                      'block w-[70%] max-w-6 rounded-t-[2px] bg-tube/60 group-hover/bar:bg-tube',
                      growY,
                    )}
                    style={{
                      height: `${maxReturns > 0 && r.count > 0 ? Math.max(6, (r.count / maxReturns) * 100) : 0}%`,
                      animationDelay: `${index * 40}ms`,
                    }}
                  />
                </button>
              ))}
            </div>
            <div className="mt-1 flex gap-1 text-micro text-dust tabular-nums" aria-hidden>
              {returns.map((r, index) => (
                <span key={r.year} className="min-w-0 flex-1 text-center">
                  {index === 0 ||
                  index === returns.length - 1 ||
                  returns.length <= 14 ||
                  index % 2 === 0
                    ? `'${String(r.year).slice(2)}`
                    : ''}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </InsightCard>
  );
};
