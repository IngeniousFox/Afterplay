import { useState } from 'react';
import { cn } from '@/lib/utils';
import {
  C1_MIN_CLOSED,
  C1_SAFE_SHARE,
  type SurvivalCurve,
} from '../../../../../shared/domain/insights';
import { chartGroup, drawLine, useInView } from '../../fx/chart';
import { formatShare, InsightCard, useDrilldown } from '../kit';
import { ChartTip, ChartTipBody, Crosshair } from '../kit/chartHover';
import {
  chartTipPosition,
  hoverDim,
  hoverMark,
  hoverTransition,
  nearestIndex,
  pointerIn,
} from '../kit/chartHoverMath';
import { c1Ready, type HowYouFinishModel } from './howYouFinishAdapter';
import {
  hoursLabel,
  playthroughItems,
  svgLabel,
  svgLabelStrong,
  useChartWidth,
} from './howYouFinishFormat';
import { CoverNote } from './howYouFinishParts';

// C1 «Curva de supervivencia» (Kaplan-Meier sobre el avance frente a HLTB):
// qué parte de tus partidas sigue viva (sin abandonar) tras X % de la
// historia. Las marcas del eje son tus abandonos; la línea discontinua, la
// mediana del avance al abandonar; la verde, el punto a partir del cual casi
// siempre terminas.
//
// Es la pieza principal del capítulo (`variant="feature"`): titular corto,
// la curva a lo ancho y, al lado, las portadas de los abandonos más tempranos
// y más tardíos (sus marcas salen más altas y claras en el eje).

const X_MAX = 150;
const HEIGHT = 290;
const PAD = { left: 44, right: 16, top: 14, bottom: 46 };
/** Cuántos abandonos tempranos y tardíos salen con portada. */
const EXTREMES = 2;

type Drop = SurvivalCurve['drops'][number];

/** Los abandonos más tempranos y más tardíos (sin repetir si hay pocos). */
const extremesOf = (c: SurvivalCurve): { earliest: Drop[]; latest: Drop[] } => {
  const sorted = [...c.drops].sort((a, b) => a.progress - b.progress);
  if (sorted.length <= EXTREMES) return { earliest: sorted, latest: [] };
  const earliest = sorted.slice(0, EXTREMES);
  const latest = sorted.slice(Math.max(EXTREMES, sorted.length - EXTREMES)).reverse();
  return { earliest, latest };
};

const headlineOf = (c: SurvivalCurve): React.ReactNode => (
  <>
    Half the drops by <b>{Math.round(c.medianDropProgress!)}%</b>
  </>
);

const conclusionOf = (c: SurvivalCurve): React.ReactNode => (
  <>
    Progress is your hours against the HowLongToBeat main story.
    {c.safePoint !== null && (
      <>
        {' '}
        Past <b>{c.safePoint}%</b>, a playthrough almost always ends finished.
      </>
    )}
  </>
);

/** Lo que sigue vivo a un avance dado: el último escalón a su izquierda. */
const survivalAt = (c: SurvivalCurve, progress: number): number => {
  let survival = 1;
  for (const step of c.steps) {
    if (step.progress > progress) break;
    survival = step.survival;
  }
  return survival;
};

type Hover = { kind: 'curve'; progress: number; survival: number } | { kind: 'drop'; drop: Drop };

