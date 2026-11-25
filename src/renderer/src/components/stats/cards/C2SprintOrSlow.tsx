import { useState } from 'react';
import { cn } from '@/lib/utils';
import {
  C2_LONG_HLTB,
  C2_MIN_GAMES,
  C2_SHORT_HLTB,
  C2_SLOW,
  C2_SPRINT,
  type Pace,
  type PaceClass,
  type PacePoint,
} from '../../../../../shared/domain/insights';
import { chartGroup, chartPaused, useInView } from '../../fx/chart';
import { InsightCard, plural, useDrilldown } from '../kit';
import { ChartTip, ChartTipBody, Crosshair } from '../kit/chartHover';
import {
  chartTipPosition,
  hoverDim,
  hoverMark,
  hoverTransition,
  nearestPoint,
  pointerIn,
} from '../kit/chartHoverMath';
import { c2Ready, type HowYouFinishModel } from './howYouFinishAdapter';
import { hoursLabel, playthroughItems, svgLabel, useChartWidth } from './howYouFinishFormat';
import { CoverNote } from './howYouFinishParts';

// C2 «Sprint o fuego lento»: cada partida terminada con inicio y fin al día
// es un punto (días × horas, en escala logarítmica). Las dos diagonales son
// los umbrales de densidad (1,5 h/día y 0,15 h/día) que la clasifican. Los
// dos extremos (el más denso y el más lento) llevan un aro en la nube y su
// portada al lado.

const PACE_LABEL: Record<PaceClass, string> = {
  sprint: 'Sprint',
  steady: 'Steady',
  slow: 'Slow burn',
};
const PACE_FILL: Record<PaceClass, string> = {
  sprint: 'fill-phosphor',
  steady: 'fill-bone/60',
  slow: 'fill-tube',
};
const PACE_DOT: Record<PaceClass, string> = {
  sprint: 'bg-phosphor',
  steady: 'bg-bone/60',
  slow: 'bg-tube',
};
const PACE_WORDS: Record<PaceClass, string> = {
  sprint: 'in a sprint',
  steady: 'at a steady pace',
  slow: 'slowly',
};

const HEIGHT = 240;
const PAD = { left: 46, right: 14, top: 12, bottom: 34 };

/** «Sprints», «steady runs», «slow burns»: el plural del titular. */
const PACE_PLURAL: Record<PaceClass, string> = {
  sprint: 'sprints',
  steady: 'steady runs',
  slow: 'slow burns',
};

const splitPace = (p: Pace): { short: PaceClass; long: PaceClass } | null =>
  p.short.pace && p.long.pace && p.short.n >= 3 && p.long.n >= 3
    ? { short: p.short.pace, long: p.long.pace }
    : null;

const topPace = (p: Pace): PaceClass =>
  (Object.entries(p.counts) as [PaceClass, number][]).sort((a, b) => b[1] - a[1])[0]![0];

/** Titular corto: «Short: steady. Long: sprint.» o «Mostly slow burns». */
const headlineOf = (p: Pace): React.ReactNode => {
  const split = splitPace(p);
  if (split)
    return (
      <>
        Short: <b>{PACE_LABEL[split.short].toLowerCase()}</b>. Long:{' '}
        <b>{PACE_LABEL[split.long].toLowerCase()}</b>.
      </>
    );
  return (
    <>
      Mostly <b>{PACE_PLURAL[topPace(p)]}</b>
    </>
  );
};

const conclusionOf = (p: Pace): React.ReactNode => {
  const split = splitPace(p);
  if (split)
    return (
      <>
        Games under {C2_SHORT_HLTB}h get finished {PACE_WORDS[split.short]}; games over{' '}
        {C2_LONG_HLTB}h, {PACE_WORDS[split.long]}.
      </>
    );
  return <>Most finished games went {PACE_WORDS[topPace(p)]}.</>;
};

/** El juego más denso y el más lento: los dos extremos de la nube. */
const extremesOf = (p: Pace): { fastest: PacePoint; slowest: PacePoint } | null => {
  if (p.points.length < 2) return null;
  const sorted = [...p.points].sort((a, b) => b.density - a.density);
  return { fastest: sorted[0]!, slowest: sorted[sorted.length - 1]! };
};

const perDay = (density: number): string =>
  density >= 1
    ? `${(Math.round(density * 10) / 10).toFixed(1)}h a day`
    : `${Math.max(1, Math.round(density * 60))} min a day`;

/** Marcas «bonitas» de un eje logarítmico dentro de [lo, hi]. */
const logTicks = (lo: number, hi: number, candidates: readonly number[]): number[] =>
  candidates.filter((value) => value >= lo && value <= hi);

const daysLabel = (days: number): string =>
  days >= 365
    ? `${Math.round(days / 365)} y`
    : days >= 30
      ? `${Math.round(days / 30)} mo`
      : `${days} d`;

