import { useState } from 'react';
import { cn } from '@/lib/utils';
import type { Consistency } from '../../../../../shared/domain/insights/consistency';
import {
  A5_MIN_DAY_SECONDS,
  A5_ROLLING_WEEKS,
} from '../../../../../shared/domain/insights/consistency';
import { chartGroup, chartPaused, useInView } from '../../fx/chart';
import { formatDay, formatNumber, formatShare, InsightCard, plural, useDrilldown } from '../kit';
import { ChartTip, ChartTipBody } from '../kit/chartHover';
import { hoverDim, hoverTransition, nearestIndex, pointerIn } from '../kit/chartHoverMath';
import { tipBesideOrAbove } from '../kit/chartHoverMath';
import {
  noSessionsLine,
  activeDaysByGame,
  consistencyPoints,
  monthTicks,
  type ChapterSessionRow,
  type GameRef,
  type PeriodYear,
} from './whenYouPlayedAdapter';

// A5 «Constancia, sin culpa»: qué parte de tus días juegas, con la media
// móvil de días activos por semana y la racha más larga del periodo. Sustituye
// a la vieja tarjeta de racha: la cifra es una proporción, no una cuenta atrás
// ni un «0 days» gigante. Solo sesiones MEDIDAS. Responde a Year y Device.
//
// Va sin caja (`bare`): la proporción en grande sobre el fondo, la línea debajo.

const CHART_W = 600;
const CHART_H = 96;

