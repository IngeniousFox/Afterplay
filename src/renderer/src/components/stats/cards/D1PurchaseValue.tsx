import { useCallback, useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import {
  purchaseValue,
  type D1Point,
  type D1Result,
} from '../../../../../shared/domain/insights/dh/money';
import type { StatsInsights } from '../../../../../shared/domain/statsInsights';
import { chartGroup, chartPaused, useInView } from '../../fx/chart';
import { InsightCard } from '../kit/InsightCard';
import { useDrilldown } from '../kit/drilldown';
import { formatHours, formatMoney, formatNumber } from '../kit/format';
import { SentenceText } from './costsCabinetText';
import { gamesById, spendCurrencyOf, toDhPlaythroughs, toDhPurchases } from './whatItCostsAdapter';

// D1 «EL VALOR DE CADA COMPRA» (estrella del capítulo): cada juego con gasto y
// horas es un punto de una dispersión log-log, dinero (x) frente a horas (y),
// con diagonales de €/h constante. Al lado, las mejores compras por hora y las
// más caras. Las horas son todas las registradas (medidas + sin reloj): el
// coste se amortiza con todo lo jugado. Lo comprado y nunca jugado no tiene
// €/h y va aparte, en una línea.

const HEIGHT = 280;
const PAD = { left: 52, right: 18, top: 14, bottom: 34 };

const tickLabelMoney = (power: number): string =>
  power < 0 ? `€${10 ** power}` : `€${formatNumber(10 ** power)}`;
const tickLabelHours = (power: number): string =>
  power < 0 ? `${Math.round(60 * 10 ** power)}m` : `${formatNumber(10 ** power)}h`;
const diagonalLabel = (rate: number): string => `€${rate}/h`;

const range = (from: number, to: number): number[] =>
  Array.from({ length: to - from + 1 }, (_, index) => from + index);

const Scatter = ({ result }: { result: D1Result }): React.JSX.Element => {
  const [width, setWidth] = useState(640);
  const [hovered, setHovered] = useState<D1Point | null>(null);
  const { observe, inView } = useInView();
  // Unidades del SVG = píxeles: los rótulos no encogen con la tarjeta.
  const measure = useCallback((node: SVGSVGElement | null) => {
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setWidth(entry.contentRect.width);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const [sx0, sx1] = result.domain.spend;
  const [hy0, hy1] = result.domain.hours;
  const innerW = Math.max(1, width - PAD.left - PAD.right);
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const x = (spend: number): number =>
    PAD.left + ((Math.log10(spend) - sx0) / (sx1 - sx0)) * innerW;
  const y = (hours: number): number =>
    PAD.top + innerH - ((Math.log10(hours) - hy0) / (hy1 - hy0)) * innerH;

  const best = result.bestValue[0];
  const priciest = result.mostExpensive[0];
  const marked = new Set([best?.gameId, priciest?.gameId]);
  // Los marcados encima de los demás.
  const points = [...result.points].sort(
    (a, b) => Number(marked.has(a.gameId)) - Number(marked.has(b.gameId)),
  );
  const shown = hovered ?? best;

  // Cada diagonal €/h: horas = gasto / tarifa. Se recorta al área.
  const diagonals = result.diagonals.map((rate) => {
    const xMin = 10 ** sx0;
    const xMax = 10 ** sx1;
    const yMin = 10 ** hy0;
    const yMax = 10 ** hy1;
    const fromSpend = Math.max(xMin, rate * yMin);
    const toSpend = Math.min(xMax, rate * yMax);
    if (fromSpend >= toSpend) return null;
    return {
      rate,
      x1: x(fromSpend),
      y1: y(fromSpend / rate),
      x2: x(toSpend),
      y2: y(toSpend / rate),
    };
  });

  return (
    <div className="min-w-0">
      <div
        className="mb-2 flex min-h-10 flex-wrap items-end justify-between gap-x-4 gap-y-1 border-b border-line pb-2"
        aria-live="polite"
      >
        {shown ? (
          <>
            <div className="min-w-0">
              <span className="block text-micro font-semibold text-dust">
                {hovered ? 'Inspecting' : 'Best value'}
              </span>
              <strong className="block text-small font-semibold break-words text-bone">
                {shown.title}
              </strong>
            </div>
            <div className="text-right">
              <strong className="block font-display text-[20px] leading-none font-bold text-tube tabular-nums">
                {formatMoney(shown.costPerHour)}/h
              </strong>
              <small className="mt-0.5 block text-micro text-dust tabular-nums">
                {formatMoney(shown.spend)} · {formatHours(shown.hours)}
              </small>
            </div>
          </>
        ) : null}
      </div>
      <div
        ref={observe}
        data-inview={inView || undefined}
        className={cn('relative', chartGroup)}
        onMouseLeave={() => setHovered(null)}
      >
        <svg
          ref={measure}
          viewBox={`0 0 ${width} ${HEIGHT}`}
          className="block w-full"
          role="img"
          aria-label="Money spent against hours played per game, both on logarithmic scales"
        >
          {range(hy0, hy1).map((power) => (
            <g key={`h${power}`}>
              <line
                x1={PAD.left}
                x2={PAD.left + innerW}
                y1={y(10 ** power)}
                y2={y(10 ** power)}
                stroke="var(--color-line)"
              />
              <text
                x={PAD.left - 8}
                y={y(10 ** power) + 4}
                textAnchor="end"
                className="fill-dust text-[12px] tabular-nums"
              >
                {tickLabelHours(power)}
              </text>
            </g>
          ))}
          {range(sx0, sx1).map((power) => (
            <g key={`s${power}`}>
              <line
                x1={x(10 ** power)}
                x2={x(10 ** power)}
                y1={PAD.top}
                y2={PAD.top + innerH}
                stroke="var(--color-line)"
              />
              <text
                x={x(10 ** power)}
                y={HEIGHT - 12}
                textAnchor={power === sx1 ? 'end' : power === sx0 ? 'start' : 'middle'}
                className="fill-dust text-[12px] tabular-nums"
              >
                {tickLabelMoney(power)}
              </text>
            </g>
          ))}
          {diagonals.map(
            (line) =>
              line && (
                <line
                  key={line.rate}
                  x1={line.x1}
                  y1={line.y1}
                  x2={line.x2}
                  y2={line.y2}
                  stroke="var(--color-edge)"
                  strokeDasharray="4 5"
                  strokeWidth={1}
                />
              ),
          )}
          {points.map((point, index) => {
            const isBest = point.gameId === best?.gameId;
            const isPriciest = point.gameId === priciest?.gameId;
            const isHovered = point.gameId === hovered?.gameId;
            return (
              <circle
                key={point.gameId}
                cx={x(point.spend)}
                cy={y(point.hours)}
                r={isBest || isPriciest || isHovered ? 6 : 4.5}
                onMouseEnter={() => setHovered(point)}
                className={cn(
                  'origin-center animate-pop-in [transform-box:fill-box]',
                  chartPaused,
                  'transition-[r,fill-opacity] duration-150 motion-reduce:transition-none',
                  isBest
                    ? 'fill-success [filter:drop-shadow(0_0_5px_var(--color-success))]'
                    : isPriciest
                      ? 'fill-live [filter:drop-shadow(0_0_5px_var(--color-live))]'
                      : isHovered
                        ? 'fill-bone'
                        : 'fill-tube/55 hover:fill-tube',
                )}
                style={{ animationDelay: `${Math.min(index, 40) * 12}ms` }}
              >
                <title>
                  {`${point.title}: ${formatMoney(point.spend)}, ${formatHours(point.hours)}, ${formatMoney(point.costPerHour)}/h`}
                </title>
              </circle>
            );
          })}
          {/* Los rótulos €/h van ENCIMA de los puntos (con su halo del color
              del panel): en una biblioteca real los mejores precios por hora
              se apiñan justo donde acaba la diagonal más barata. */}
          {diagonals.map(
            (line) =>
              line && (
                <text
                  key={line.rate}
                  x={line.x2 - 4}
                  y={line.y2 + 14}
                  textAnchor="end"
                  stroke="var(--color-panel)"
                  strokeWidth={4}
                  strokeLinejoin="round"
                  paintOrder="stroke"
                  className="pointer-events-none fill-dust text-[12px] tabular-nums"
                >
                  {diagonalLabel(line.rate)}
                </text>
              ),
          )}
        </svg>
      </div>
    </div>
  );
};

const ValueList = ({
  title,
  points,
  tone,
}: {
  title: string;
  points: readonly D1Point[];
  tone: 'success' | 'live';
}): React.JSX.Element => (
  <div className="min-w-0">
    <h4 className="text-small font-semibold text-dust">{title}</h4>
    <ol className="mt-2 flex flex-col gap-1.5">
      {points.map((point) => (
        <li key={point.gameId} className="flex min-w-0 items-baseline justify-between gap-3">
          <span className="min-w-0 text-body break-words text-bone">{point.title}</span>
          <span
            className={cn(
              'flex-none text-small font-semibold tabular-nums',
              tone === 'success' ? 'text-success' : 'text-live',
            )}
          >
            {formatMoney(point.costPerHour)}/h
          </span>
        </li>
      ))}
    </ol>
  </div>
);

export const D1PurchaseValue = ({ insights }: { insights: StatsInsights }): React.JSX.Element => {
  const drilldown = useDrilldown();
  const { result, games } = useMemo(
    () => ({
      result: purchaseValue(toDhPurchases(insights), toDhPlaythroughs(insights), {
        currency: spendCurrencyOf(insights),
      }),
      games: gamesById(insights),
    }),
    [insights],
  );

  const openDrilldown = (): void =>
    drilldown.open({
      title: 'The value of each purchase',
      subtitle: 'Games with spending and hours, cheapest per hour first',
      items: [...result.points]
        .sort((a, b) => a.costPerHour - b.costPerHour || a.gameId.localeCompare(b.gameId))
        .map((point) => ({
          key: point.gameId,
          gameId: point.gameId,
          title: point.title,
          coverUrl: games.get(point.gameId)?.coverUrl ?? null,
          value: `${formatMoney(point.costPerHour)}/h`,
          detail: `${formatMoney(point.spend)} over ${formatHours(point.hours)}${point.endless ? ' · endless' : ''}`,
        })),
    });

  return (
    <InsightCard
      id="what-it-costs.purchase-value"
      title="The value of each purchase"
      conclusion={<SentenceText sentence={result.sentence} plain={['title']} />}
      sample={{
        n: result.n,
        unit: 'game with spending and hours',
        unitPlural: 'games with spending and hours',
        min: result.min,
      }}
      insufficientText={result.sentence.text}
      howCalculated={{
        formula:
          'Cost per hour = everything you spent on a game ÷ all the hours logged for it (measured sessions plus hours without a clock). Both axes are logarithmic; the dashed lines are constant cost per hour.',
        exclusions: [
          `Games you paid for but never played (${formatNumber(result.unplayed.gameIds.length)}, ${formatMoney(result.unplayed.spend)}): no cost per hour without hours`,
          'Games with hours but no spending logged',
        ],
      }}
      onDrilldown={openDrilldown}
      aside={
        result.overallCostPerHour !== null ? (
          <span>
            Overall{' '}
            <b className="font-semibold text-bone">{formatMoney(result.overallCostPerHour)}/h</b>
          </span>
        ) : undefined
      }
    >
      <div className="grid gap-6 min-[1180px]:grid-cols-[minmax(0,1fr)_minmax(240px,320px)]">
        <Scatter result={result} />
        <div className="grid content-start gap-5 min-[700px]:grid-cols-2 min-[1180px]:grid-cols-1 min-[1180px]:pt-12">
          <ValueList title="Best value" points={result.bestValue.slice(0, 3)} tone="success" />
          <ValueList
            title="Priciest per hour"
            points={result.mostExpensive.slice(0, 3)}
            tone="live"
          />
          {result.unplayed.gameIds.length > 0 && (
            <p className="col-span-full text-small text-dust">
              Plus {formatMoney(result.unplayed.spend)} on{' '}
              {formatNumber(result.unplayed.gameIds.length)}{' '}
              {result.unplayed.gameIds.length === 1 ? 'game' : 'games'} you haven&apos;t played yet.
            </p>
          )}
        </div>
      </div>
    </InsightCard>
  );
};
