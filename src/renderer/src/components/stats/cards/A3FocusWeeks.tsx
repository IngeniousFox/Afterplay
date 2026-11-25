import { useState } from 'react';
import { cn } from '@/lib/utils';
import type { Focus } from '../../../../../shared/domain/insights/focus';
import { chartGroup, growY, useInView } from '../../fx/chart';
import { formatDay, formatHours, formatShare, InsightCard, plural, useDrilldown } from '../kit';
import { ChartTip, ChartTipBody } from '../kit/chartHover';
import { hoverDim, nearestIndex, pointerIn } from '../kit/chartHoverMath';
import { tipBesideOrAbove } from '../kit/chartHoverMath';
import {
  noSessionsLine,
  dominatedWeeksByGame,
  focusStrip,
  FOCUS_STRIP_WEEKS,
  type GameRef,
  type PeriodYear,
} from './whenYouPlayedAdapter';

// A3 «¿Monógamo o picoteador?»: por semana (lunes a domingo), cuántos juegos
// distintos jugaste en las sesiones MEDIDAS. La cifra es la parte de tus
// semanas con juego que fueron de un solo juego; la tira enseña cada semana
// tan ancha como sus horas y del color de cuántos juegos tuvo.
// Responde a Year y Device.
//
// Va sin caja (`bare`): una cifra suelta sobre el fondo con su tira debajo.

const SWATCHES = [
  { label: '1 game', className: 'bg-phosphor' },
  { label: '2 games', className: 'bg-phosphor/50' },
  { label: '3 or more', className: 'bg-tube' },
] as const;

const swatchFor = (games: number): string =>
  games <= 1 ? SWATCHES[0].className : games === 2 ? SWATCHES[1].className : SWATCHES[2].className;

const verdictOf = (singleShare: number): string =>
  singleShare >= 0.6
    ? 'Mostly one game at a time.'
    : singleShare >= 0.4
      ? 'Some weeks one game, some weeks a handful.'
      : 'Several games at once, most weeks.';

