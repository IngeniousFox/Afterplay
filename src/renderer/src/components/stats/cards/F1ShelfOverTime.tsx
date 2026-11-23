import { useMemo, useState } from 'react';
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
import { InsightCard } from '../kit/InsightCard';
import { useDrilldown } from '../kit/drilldown';
import { formatNumber, formatShare } from '../kit/format';
import { plural } from '../kit/phrases';
import { drilldownItemsOf } from './yourHistoryAdapter';
import { TemplateSentence } from './YourHistorySentence';
import { type YourHistoryData } from './yourHistoryData';

// F1 «Your shelf by state»: el estado de cada partida a final de cada mes,
// apilado al 100 %. Sustituye al Backlog flow. Reconstruido con los cambios
// de estado fechados (no con la fecha de alta, que es la de la importación).
// Ver shared/domain/insights/dh/library.ts.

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

const monthLabel = (month: string): string => {
  const [year, m] = month.split('-').map(Number);
  return new Date(year, m - 1, 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
};

export const F1ShelfOverTime = ({ data }: { data: YourHistoryData }): React.JSX.Element => {
  const drilldown = useDrilldown();
  const { observe, inView } = useInView();
  const result = useMemo(() => shelfOverTime(data.dhPlaythroughs), [data.dhPlaythroughs]);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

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
  const shownIndex = activeIndex ?? lastIndex;
  const shown: F1Point | undefined = points[shownIndex];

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
    setActiveIndex(Math.round(fraction * lastIndex));
  };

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
        <div
          className="flex min-h-12 flex-wrap items-end justify-between gap-x-4 gap-y-2 border-b border-line pb-2.5"
          aria-live="polite"
        >
          {shown && (
            <>
              <div>
                <span className="block text-micro font-semibold text-dust">
                  {activeIndex === null ? 'Now' : 'Inspecting'}
                </span>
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
          ref={observe}
          data-inview={inView || undefined}
          className={cn('afterplay-shelf-stage relative mt-4 min-h-44 flex-1', chartGroup)}
          onMouseMove={onMove}
          onMouseLeave={() => setActiveIndex(null)}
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
                  state === 'dropped' ? 'opacity-55' : 'opacity-85',
                )}
              />
            ))}
          </svg>
          {activeIndex !== null && lastIndex > 0 && (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 w-px bg-bone shadow-[0_0_8px_var(--color-bone)]"
              style={{ left: `${(activeIndex / lastIndex) * 100}%` }}
            />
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
                  onFocus={() => setActiveIndex(index)}
                  onBlur={() => setActiveIndex(null)}
                  onMouseEnter={() => setActiveIndex(index)}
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
