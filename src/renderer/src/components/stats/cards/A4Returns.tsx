import { playDayMsOf } from '../../../../../shared/playDay';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import { A4_MIN_BREAKS, type Returns } from '../../../../../shared/domain/insights';
import { chartGroup, drawLine, useInView } from '../../fx/chart';
import {
  formatDay,
  formatShare,
  InsightCard,
  plural,
  useDrilldown,
  type DrilldownItem,
} from '../kit';
import { ChartTip, ChartTipBody, Crosshair } from '../kit/chartHover';
import {
  chartTipPosition,
  hoverDim,
  hoverMark,
  hoverTransition,
  nearestIndex,
  pointerIn,
} from '../kit/chartHoverMath';
import { measuredSinceLabel } from './howYouFinishFormat';
import { a4Point, a4Ready, type HowYouFinishModel } from './howYouFinishAdapter';
import { svgLabel, svgLabelStrong, useChartWidth } from './howYouFinishFormat';
import { CoverNote } from './howYouFinishParts';

// A4 «Pausas y regresos»: si llevas X días sin tocar un juego, ¿vuelves?
// Solo sesiones medidas; cada punto necesita 5 parones para tener cifra.
// Tarjeta secundaria (va en tercios): gráfica baja y, debajo, la portada del
// regreso más largo.

const HEIGHT = 160;
const PAD = { left: 44, right: 16, top: 18, bottom: 30 };

const dayLabel = (days: number): string => (days === 365 ? '1 y' : `${days} d`);