export const A3FocusWeeks = ({
  result,
  year,
  coverage,
  secondsByGame,
  games,
}: {
  result: Focus;
  year: PeriodYear;
  coverage: string;
  secondsByGame: ReadonlyMap<string, number>;
  games: ReadonlyMap<string, GameRef>;
}): React.JSX.Element => {
  const drilldown = useDrilldown();
  const { observe, inView } = useInView();
  const strip = focusStrip(result.weeks);
  const medianGames = result.medianGames ?? 0;
  const medianShare = result.medianConcentration ?? 0;

  // El hover común de Stats (kit/chartHover): la semana bajo el puntero (o
  // la más cercana, sin pisar el hueco de 1 px) se enciende con aro de
  // fósforo, sin perder el color de cuántos juegos tuvo; el resto se apaga.
  const [hovered, setHovered] = useState<{
    index: number;
    center: number;
    width: number;
  } | null>(null);
  const pick = (event: React.MouseEvent<HTMLDivElement>): void => {
    const box = event.currentTarget.getBoundingClientRect();
    const centers = [...event.currentTarget.querySelectorAll('[data-week]')].map((week) => {
      const rect = week.getBoundingClientRect();
      return rect.left - box.left + rect.width / 2;
    });
    const index = nearestIndex(centers, pointerIn(event).x);
    setHovered((current) =>
      index === null
        ? null
        : current?.index === index && current.width === box.width
          ? current
          : { index, center: centers[index] ?? 0, width: box.width },
    );
  };
  const hoveredWeek = hovered ? strip.weeks[hovered.index] : undefined;

  const openDrilldown = (): void => {
    const dominated = dominatedWeeksByGame(result.weeks);
    const items = [...secondsByGame]
      .map(([gameId, seconds]) => ({ gameId, seconds, weeks: dominated.get(gameId) ?? 0 }))
      .sort((a, b) => b.weeks - a.weeks || b.seconds - a.seconds)
      .map(({ gameId, seconds, weeks }) => {
        const game = games.get(gameId);
        return {
          key: gameId,
          gameId,
          title: game?.title ?? 'Unknown game',
          coverUrl: game?.coverUrl ?? null,
          value: weeks > 0 ? `Main game in ${plural(weeks, 'week')}` : 'Never the main game',
          detail: `${formatHours(seconds / 3600)} measured`,
          sessions: true as const,
        };
      });
    drilldown.open({
      title: 'Who led each week',
      subtitle: `Measured sessions ${year === 'all' ? 'in every year' : `in ${year}`}`,
      items,
    });
  };

  return (
    <InsightCard
      id="when-you-played.focus"
      title="One game at a time?"
      variant="bare"
      className={result.sample.enough ? 'min-[1180px]:pt-5' : undefined}
      coverage={coverage}
      conclusion={verdictOf(result.singleGameShare)}
      insufficientText={noSessionsLine(result.sample.n, year)}
      sample={{
        n: result.sample.n,
        unit: 'week with measured play',
        unitPlural: 'weeks with measured play',
        min: result.sample.min,
      }}
      howCalculated={{
        formula: (
          <>
            Each week runs Monday to Sunday. A week counts if it has measured play; the share is
            single-game weeks ÷ weeks with play. The typical week is the median number of games and
            the median share of the week&apos;s time that went to its main game.
          </>
        ),
        exclusions: [
          'Weeks without measured play: they are neither focused nor scattered',
          'Hours logged by hand and sessions imported from Afterplay 1.x',
        ],
      }}
      onDrilldown={openDrilldown}
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <strong className="font-display text-[80px] leading-[0.85] font-bold text-phosphor tabular-nums [text-shadow:var(--shadow-glow-text)] max-[1279px]:text-[64px]">
          {formatShare(result.singleGameShare)}
        </strong>
        <span className="flex flex-col text-lead leading-snug text-bone">
          <span>of the weeks were</span>
          <span>one-game weeks</span>
        </span>
      </div>
      <p className="mt-1.5 text-small text-dust">
        Typical week: {plural(Math.round(medianGames), 'game')}, the main one takes{' '}
        {formatShare(medianShare)} of the time.
      </p>

      <div
        ref={observe}
        data-inview={inView || undefined}
        className={cn(chartGroup, 'mt-5')}
        role="img"
        aria-label={`${strip.weeks.length} weeks, each as wide as its hours and coloured by how many games it had.`}
      >
        <div className="relative">
          <div
            className="afterplay-focus-strip flex h-10 items-stretch gap-px"
            onMouseMove={pick}
            onMouseLeave={() => setHovered(null)}
          >
            {strip.weeks.map((week, index) => (
              <span
                key={week.weekStart}
                data-week
                className={cn(
                  'min-w-[2px] rounded-[1px] transition-[opacity,box-shadow] duration-150 motion-reduce:transition-none',
                  swatchFor(week.games),
                  growY,
                  hovered &&
                    (hovered.index === index
                      ? 'relative z-1 shadow-[0_0_0_1.5px_var(--color-phosphor),0_0_10px_var(--color-phosphor)]'
                      : hoverDim),
                )}
                style={{ flexGrow: week.seconds, flexBasis: 0, animationDelay: `${index * 18}ms` }}
              />
            ))}
          </div>
          {hovered && hoveredWeek && (
            <ChartTip
              {...tipBesideOrAbove(hovered.center, 6, {
                left: 0,
                right: hovered.width,
                top: -130,
                bottom: 76,
              })}
            >
              <ChartTipBody
                title={`Week of ${formatDay(hoveredWeek.weekStart)}`}
                value={formatHours(hoveredWeek.seconds / 3600)}
                detail={
                  hoveredWeek.games <= 1
                    ? `All on ${games.get(hoveredWeek.dominantGameId)?.title ?? 'one game'}`
                    : `${plural(hoveredWeek.games, 'game')}, the main one ${formatShare(hoveredWeek.dominantShare)}`
                }
              />
            </ChartTip>
          )}
        </div>
        <div aria-hidden className="relative mt-1.5 h-4 text-micro leading-none text-dust">
          {strip.months.map((month) => (
            <span
              key={`${month.label}-${month.at}`}
              className="absolute top-0"
              style={{ left: `${month.at * 100}%` }}
            >
              {month.label}
            </span>
          ))}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-small text-dust">
        {SWATCHES.map((swatch) => (
          <span key={swatch.label} className="inline-flex items-center gap-1.5">
            <i aria-hidden className={cn('size-2.5 rounded-[2px]', swatch.className)} />
            {swatch.label}
          </span>
        ))}
        {strip.truncated && (
          <span className="ml-auto">Last {FOCUS_STRIP_WEEKS} weeks with play</span>
        )}
      </div>
    </InsightCard>
  );
};