const SurvivalChart = ({
  c,
  marked,
  coverOf,
}: {
  c: SurvivalCurve;
  /** Abandonos con portada al lado: su marca sale más alta. */
  marked: ReadonlySet<string>;
  coverOf: (gameId: string) => string | null;
}): React.JSX.Element => {
  const { width, measure } = useChartWidth();
  const { observe, inView } = useInView();
  const [hovered, setHovered] = useState<Hover | null>(null);
  const plotW = Math.max(120, width - PAD.left - PAD.right);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const x = (progress: number): number => PAD.left + (Math.min(progress, X_MAX) / X_MAX) * plotW;
  const y = (survival: number): number => PAD.top + (1 - survival) * plotH;

  // El hover común (kit/chartHover). Sobre la curva, el avance bajo el
  // puntero (toda la franja vertical), con su mira a los dos ejes; sobre la
  // fila de marcas del eje, el abandono más cercano, con su portada.
  const pick = (event: React.MouseEvent<SVGSVGElement>): void => {
    const pointer = pointerIn(event);
    const plotBottom = PAD.top + plotH;
    if (pointer.y > plotBottom + 2) {
      const index = nearestIndex(
        c.drops.map((drop) => x(drop.progress)),
        pointer.x,
      );
      const drop = index === null ? undefined : c.drops[index];
      if (!drop || Math.abs(x(drop.progress) - pointer.x) > 24) {
        setHovered(null);
        return;
      }
      setHovered((current) =>
        current?.kind === 'drop' && current.drop.playthroughId === drop.playthroughId
          ? current
          : { kind: 'drop', drop },
      );
      return;
    }
    const progress = Math.round(
      Math.min(X_MAX, Math.max(0, ((pointer.x - PAD.left) / plotW) * X_MAX)),
    );
    setHovered((current) =>
      current?.kind === 'curve' && current.progress === progress
        ? current
        : { kind: 'curve', progress, survival: survivalAt(c, progress) },
    );
  };

  let d = `M ${x(0)} ${y(1)}`;
  let previous = 1;
  for (const step of c.steps.slice(1)) {
    if (step.progress > X_MAX) break;
    d += ` H ${x(step.progress)} V ${y(step.survival)}`;
    previous = step.survival;
  }
  d += ` H ${x(X_MAX)}`;
  const last = previous;
  const median = c.medianDropProgress;
  const baseY = PAD.top + plotH;
  const hx =
    hovered?.kind === 'curve'
      ? x(hovered.progress)
      : hovered?.kind === 'drop'
        ? x(hovered.drop.progress)
        : 0;
  const hy = hovered?.kind === 'curve' ? y(hovered.survival) : baseY;
  const tip = chartTipPosition(hx, hy, {
    left: PAD.left,
    right: width - PAD.right,
    top: PAD.top,
    bottom: baseY,
  });
  const progressLabel = (progress: number): string => `${Math.round(progress)}%`;

  return (
    <div ref={measure} className="relative w-full min-w-0" onMouseLeave={() => setHovered(null)}>
      <svg
        ref={observe}
        data-inview={inView || undefined}
        width={width}
        height={HEIGHT}
        viewBox={`0 0 ${width} ${HEIGHT}`}
        role="img"
        aria-label={`Survival curve: ${formatShare(last)} of your playthroughs never get dropped`}
        className={cn('block overflow-visible', chartGroup)}
        onMouseMove={pick}
      >
        {[1, 0.5, 0].map((v) => (
          <g key={v}>
            <line
              x1={PAD.left}
              x2={PAD.left + plotW}
              y1={y(v)}
              y2={y(v)}
              className={v === 0 ? 'stroke-line-strong' : 'stroke-line'}
            />
            <text x={PAD.left - 8} y={y(v) + 4} textAnchor="end" className={svgLabel}>
              {Math.round(v * 100)}%
            </text>
          </g>
        ))}
        {[0, 50, 100, 150].map((p) => (
          <text
            key={p}
            x={x(p)}
            y={baseY + 34}
            textAnchor={p === 0 ? 'start' : p === 150 ? 'end' : 'middle'}
            className={svgLabel}
          >
            {p === 100 ? '100% of HLTB' : p === 150 ? '150%+' : `${p}%`}
          </text>
        ))}
        {/* Tus abandonos, uno por marca, en el eje; los que tienen portada, más altos. */}
        {c.drops.map((drop) => {
          const hot = marked.has(drop.playthroughId);
          const isHovered =
            hovered?.kind === 'drop' && hovered.drop.playthroughId === drop.playthroughId;
          return (
            <rect
              key={drop.playthroughId}
              x={x(drop.progress) - (isHovered ? 2 : 1.5)}
              y={baseY + (hot || isHovered ? 4 : 6)}
              width={isHovered ? 4 : 3}
              height={hot || isHovered ? 16 : 10}
              rx={1}
              className={cn(
                hoverTransition,
                hovered?.kind === 'drop' && !isHovered && hoverDim,
                isHovered ? hoverMark : hot ? 'fill-bone' : 'fill-st-dropped/80',
              )}
            />
          );
        })}
        {c.safePoint !== null && (
          <line
            x1={x(c.safePoint)}
            x2={x(c.safePoint)}
            y1={PAD.top}
            y2={baseY}
            className="stroke-success/70"
            strokeDasharray="2 4"
          />
        )}
        {median !== null && (
          <line
            x1={x(median)}
            x2={x(median)}
            y1={baseY}
            y2={PAD.top}
            className="stroke-phosphor/60"
            strokeDasharray="4 4"
          />
        )}
        {hovered?.kind === 'curve' && (
          <Crosshair
            x={hx}
            y={hy}
            axisLeft={PAD.left}
            axisBottom={baseY}
            yLabel={formatShare(hovered.survival)}
            xLabel={progressLabel(hovered.progress)}
            xLabelY={baseY + 34}
          />
        )}
        <path
          d={d}
          pathLength={1}
          fill="none"
          strokeWidth={2.5}
          strokeLinejoin="round"
          className={cn('stroke-phosphor', drawLine)}
        />
        {hovered?.kind === 'curve' && (
          <circle cx={hx} cy={hy} r={5} className={cn('pointer-events-none', hoverMark)} />
        )}
        <text x={x(X_MAX)} y={y(last) - 8} textAnchor="end" className={svgLabelStrong}>
          {formatShare(last)} never dropped
        </text>
      </svg>
      {hovered?.kind === 'curve' && (
        <ChartTip left={tip.left} top={tip.top}>
          <ChartTipBody
            title={`At ${progressLabel(hovered.progress)} of the main story`}
            value={formatShare(hovered.survival)}
            unit=" still going"
            detail={`${c.drops.filter((drop) => drop.progress <= hovered.progress).length} of ${c.drops.length} drops happen by here`}
          />
        </ChartTip>
      )}
      {hovered?.kind === 'drop' && (
        <ChartTip left={tip.left} top={tip.top}>
          <ChartTipBody
            cover={{ title: hovered.drop.title, coverUrl: coverOf(hovered.drop.gameId) }}
            title={hovered.drop.title}
            value={progressLabel(hovered.drop.progress)}
            unit=" of HLTB"
            detail="Dropped at this point of the main story"
            tone="live"
          />
        </ChartTip>
      )}
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-small text-dust">
        {median !== null && (
          <li className="flex items-center gap-2">
            <span aria-hidden className="h-3 w-0 border-l-2 border-dashed border-phosphor/70" />
            Half of your drops, before {Math.round(median)}%
          </li>
        )}
        {c.safePoint !== null && (
          <li className="flex items-center gap-2">
            <span aria-hidden className="h-3 w-0 border-l-2 border-dotted border-success/80" />
            From {c.safePoint}%, you finish {formatShare(C1_SAFE_SHARE)}+
          </li>
        )}
        <li className="flex items-center gap-2">
          <span aria-hidden className="h-2.5 w-0.75 rounded-[1px] bg-st-dropped/80" />
          One mark per drop
        </li>
        {marked.size > 0 && (
          <li className="flex items-center gap-2">
            <span aria-hidden className="h-3.5 w-0.75 rounded-[1px] bg-bone" />
            The drops with a cover
          </li>
        )}
      </ul>
    </div>
  );
};

