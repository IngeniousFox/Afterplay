import { formatMonthYear } from '../../../../../shared/format';
import { useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import {
  F1_MIN_PLAYTHROUGHS,
  F1_MIN_SNAPSHOT,
  shelfBreakdownAt,
  shelfOverTime,
  type F1Point,
  type ShelfState,
} from '../../../../../shared/domain/insights/dh';
import { chartGroup, growX, useInView } from '../../fx/chart';
import { focusRing } from '../../shell/controls';
import { ChartTip } from '../kit/chartHover';
import { CHART_TIP_WIDTH } from '../kit/chartHoverMath';
import { InsightCard } from '../kit/InsightCard';
import { useDrilldown } from '../kit/drilldown';
import { formatNumber, formatShare } from '../kit/format';
import { plural } from '../kit/phrases';
import { type TipAt } from '../kit/chartHoverMath';
import { tipIn } from '../kit/chartHoverDom';
import { drilldownItemsOf } from './yourHistoryAdapter';
import { TemplateSentence } from './YourHistorySentence';
import { type YourHistoryData } from './yourHistoryData';

// F1 «Your shelf by state»: el estado de cada partida a final de cada mes,
// apilado al 100 %. Sustituye al Backlog flow. Reconstruido con los cambios
// de estado fechados (no con la fecha de alta, que es la de la importación).
// Ver shared/domain/insights/dh/library.ts.
// Hover común (kit/chartHover): una mira vertical en el mes más cercano al
// puntero, con un punto en cada capa y el reparto en una ficha flotante. La
// lectura de encima es fija (hoy).

// De abajo arriba: lo terminado hace de suelo y su crecimiento se lee solo.
const STACK: readonly ShelfState[] = ['completed', 'playing', 'resting', 'dropped'];

const STATE_META: Record<ShelfState, { label: string; fill: string; swatch: string }> = {
  completed: { label: 'Finished', fill: 'fill-st-beaten', swatch: 'bg-st-beaten' },
  playing: { label: 'Playing', fill: 'fill-st-playing', swatch: 'bg-st-playing' },
  resting: { label: 'Resting', fill: 'fill-st-resting', swatch: 'bg-st-resting' },
  dropped: { label: 'Dropped', fill: 'fill-st-dropped', swatch: 'bg-st-dropped' },
};

const W = 1000;
const H = 100;
/** La ficha del mes señalado: título y los cuatro estados. */
const TIP_SIZE = { width: CHART_TIP_WIDTH, height: 116 };

const monthLabel = (month: string): string => {
  const [year, m] = month.split('-').map(Number);
  return formatMonthYear(new Date(year, m - 1, 1));
};

export const F1ShelfOverTime = ({ data }: { data: YourHistoryData }): React.JSX.Element => {
  const drilldown = useDrilldown();
  const { observe, inView } = useInView();
  const result = useMemo(() => shelfOverTime(data.dhPlaythroughs), [data.dhPlaythroughs]);
  const [hovered, setHovered] = useState<{ index: number; tip: TipAt } | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const activeIndex = hovered?.index ?? null;

  // La gráfica empieza cuando la estantería ya tiene unas cuantas partidas:
  // con una o dos, el 100 % salta de un color a otro sin decir nada.
  const points = useMemo(() => {
    const start = result.months.findIndex((p) => p.total >= F1_MIN_SNAPSHOT);
    return start < 0 ? [] : result.months.slice(start);
  }, [result.months]);

  const polygons = useMemo(() => {
    if (points.length === 0) return [];
    const x = (i: number): number => (points.length === 1 ? 0 : (i / (points.length - 1)) * W);
    const base = points.map(() => 0);
    return STACK.map((state) => {
      const bottom = points.map((_, i) => [x(i), H - base[i] * H] as const);
      points.forEach((p, i) => {
        base[i] += p.shares[state];
      });
      const top = points.map((_, i) => [x(i), H - base[i] * H] as const);
      const path = [...top, ...bottom.reverse()]
        .map(([px, py]) => `${px.toFixed(1)},${py.toFixed(2)}`)
        .join(' ');
      return { state, path };
    });
  }, [points]);

  const years = points
    .map((p, index) => ({ p, index }))
    .filter(({ p, index }) => p.month.endsWith('-12') || index === points.length - 1);
  const lastIndex = points.length - 1;
  // La lectura de encima es FIJA (la estantería de hoy): el mes señalado va
  // en la ficha flotante, así la gráfica no se mueve al pasar el ratón.
  const shown: F1Point | undefined = points[lastIndex];
  const pointed: F1Point | undefined = activeIndex !== null ? points[activeIndex] : undefined;

  // La ficha junto a la mira, a media altura de la gráfica.
  const pointAt = (index: number): void => {
    const stage = stageRef.current;
    if (!stage || points.length === 0) return;
    if (hovered?.index === index) return;
    const { width, height } = stage.getBoundingClientRect();
    const x = lastIndex > 0 ? (index / lastIndex) * width : 0;
    setHovered({ index, tip: tipIn(stage, x, height / 2, TIP_SIZE) });
  };

  const openSnapshot = (point: F1Point): void => {
    const items = STACK.flatMap((state) =>
      shelfBreakdownAt(data.dhPlaythroughs, point.month, state).map((ptId) => ({
        key: ptId,
        gameId: data.playthroughOwner.get(ptId) ?? '',
        value: STATE_META[state].label,
      })),
    );
    drilldown.open({
      title: `Your shelf at the end of ${monthLabel(point.month)}`,
      subtitle: 'Each playthrough in its last dated state that month',
      items: drilldownItemsOf(data.games, items),
    });
  };

  const onMove = (event: React.MouseEvent<HTMLDivElement>): void => {
    if (points.length === 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const fraction = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    pointAt(Math.round(fraction * lastIndex));
  };
  // Dónde corta la mira cada capa (de abajo arriba), en % del alto.
  const layerTops = pointed
    ? STACK.reduce<{ state: ShelfState; top: number }[]>((acc, state) => {
        const below = acc.length > 0 ? 100 - acc[acc.length - 1]!.top : 0;
        acc.push({ state, top: 100 - (below + pointed.shares[state] * 100) });
        return acc;
      }, [])
    : [];

  const s = result.sentence;
  const yearStep = years.length > 9 ? 2 : 1;

  return (
    <InsightCard
      id="your-history.shelf"
      title="Your shelf by state"
      coverage="Rebuilt from dated state changes, not from when games were added"
      conclusion={<TemplateSentence template={s.template} values={s.values} />}
      sample={{
        n: result.n,
        unit: 'dated playthrough',
        min: F1_MIN_PLAYTHROUGHS,
      }}
      empty={points.length === 0}
      insufficientText={
        points.length === 0 && result.enough
          ? `Needs a month with ${F1_MIN_SNAPSHOT} dated playthroughs to show this.`
          : undefined
      }
      howCalculated={{
        formula:
          'At the end of every month, each playthrough takes the state of its last dated change: started is playing, finished, dropped, and paused or resting. The chart stacks them to 100%.',
        sample: `${plural(result.n, 'playthrough')} with a state change dated to the month. The chart starts once ${F1_MIN_SNAPSHOT} are on the shelf.`,
        exclusions: [
          `Endless games (${result.endlessExcluded}): they never finish, so they would only add to playing.`,
          `Playthroughs with no change dated to the month (${result.undated}).`,
          'The date a game was added: for an imported library it is the import day.',
        ],
      }}
      onDrilldown={shown ? () => openSnapshot(points[lastIndex]) : undefined}
      drilldownLabel="See the shelf today"
    >
      <div className="flex h-full flex-col">
        <div className="flex min-h-12 flex-wrap items-end justify-between gap-x-4 gap-y-2 border-b border-line pb-2.5">
          {shown && (
            <>
              <div>
                <span className="block text-micro font-semibold text-dust">Now</span>
                <strong className="block text-small font-semibold text-bone">
                  {monthLabel(shown.month)}
                </strong>
              </div>
              <dl className="flex flex-wrap justify-end gap-x-4 gap-y-1">
                {STACK.map((state) => (
                  <div key={state} className="flex items-baseline gap-1.5">
                    <dt className="inline-flex items-center gap-1.5 text-micro text-dust">
                      <i
                        className={cn('size-2.5 rounded-xs', STATE_META[state].swatch)}
                        aria-hidden
                      />
                      {STATE_META[state].label}
                    </dt>
                    <dd className="text-small font-semibold text-bone tabular-nums">
                      {formatShare(shown.shares[state])}
                      <span className="ml-1 font-normal text-dust">
                        {formatNumber(shown.counts[state])}
                      </span>
                    </dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </div>

        <div
          ref={(node) => {
            stageRef.current = node;
            return observe(node);
          }}
          data-inview={inView || undefined}
          className={cn('afterplay-shelf-stage relative mt-4 min-h-44 flex-1', chartGroup)}
          onMouseMove={onMove}
          onMouseLeave={() => setHovered(null)}
        >
          <svg
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            className={cn('block size-full overflow-hidden rounded-sm', growX)}
            role="img"
            aria-label={`Share of playthroughs by state, ${points[0] ? monthLabel(points[0].month) : ''} to ${shown ? monthLabel(points[lastIndex].month) : ''}`}
          >
            {polygons.map(({ state, path }) => (
              <polygon
                key={state}
                points={path}
                className={cn(
                  STATE_META[state].fill,
                  'transition-opacity duration-150 motion-reduce:transition-none',
                  // Con un mes señalado, las capas se apagan un poco: la mira
                  // y sus puntos mandan.
                  activeIndex !== null
                    ? state === 'dropped'
                      ? 'opacity-35'
                      : 'opacity-55'
                    : state === 'dropped'
                      ? 'opacity-55'
                      : 'opacity-85',
                )}
              />
            ))}
          </svg>
          {/* La mira: una línea de fósforo en el mes señalado, con un punto
              donde corta cada capa. */}
          {activeIndex !== null && lastIndex > 0 && (
            <>
              <span
                aria-hidden
                data-chart-crosshair
                className="pointer-events-none absolute inset-y-0 w-0 border-l border-dashed border-phosphor/70"
                style={{ left: `${(activeIndex / lastIndex) * 100}%` }}
              />
              {layerTops
                .filter(({ state }) => (pointed?.shares[state] ?? 0) > 0)
                .map(({ state, top }) => (
                  <span
                    key={state}
                    aria-hidden
                    className={cn(
                      'pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-panel',
                      STATE_META[state].swatch,
                    )}
                    style={{ left: `${(activeIndex / lastIndex) * 100}%`, top: `${top}%` }}
                  />
                ))}
            </>
          )}
          {hovered && pointed && (
            <ChartTip left={hovered.tip.left} top={hovered.tip.top} minHeight={TIP_SIZE.height}>
              <div className="w-full min-w-0">
                <strong className="block text-small leading-tight font-semibold text-bone">
                  {monthLabel(pointed.month)}
                </strong>
                <dl className="mt-1.5 grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-2 gap-y-0.5">
                  {[...STACK].reverse().map((state) => (
                    <div key={state} className="col-span-3 grid grid-cols-subgrid items-baseline">
                      <dt className="inline-flex items-center gap-1.5 text-micro text-dust">
                        <i
                          className={cn('size-2 rounded-xs', STATE_META[state].swatch)}
                          aria-hidden
                        />
                        {STATE_META[state].label}
                      </dt>
                      <dd className="text-right text-small font-semibold text-phosphor tabular-nums">
                        {formatShare(pointed.shares[state])}
                      </dd>
                      <dd className="text-right text-micro text-dust tabular-nums">
                        {formatNumber(pointed.counts[state])}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </ChartTip>
          )}
        </div>

        <div className="relative mt-2 h-5">
          {years
            .filter(
              ({ index }, i) =>
                index === lastIndex ||
                (i % yearStep === 0 && lastIndex > 0 && (lastIndex - index) / lastIndex > 0.1),
            )
            .map(({ p, index }) => {
              const left = lastIndex > 0 ? (index / lastIndex) * 100 : 0;
              const isLast = index === lastIndex;
              const isFirst = left < 3 && !isLast;
              return (
                <button
                  key={p.month}
                  type="button"
                  onFocus={() => pointAt(index)}
                  onBlur={() => setHovered(null)}
                  onMouseEnter={() => pointAt(index)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => openSnapshot(p)}
                  aria-label={`Your shelf at the end of ${monthLabel(p.month)}. See the games`}
                  className={cn(
                    'absolute top-0 -translate-x-1/2 rounded-xs px-0.5 text-micro text-dust tabular-nums',
                    'transition-colors duration-150 hover:text-bone',
                    isLast && '-translate-x-full',
                    isFirst && 'translate-x-0',
                    focusRing,
                  )}
                  style={{ left: `${left}%` }}
                >
                  {isLast ? 'Now' : p.month.slice(0, 4)}
                </button>
              );
            })}
        </div>
      </div>
    </InsightCard>
  );
};