export const A5Consistency = ({
  result,
  year,
  coverage,
  sessions,
  games,
}: {
  result: Consistency;
  year: PeriodYear;
  coverage: string;
  /** Las sesiones del periodo y dispositivo (para el desglose por día). */
  sessions: readonly ChapterSessionRow[];
  games: ReadonlyMap<string, GameRef>;
}): React.JSX.Element => {
  const drilldown = useDrilldown();
  const { observe, inView } = useInView();
  const points = consistencyPoints(result.weeks);
  const ticks = monthTicks(result.weeks.map((week) => week.weekStart));
  const perWeek = (Math.round(result.perWeek * 10) / 10).toFixed(1);
  const streak = result.longestStreak;

  // El hover común de Stats (kit/chartHover): la semana más cercana al
  // puntero, con su punto, una mira al eje y la ficha flotante.
  const [hovered, setHovered] = useState<{ index: number; width: number; height: number } | null>(
    null,
  );
  const pick = (event: React.MouseEvent<HTMLDivElement>): void => {
    const box = event.currentTarget.getBoundingClientRect();
    const index = nearestIndex(
      points.map((point) => point.x * box.width),
      pointerIn(event).x,
    );
    setHovered((current) =>
      index === null
        ? null
        : current?.index === index && current.width === box.width
          ? current
          : { index, width: box.width, height: box.height },
    );
  };
  const hoveredPoint = hovered ? points[hovered.index] : undefined;
  const hoveredWeek = hovered ? result.weeks[hovered.index] : undefined;

  const line = points.map((p) => `${(p.x * CHART_W).toFixed(1)},${(p.y * CHART_H).toFixed(1)}`);
  const linePath = line.length > 0 ? `M${line.join(' L')}` : '';
  const areaPath =
    line.length > 0 ? `M0,${CHART_H} L${line.join(' L')} L${CHART_W},${CHART_H} Z` : '';

  const openDrilldown = (): void => {
    const items = [...activeDaysByGame(result, sessions)]
      .sort((a, b) => b[1] - a[1])
      .map(([gameId, days]) => {
        const game = games.get(gameId);
        return {
          key: gameId,
          gameId,
          title: game?.title ?? 'Unknown game',
          coverUrl: game?.coverUrl ?? null,
          value: plural(days, 'day'),
          detail: 'Active days with this game',
          sessions: true as const,
        };
      });
    drilldown.open({
      title: 'What filled your active days',
      subtitle: `Days with at least 5 minutes of measured play ${year === 'all' ? 'in every year' : `in ${year}`}`,
      items,
    });
  };

  return (
    <InsightCard
      id="when-you-played.consistency"
      title="How often you play"
      variant="bare"
      className={result.sample.enough ? 'min-[1180px]:pt-5' : undefined}
      coverage={coverage}
      insufficientText={noSessionsLine(result.sample.n, year)}
      sample={{
        n: result.sample.n,
        unit: 'day with measured play',
        unitPlural: 'days with measured play',
        min: result.sample.min,
      }}
      howCalculated={{
        formula: (
          <>
            A day is active with at least {A5_MIN_DAY_SECONDS / 60} minutes of measured play. Share
            = active days ÷ days from your first measured session (or 1 January of the year) to
            today (or 31 December). The line is the {A5_ROLLING_WEEKS}-week moving average of active
            days per week. Runs restart each new year.
          </>
        ),
        sample: `${plural(result.activeDays, 'active day')} out of ${plural(result.spanDays, 'day')}`,
        exclusions: [
          'Days before Afterplay started measuring: they are not days off',
          'Hours logged by hand and sessions imported from Afterplay 1.x',
        ],
      }}
      onDrilldown={openDrilldown}
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <strong className="font-display text-[80px] leading-[0.85] font-bold text-phosphor tabular-nums [text-shadow:var(--shadow-glow-text)] max-[1279px]:text-[64px]">
          {formatShare(result.activeShare)}
        </strong>
        <span className="flex flex-col text-lead leading-snug text-bone">
          <span>of your days had play</span>
          <span className="text-body text-dust">
            {formatNumber(result.activeDays)} of {plural(result.spanDays, 'day')}
          </span>
        </span>
      </div>
      <p className="mt-2 text-lead text-bone [&_b]:font-semibold [&_b]:text-phosphor">
        About <b>{perWeek} days a week</b>, on average.
      </p>

      {points.length > 1 && (
        <div
          ref={observe}
          data-inview={inView || undefined}
          className={cn(chartGroup, 'mt-5')}
          role="img"
          aria-label={`Active days per week, ${A5_ROLLING_WEEKS}-week average, over ${points.length} weeks.`}
        >
          <div
            className="afterplay-consistency-chart relative h-24"
            onMouseMove={pick}
            onMouseLeave={() => setHovered(null)}
          >
            <span
              aria-hidden
              className="absolute inset-x-0 top-0 border-t border-dashed border-line"
            />
            <span aria-hidden className="absolute top-1 right-0 text-micro leading-none text-dust">
              7 days
            </span>
            {/* La mira: del punto señalado al eje de las semanas. */}
            {hoveredPoint && (
              <span
                aria-hidden
                className="pointer-events-none absolute bottom-0 border-l border-dashed border-phosphor/55"
                style={{
                  left: `${hoveredPoint.x * 100}%`,
                  top: `${hoveredPoint.y * 100}%`,
                }}
              />
            )}
            <svg
              viewBox={`0 0 ${CHART_W} ${CHART_H}`}
              preserveAspectRatio="none"
              className={cn(
                'absolute inset-0 size-full overflow-visible',
                hoverTransition,
                hoveredPoint && hoverDim,
              )}
              aria-hidden
            >
              <path
                d={areaPath}
                className={cn(
                  'fill-phosphor/15 animate-[afterplay-heat-on_600ms_var(--ease-out)_backwards]',
                  chartPaused,
                )}
              />
              {/* Sin el trazo que se dibuja (drawLine): con el SVG estirado y
                  non-scaling-stroke, el guion se mide en píxeles de pantalla y
                  la línea se quedaba a medias. Entra encendiéndose, como el área. */}
              <path
                d={linePath}
                vectorEffect="non-scaling-stroke"
                className={cn(
                  'fill-none stroke-phosphor stroke-2 animate-[afterplay-heat-on_600ms_var(--ease-out)_backwards]',
                  chartPaused,
                )}
              />
            </svg>
            <span aria-hidden className="absolute inset-x-0 bottom-0 border-t border-line" />
            {hoveredPoint && (
              <span
                aria-hidden
                className="pointer-events-none absolute size-2.5 -translate-1/2 rounded-full bg-phosphor shadow-[0_0_8px_var(--color-phosphor)]"
                style={{ left: `${hoveredPoint.x * 100}%`, top: `${hoveredPoint.y * 100}%` }}
              />
            )}
            {hovered && hoveredPoint && hoveredWeek && (
              <ChartTip
                {...tipBesideOrAbove(
                  hoveredPoint.x * hovered.width,
                  hoveredPoint.y * hovered.height,
                  {
                    left: 0,
                    right: hovered.width,
                    top: -130,
                    bottom: hovered.height,
                  },
                )}
              >
                <ChartTipBody
                  title={`Week of ${formatDay(hoveredPoint.weekStart)}`}
                  value={(Math.round(hoveredPoint.rolling * 10) / 10).toFixed(1)}
                  unit=" days a week"
                  detail={`${plural(hoveredWeek.activeDays, 'day')} that week · ${A5_ROLLING_WEEKS}-week avg`}
                />
              </ChartTip>
            )}
          </div>
          <div aria-hidden className="relative mt-1.5 h-4 text-micro leading-none text-dust">
            {ticks
              .filter((tick) => tick.at <= 0.92)
              .map((tick) => (
                <span
                  key={`${tick.label}-${tick.at}`}
                  className="absolute top-0"
                  style={{ left: `${tick.at * 100}%` }}
                >
                  {tick.label}
                </span>
              ))}
          </div>
        </div>
      )}

      <p className="mt-4 text-small text-dust">
        {streak ? (
          <>
            Longest run{year === 'all' ? '' : ` in ${year}`}:{' '}
            <span className="font-semibold text-bone">{plural(streak.days, 'day')}</span>, from{' '}
            {formatDay(streak.start)}. No countdown, no guilt.
          </>
        ) : (
          'No countdown, no guilt.'
        )}
      </p>
    </InsightCard>
  );
};