const PaceChart = ({
  p,
  marked,
  coverOf,
}: {
  p: Pace;
  /** Los extremos con portada: llevan un aro. */
  marked: ReadonlySet<string>;
  coverOf: (gameId: string) => string | null;
}): React.JSX.Element => {
  const { width, measure } = useChartWidth();
  const { observe, inView } = useInView();
  const [hovered, setHovered] = useState<PacePoint | null>(null);
  const plotW = Math.max(120, width - PAD.left - PAD.right);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const maxDays = Math.max(30, ...p.points.map((pt) => pt.days));
  const maxHours = Math.max(10, ...p.points.map((pt) => pt.hours));
  const minHours = Math.min(1, ...p.points.map((pt) => Math.max(0.25, pt.hours)));
  const lx = (days: number): number =>
    PAD.left + (Math.log(Math.max(1, days)) / Math.log(maxDays)) * plotW;
  const ly = (hours: number): number =>
    PAD.top +
    (1 -
      (Math.log(Math.max(minHours, hours)) - Math.log(minHours)) /
        (Math.log(maxHours) - Math.log(minHours))) *
      plotH;
  const baseY = PAD.top + plotH;
  // Un umbral de densidad h = k·d es una recta en log-log: se recorta al área.
  const densityLine = (k: number): { x1: number; y1: number; x2: number; y2: number } | null => {
    const d1 = Math.max(1, minHours / k);
    const d2 = Math.min(maxDays, maxHours / k);
    if (d2 <= d1) return null;
    return { x1: lx(d1), y1: ly(k * d1), x2: lx(d2), y2: ly(k * d2) };
  };
  const lines = [
    { k: C2_SPRINT, label: `${C2_SPRINT}h/day` },
    { k: C2_SLOW, label: `${C2_SLOW}h/day` },
  ];
  const dayTicks = logTicks(1, maxDays, [1, 7, 30, 90, 365, 730, 1825]);
  const hourTicks = logTicks(minHours, maxHours, [1, 5, 10, 25, 50, 100, 200, 500]);

  // El hover común (kit/chartHover): el punto más cercano al puntero, con su
  // mira a los dos ejes y su ficha; el resto se apaga.
  const pick = (event: React.MouseEvent<SVGSVGElement>): void => {
    const pointer = pointerIn(event);
    const nearest = nearestPoint(
      p.points,
      (point) => ({ x: lx(point.days), y: ly(point.hours) }),
      pointer.x,
      pointer.y,
    );
    setHovered((current) =>
      current?.playthroughId === nearest?.playthroughId ? current : nearest,
    );
  };
  const hx = hovered ? lx(hovered.days) : 0;
  const hy = hovered ? ly(hovered.hours) : 0;
  const tip = chartTipPosition(hx, hy, {
    left: PAD.left,
    right: width - PAD.right,
    top: PAD.top,
    bottom: baseY,
  });

  return (
    <div ref={measure} className="relative w-full" onMouseLeave={() => setHovered(null)}>
      <svg
        ref={observe}
        data-inview={inView || undefined}
        width={width}
        height={HEIGHT}
        viewBox={`0 0 ${width} ${HEIGHT}`}
        role="img"
        aria-label="Days against hours for each finished playthrough"
        className={cn('block overflow-visible', chartGroup)}
        onMouseMove={pick}
      >
        <line
          x1={PAD.left}
          x2={PAD.left + plotW}
          y1={baseY}
          y2={baseY}
          className="stroke-line-strong"
        />
        <line x1={PAD.left} x2={PAD.left} y1={PAD.top} y2={baseY} className="stroke-line-strong" />
        {dayTicks.map((days) => (
          <text key={days} x={lx(days)} y={baseY + 20} textAnchor="middle" className={svgLabel}>
            {daysLabel(days)}
          </text>
        ))}
        {hourTicks.map((hours) => (
          <text
            key={hours}
            x={PAD.left - 8}
            y={ly(hours) + 4}
            textAnchor="end"
            className={svgLabel}
          >
            {hours}h
          </text>
        ))}
        {lines.map(({ k, label }) => {
          const line = densityLine(k);
          if (!line) return null;
          return (
            <g key={k}>
              <line {...line} className="stroke-line-hover" strokeDasharray="4 5" />
              <text x={line.x2 - 4} y={line.y2 + 14} textAnchor="end" className={svgLabel}>
                {label}
              </text>
            </g>
          );
        })}
        {hovered && (
          <Crosshair
            x={hx}
            y={hy}
            axisLeft={PAD.left}
            axisBottom={baseY}
            yLabel={hoursLabel(hovered.hours)}
            xLabel={plural(hovered.days, 'day')}
            xLabelY={baseY + 20}
          />
        )}
        {p.points.map((point, index) => {
          const isHovered = point.playthroughId === hovered?.playthroughId;
          return (
            <circle
              key={point.playthroughId}
              cx={lx(point.days)}
              cy={ly(point.hours)}
              r={isHovered ? 7 : 5}
              className={cn(
                PACE_FILL[point.pace],
                'origin-center animate-pop-in stroke-panel [transform-box:fill-box]',
                chartPaused,
                hoverTransition,
                hovered && !isHovered && hoverDim,
                isHovered && hoverMark,
              )}
              strokeWidth={1.5}
              style={{ animationDelay: `${Math.min(index, 20) * 25}ms` }}
            />
          );
        })}
        {p.points
          .filter((point) => marked.has(point.playthroughId))
          .map((point) => (
            <circle
              key={`ring-${point.playthroughId}`}
              cx={lx(point.days)}
              cy={ly(point.hours)}
              r={10}
              fill="none"
              strokeWidth={1.5}
              className={cn(
                'pointer-events-none stroke-bone/80',
                hoverTransition,
                hovered && hovered.playthroughId !== point.playthroughId && hoverDim,
              )}
            />
          ))}
      </svg>
      {/* La leyenda, fija: antes el juego señalado salía al final de esta
          fila y, al envolver, cambiaba su alto. Ahora va en la ficha. */}
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-small text-dust">
        {(['sprint', 'steady', 'slow'] as PaceClass[]).map((pace) => (
          <li key={pace} className="flex items-center gap-2">
            <span aria-hidden className={cn('size-2.5 rounded-full', PACE_DOT[pace])} />
            {PACE_LABEL[pace]}
            <span className="font-semibold text-bone tabular-nums">{p.counts[pace]}</span>
          </li>
        ))}
      </ul>
      {hovered && (
        <ChartTip left={tip.left} top={tip.top}>
          <ChartTipBody
            cover={{ title: hovered.title, coverUrl: coverOf(hovered.gameId) }}
            title={hovered.title}
            value={hoursLabel(hovered.hours)}
            unit={` in ${plural(hovered.days, 'day')}`}
            detail={`${PACE_LABEL[hovered.pace]} · ${perDay(hovered.density)}`}
          />
        </ChartTip>
      )}
    </div>
  );
};