const DropList = ({
  heading,
  drops,
  model,
}: {
  heading: string;
  drops: readonly Drop[];
  model: HowYouFinishModel;
}): React.JSX.Element => (
  <section aria-label={heading}>
    <h4 className="mb-2.5 text-small font-semibold text-dust">{heading}</h4>
    <ul className="flex flex-col gap-2.5">
      {drops.map((drop) => (
        <li key={drop.playthroughId}>
          <CoverNote
            title={drop.title}
            coverUrl={model.games.get(drop.gameId)?.coverUrl ?? null}
            detail={`Dropped at ${Math.round(drop.progress)}%`}
          />
        </li>
      ))}
    </ul>
  </section>
);

export const C1SurvivalCurve = ({ model }: { model: HowYouFinishModel }): React.JSX.Element => {
  const c = model.c1;
  const drilldown = useDrilldown();
  const ready = c1Ready(c);
  const { earliest, latest } = extremesOf(c);
  const marked = new Set([...earliest, ...latest].map((drop) => drop.playthroughId));
  return (
    <InsightCard
      id="how-you-finish.survival"
      title="Where playthroughs break"
      variant="feature"
      empty={!ready && c.sample.enough}
      insufficientText={
        c.sample.enough ? 'You have not dropped a game with an HLTB time yet.' : undefined
      }
      sample={{
        n: c.sample.n,
        unit: 'finished or dropped game',
        unitPlural: 'finished or dropped games',
        min: C1_MIN_CLOSED,
      }}
      headline={ready ? headlineOf(c) : undefined}
      conclusion={ready ? conclusionOf(c) : undefined}
      howCalculated={{
        formula: (
          <>
            Progress = hours played ÷ HowLongToBeat main story. Kaplan-Meier curve: a drop ends a
            playthrough at its progress; a finished one never drops; one in progress counts up to
            where it is now (censored).
          </>
        ),
        sample: `${c.completed} finished, ${c.drops.length} dropped and ${c.censored} in progress. The minimum counts only the finished and dropped.`,
        exclusions: [
          `Endless games (${c.endlessExcluded}), counted apart`,
          'Games without an HLTB time',
          'Hours are the playthrough total (measured, imported and typed by hand)',
        ],
      }}
      drilldownLabel="See the drops"
      onDrilldown={() =>
        drilldown.open({
          title: 'Where you dropped them',
          subtitle: 'Dropped playthroughs, by progress against the HLTB main story',
          items: playthroughItems(
            c.drops.map((drop) => drop.playthroughId),
            model.playthroughs,
            model.games,
            (pt) => ({
              value: `${Math.round((pt.hours / (pt.hltbMain ?? 1)) * 100)}%`,
              detail: `Dropped at ${hoursLabel(pt.hours)} of ${hoursLabel(pt.hltbMain ?? 0)}`,
            }),
          ),
        })
      }
    >
      <div className="grid gap-x-10 gap-y-6 min-[1180px]:grid-cols-[minmax(0,1fr)_16rem]">
        <SurvivalChart
          c={c}
          marked={marked}
          coverOf={(gameId) => model.games.get(gameId)?.coverUrl ?? null}
        />
        {earliest.length > 0 && (
          <div className="grid content-start gap-6 max-[1179px]:grid-cols-2 max-[640px]:grid-cols-1">
            <DropList
              heading={latest.length > 0 ? 'Dropped earliest' : 'Your drops'}
              drops={earliest}
              model={model}
            />
            {latest.length > 0 && (
              <DropList heading="Dropped latest" drops={latest} model={model} />
            )}
          </div>
        )}
      </div>
    </InsightCard>
  );
};
