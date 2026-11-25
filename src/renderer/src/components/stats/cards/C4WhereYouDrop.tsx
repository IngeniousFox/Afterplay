import { useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import {
  C4_MIN_CLOSED,
  C4_MIN_GROUP,
  closedSplit,
  type DropDimension,
  type DropRates,
} from '../../../../../shared/domain/insights';
import { chartGroup, chartPaused, useInView } from '../../fx/chart';
import { formatShare, InsightCard, useDrilldown } from '../kit';
import { ChartTip, ChartTipBody } from '../kit/chartHover';
import { hoverDim } from '../kit/chartHoverMath';
import { tipBeside, type TipAt } from '../kit/chartHoverMath';
import { boxIn } from '../kit/chartHoverDom';
import { c4Ready, type HowYouFinishModel } from './howYouFinishAdapter';
import { outcomeWord, playthroughItems } from './howYouFinishFormat';

// C4 «Dónde abandonas»: tasa de abandono por género, origen y plataforma
// frente a tu media, con su intervalo al 95 % (el de Wilson de la tasa de
// terminados, `RateGroup.interval`, dado la vuelta: abandono = 1 − terminados).

const DIMENSION: Record<DropDimension, string> = {
  genre: 'Genre',
  origin: 'Origin',
  platform: 'Platform',
};

const ROWS = 7;

const conclusionOf = (d: DropRates): React.ReactNode => {
  if (!d.worst)
    return (
      <>
        About the same everywhere: <b>{formatShare(d.meanDropRate)}</b> of your games get dropped.
      </>
    );
  const factor =
    d.worst.vsMean >= 2
      ? 'more than twice'
      : `${(Math.round(d.worst.vsMean * 10) / 10).toFixed(1)}×`;
  return (
    <>
      {d.worst.key} games: dropped <b>{factor}</b> as often as your average (
      {formatShare(d.worst.dropRate)} vs {formatShare(d.meanDropRate)}).
    </>
  );
};

const DropDots = ({ d }: { d: DropRates }): React.JSX.Element => {
  const { observe, inView } = useInView();
  const groups = d.groups.slice(0, ROWS);
  const max = Math.min(
    1,
    Math.max(0.2, d.meanDropRate, ...groups.map((g) => 1 - g.interval.lo)) * 1.05,
  );
  const pos = (rate: number): string => `${(Math.min(rate, max) / max) * 100}%`;
  // El hover común (kit/chartHover): toda la fila señala su grupo; la ficha
  // dice lo que la fila no escribe (cuántos, y el intervalo al 95 %).
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [hovered, setHovered] = useState<{ index: number; tip: TipAt } | null>(null);
  const pointAt = (index: number, row: Element): void => {
    const stage = stageRef.current;
    const dot = row.querySelector('[data-drop-dot]');
    if (!stage || !dot || hovered?.index === index) return;
    // Debajo de la fila (o encima), centrada en su punto: a un lado taparía
    // el rótulo o la cifra de la propia fila.
    setHovered({
      index,
      tip: tipBeside(boxIn(row, stage), boxIn(dot, stage).cx, {
        width: stage.clientWidth,
        top: 0,
        bottom: stage.clientHeight,
      }),
    });
  };
  const pointed = hovered ? groups[hovered.index] : undefined;
  return (
    <div ref={stageRef} className="relative" onMouseLeave={() => setHovered(null)}>
      <ul
        ref={observe}
        data-inview={inView || undefined}
        aria-label="Drop rate by group, against your average"
        className={cn(
          'grid grid-cols-[minmax(7rem,max-content)_minmax(6rem,1fr)_auto] items-center gap-x-3 gap-y-2.5',
          chartGroup,
        )}
      >
        {groups.map((group, index) => {
          const above = group.dropRate > d.meanDropRate;
          const isHovered = hovered?.index === index;
          return (
            <li
              key={`${group.dimension}-${group.key}`}
              onMouseEnter={(event) => pointAt(index, event.currentTarget)}
              className={cn(
                'col-span-3 grid grid-cols-subgrid items-center',
                'transition-opacity duration-150 motion-reduce:transition-none',
                hovered && !isHovered && hoverDim,
              )}
            >
              <span className="min-w-0 text-small leading-tight text-bone">
                {group.key}
                <span className="block text-micro text-dust">
                  {DIMENSION[group.dimension]} · {group.n} games
                </span>
              </span>
              <span className="relative h-4" aria-hidden>
                <span className="absolute inset-x-0 top-1/2 h-px bg-line" />
                <span
                  className="absolute top-1/2 h-0.75 -translate-y-1/2 rounded-full bg-bone/30"
                  style={{
                    left: pos(1 - group.interval.hi),
                    width: `calc(${pos(1 - group.interval.lo)} - ${pos(1 - group.interval.hi)})`,
                  }}
                />
                <span
                  className="absolute inset-y-[-4px] w-0 border-l border-dashed border-dust"
                  style={{ left: pos(d.meanDropRate) }}
                />
                <span
                  data-drop-dot
                  className={cn(
                    'absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full',
                    above ? 'bg-live' : 'bg-st-beaten',
                    isHovered &&
                      'size-3.5 shadow-[0_0_0_2px_var(--color-phosphor),0_0_10px_var(--color-phosphor)]',
                    'animate-pop-in',
                    chartPaused,
                  )}
                  style={{ left: pos(group.dropRate), animationDelay: `${index * 50}ms` }}
                />
              </span>
              <span className="text-right text-small font-semibold text-bone tabular-nums">
                {formatShare(group.dropRate)}
              </span>
            </li>
          );
        })}
      </ul>
      {hovered && pointed && (
        <ChartTip left={hovered.tip.left} top={hovered.tip.top}>
          <ChartTipBody
            title={`${DIMENSION[pointed.dimension]}: ${pointed.key}`}
            value={formatShare(pointed.dropRate)}
            unit=" dropped"
            detail={`${pointed.dropped} of ${pointed.n} · 95% range ${formatShare(1 - pointed.interval.hi)}–${formatShare(1 - pointed.interval.lo)}`}
            tone={pointed.dropRate > d.meanDropRate ? 'live' : 'success'}
          />
        </ChartTip>
      )}
      <p className="mt-2 flex items-center gap-2 text-small text-dust">
        <span aria-hidden className="h-3 w-0 border-l border-dashed border-dust" />
        Your average, {formatShare(d.meanDropRate)}. The pale band is the 95% range.
      </p>
    </div>
  );
};

export const C4WhereYouDrop = ({ model }: { model: HowYouFinishModel }): React.JSX.Element => {
  const d = model.c4;
  const drilldown = useDrilldown();
  const ready = c4Ready(d);
  return (
    <InsightCard
      id="how-you-finish.drop-rates"
      title="Where you drop games"
      empty={!ready && d.sample.enough}
      insufficientText={
        d.sample.enough
          ? `Needs ${C4_MIN_GROUP} finished or dropped games in one genre, origin or platform to show this.`
          : undefined
      }
      sample={{
        n: d.sample.n,
        unit: 'finished or dropped game',
        unitPlural: 'finished or dropped games',
        min: C4_MIN_CLOSED,
      }}
      conclusion={ready ? conclusionOf(d) : undefined}
      howCalculated={{
        formula:
          'Drop rate = dropped ÷ (finished + dropped) in each genre, origin and platform, against your overall rate. A game counts in every genre it has.',
        sample: `${d.sample.n} finished or dropped games. A group needs ${C4_MIN_GROUP}; ${d.smallGroups} groups are too small to show.`,
        exclusions: [
          `Endless games (${d.endlessExcluded} closed), counted apart`,
          'Games in progress',
        ],
      }}
      drilldownLabel={d.worst ? `See ${d.worst.key}` : 'See the games'}
      onDrilldown={() => {
        const ids = d.worst
          ? d.worst.playthroughIds
          : closedSplit(model.playthroughs).closed.map((item) => item.pt.playthroughId);
        drilldown.open({
          title: d.worst
            ? `${DIMENSION[d.worst.dimension]}: ${d.worst.key}`
            : 'Finished and dropped',
          subtitle: 'The closed playthroughs behind the rate',
          items: playthroughItems(ids, model.playthroughs, model.games, (pt) => ({
            value: outcomeWord(pt),
            detail: [pt.genres[0], pt.origin, pt.playedPlatform].filter(Boolean).join(' · '),
          })),
        });
      }}
    >
      <DropDots d={d} />
    </InsightCard>
  );
};