export const C2SprintOrSlow = ({ model }: { model: HowYouFinishModel }): React.JSX.Element => {
  const p = model.c2;
  const drilldown = useDrilldown();
  const ready = c2Ready(p);
  const extremes = extremesOf(p);
  const marked = new Set(
    extremes ? [extremes.fastest.playthroughId, extremes.slowest.playthroughId] : [],
  );
  return (
    <InsightCard
      id="how-you-finish.pace"
      title="Sprint or slow burn"
      headline={ready ? headlineOf(p) : undefined}
      sample={{
        n: p.sample.n,
        unit: 'finished game with day-precise dates',
        unitPlural: 'finished games with day-precise dates',
        min: C2_MIN_GAMES,
      }}
      conclusion={ready ? conclusionOf(p) : undefined}
      howCalculated={{
        formula: `Days = calendar days from the first start to the last finish, both included. Density = the playthrough’s hours ÷ those days: over ${C2_SPRINT}h a day is a sprint, under ${C2_SLOW} a slow burn, steady in between.`,
        sample: `${p.sample.n} finished playthroughs with both dates to the day.`,
        exclusions: [
          'Endless games',
          'Dates known only to the month, year or not at all',
          'Hours are the playthrough total spread over its days to classify it, never drawn as daily time',
        ],
      }}
      onDrilldown={() =>
        drilldown.open({
          title: 'How fast you finished them',
          subtitle: 'Finished playthroughs with start and finish dates, densest first',
          items: playthroughItems(
            [...p.points].sort((a, b) => b.density - a.density).map((point) => point.playthroughId),
            model.playthroughs,
            model.games,
            (pt) => {
              const point = p.points.find((x) => x.playthroughId === pt.playthroughId)!;
              return {
                value: PACE_LABEL[point.pace],
                detail: `${hoursLabel(point.hours)} in ${point.days} ${point.days === 1 ? 'day' : 'days'}`,
              };
            },
          ),
        })
      }
    >
      <div className="@container">
        <div className="grid gap-x-8 gap-y-5 @2xl:grid-cols-[minmax(0,1fr)_13rem]">
          <PaceChart
            p={p}
            marked={marked}
            coverOf={(gameId) => model.games.get(gameId)?.coverUrl ?? null}
          />
          {extremes && (
            <div className="grid content-start gap-5 @max-2xl:grid-cols-2 @max-sm:grid-cols-1 @2xl:pt-2">
              {(
                [
                  ['Fastest finish', extremes.fastest],
                  ['Slowest burn', extremes.slowest],
                ] as const
              ).map(([heading, point]) => (
                <section key={heading} aria-label={heading}>
                  <h4 className="mb-2 text-small font-semibold text-dust">{heading}</h4>
                  <CoverNote
                    size="md"
                    title={point.title}
                    coverUrl={model.games.get(point.gameId)?.coverUrl ?? null}
                    detail={`${hoursLabel(point.hours)} in ${plural(point.days, 'day')}`}
                    note={perDay(point.density)}
                  />
                </section>
              ))}
            </div>
          )}
        </div>
      </div>
    </InsightCard>
  );
};