const ReturnChart = ({ r, focus }: { r: Returns; focus: number }): React.JSX.Element => {
  const { width, measure } = useChartWidth();
  const { observe, inView } = useInView();
  const plotW = Math.max(120, width - PAD.left - PAD.right);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const step = plotW / Math.max(1, r.curve.length - 1);
  const x = (index: number): number => PAD.left + index * step;
  const y = (rate: number): number => PAD.top + (1 - rate) * plotH;
  const known = r.curve.map((point, index) => ({ ...point, index })).filter((p) => p.rate !== null);
  const d = known.map((p, i) => `${i === 0 ? 'M' : 'L'} ${x(p.index)} ${y(p.rate!)}`).join(' ');
  // Con poco ancho, una etiqueta de cada dos.
  const every = step < 42 ? 2 : 1;
  const baseY = PAD.top + plotH;

  // El hover común (kit/chartHover): el punto con cifra más cercano en
  // horizontal (toda su franja vertical), con su mira a los dos ejes.
  const [hoveredDays, setHoveredDays] = useState<number | null>(null);
  const hovered = known.find((p) => p.days === hoveredDays) ?? null;
  const pick = (event: React.MouseEvent<SVGSVGElement>): void => {
    const index = nearestIndex(
      known.map((p) => x(p.index)),
      pointerIn(event).x,
    );
    setHoveredDays(index === null ? null : (known[index]?.days ?? null));
  };
  const hx = hovered ? x(hovered.index) : 0;
  const hy = hovered ? y(hovered.rate!) : 0;
  const tip = chartTipPosition(hx, hy, {
    left: PAD.left,
    right: width - PAD.right,
    top: 0,
    bottom: baseY,
  });
  return (
    <div ref={measure} className="relative w-full" onMouseLeave={() => setHoveredDays(null)}>
      <svg
        ref={observe}
        data-inview={inView || undefined}
        width={width}
        height={HEIGHT}
        viewBox={`0 0 ${width} ${HEIGHT}`}
        role="img"
        aria-label="Chance of coming back after X days without playing"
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
        {r.curve.map((point, index) =>
          index % every === 0 || index === r.curve.length - 1 ? (
            <text
              key={point.days}
              x={x(index)}
              y={PAD.top + plotH + 20}
              textAnchor="middle"
              className={svgLabel}
            >
              {dayLabel(point.days)}
            </text>
          ) : null,
        )}
        {hovered && (
          <Crosshair
            x={hx}
            y={hy}
            axisLeft={PAD.left}
            axisBottom={baseY}
            yLabel={formatShare(hovered.rate!)}
            xLabel={dayLabel(hovered.days)}
            xLabelY={baseY + 20}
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
        {known.map((p) => {
          const isHovered = p.days === hovered?.days;
          return (
            <circle
              key={p.days}
              cx={x(p.index)}
              cy={y(p.rate!)}
              r={isHovered ? 6 : p.days === focus ? 5 : 3}
              className={cn(
                hoverTransition,
                hovered && !isHovered && hoverDim,
                isHovered
                  ? hoverMark
                  : p.days === focus
                    ? 'fill-phosphor'
                    : 'fill-panel stroke-phosphor',
              )}
              strokeWidth={1.5}
            />
          );
        })}
        {/* La cifra destacada, fija; con un punto señalado se apaga para no
            competir con la ficha. */}
        {known
          .filter((p) => p.days === focus)
          .map((p) => (
            <text
              key="focus"
              x={x(p.index) + (p.index > r.curve.length / 2 ? -10 : 10)}
              y={y(p.rate!) - 10}
              textAnchor={p.index > r.curve.length / 2 ? 'end' : 'start'}
              className={cn(svgLabelStrong, hoverTransition, hovered && hoverDim)}
            >
              {dayLabel(p.days)} away → back {formatShare(p.rate!)}
            </text>
          ))}
      </svg>
      {hovered && (
        <ChartTip left={tip.left} top={tip.top}>
          <ChartTipBody
            title={`After ${plural(hovered.days, 'day')} away`}
            value={formatShare(hovered.rate!)}
            unit=" came back"
            detail={`${hovered.returned} of ${plural(hovered.atRisk, 'break')} that long`}
          />
        </ChartTip>
      )}
    </div>
  );
};

export const A4Returns = ({ model }: { model: HowYouFinishModel }): React.JSX.Element => {
  const r = model.a4;
  const drilldown = useDrilldown();
  const ready = a4Ready(r);
  const point = a4Point(r);
  const biggest = r.bigReturns[0];
  return (
    <InsightCard
      id="how-you-finish.returns"
      title="Breaks and comebacks"
      coverage={measuredSinceLabel(model.measuredSince)}
      empty={!ready && r.sample.enough}
      insufficientText={
        r.sample.enough ? 'Needs 5 breaks of the same length to show a comeback rate.' : undefined
      }
      sample={{
        n: r.sample.n,
        unit: 'break between sessions',
        unitPlural: 'breaks between sessions',
        min: A4_MIN_BREAKS,
      }}
      conclusion={
        ready && point ? (
          point.returned === 0 ? (
            // Nunca un cero como titular: se dice con palabras y con su muestra.
            <>
              After {plural(point.days, 'day')} without touching a game, you have{' '}
              <b>not come back yet</b>: {plural(point.atRisk, 'break')} that long, all still open.
            </>
          ) : (
            <>
              After {plural(point.days, 'day')} without touching a game, you come back{' '}
              <b>{formatShare(point.rate!)}</b> of the time.
            </>
          )
        ) : undefined
      }
      howCalculated={{
        formula:
          'Each gap between two sessions of the same game is a break that ended in a comeback; the gap from a game’s last session to today is still open. Chance of coming back after X days = breaks of X days or more that ended in a comeback ÷ all breaks of X days or more.',
        sample: `${r.sample.n} breaks of a day or more. A point needs 5 breaks.`,
        exclusions: [
          'Hours typed by hand and imported sessions: they have no clock',
          'Gaps under a day: that is still the same stint',
        ],
      }}
      drilldownLabel="See the comebacks"
      onDrilldown={() => {
        const gaps = [...r.gaps].filter((gap) => gap.days >= 1).sort((a, b) => b.days - a.days);
        const items: DrilldownItem[] = gaps.map((gap) => {
          const game = model.games.get(gap.gameId);
          return {
            key: gap.returnSessionId,
            gameId: gap.gameId,
            title: game?.title ?? 'Unknown game',
            coverUrl: game?.coverUrl ?? null,
            value: plural(Math.floor(gap.days), 'day'),
            detail: `Back on ${formatDay(gap.returnedAt)}`,
            sessions: { day: playDayMsOf(gap.returnedAt) },
          };
        });
        drilldown.open({
          title: 'Your comebacks',
          subtitle: 'Breaks of a day or more between measured sessions, longest first',
          items,
        });
      }}
    >
      <ReturnChart r={r} focus={point?.days ?? -1} />
      {biggest && (
        <section aria-label="Your longest comeback" className="mt-4">
          <h4 className="mb-2 text-small font-semibold text-dust">Longest comeback</h4>
          <CoverNote
            title={model.games.get(biggest.gameId)?.title ?? 'Unknown game'}
            coverUrl={model.games.get(biggest.gameId)?.coverUrl ?? null}
            detail={`Back after ${plural(Math.floor(biggest.days), 'day')}`}
          />
        </section>
      )}
    </InsightCard>
  );
};
