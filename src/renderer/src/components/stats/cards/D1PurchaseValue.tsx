import { useCallback, useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import {
  purchaseValue,
  type D1Point,
  type D1Result,
} from '../../../../../shared/domain/insights/dh/money';
import type { StatsInsights } from '../../../../../shared/domain/statsInsights';
import { chartGroup, chartPaused, useInView } from '../../fx/chart';
import { CoverThumb } from '../kit/CoverStrip';
import { InsightCard } from '../kit/InsightCard';
import { useDrilldown } from '../kit/drilldown';
import { formatHours, formatMoney, formatNumber } from '../kit/format';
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

// Hasta dónde "agarra" el puntero un punto. Los puntos miden 9 px y hay
// cientos: se elige el MÁS CERCANO al cursor en vez de exigir pisarlo.
const HOVER_RADIUS = 28;
// La ficha flotante: ancho fijo para que no baile con el título.
const TIP_W = 232;
const TIP_H = 76;

const Scatter = ({
  result,
  covers,
}: {
  result: D1Result;
  covers: ReadonlyMap<string, string | null>;
}): React.JSX.Element => {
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
  // El punto más cercano al puntero, dentro de HOVER_RADIUS. Las coordenadas
  // del SVG son píxeles (viewBox = ancho medido), así que basta el rectángulo.
  const pick = (event: React.MouseEvent<SVGSVGElement>): void => {
    const box = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - box.left;
    const py = event.clientY - box.top;
    let nearest: D1Point | null = null;
    let nearestDistance = HOVER_RADIUS;
    for (const point of result.points) {
      const distance = Math.hypot(x(point.spend) - px, y(point.hours) - py);
      if (distance < nearestDistance) {
        nearest = point;
        nearestDistance = distance;
      }
    }
    setHovered((current) => (current?.gameId === nearest?.gameId ? current : nearest));
  };
  const hx = hovered ? x(hovered.spend) : 0;
  const hy = hovered ? y(hovered.hours) : 0;
  // La ficha se pone al lado del punto que tenga sitio, sin salirse del área.
  const tipLeft = hx + 14 + TIP_W > width - PAD.right ? hx - 14 - TIP_W : hx + 14;
  const tipTop = Math.min(Math.max(hy - TIP_H / 2, PAD.top), PAD.top + innerH - TIP_H);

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
      {/* Una línea FIJA: antes aquí salía el juego señalado y, al aparecer su
          texto, la gráfica entera bajaba unos píxeles. Ahora el detalle va en
          una ficha flotante sobre la propia nube. */}
      <p className="mb-2 border-b border-line pb-2 text-small text-dust">
        Each dot is a game; the dashed lines mark constant cost per hour. Point at one to see it.
      </p>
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
          onMouseMove={pick}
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
          {hovered && (
            <g className="pointer-events-none">
              <line
                x1={PAD.left}
                x2={hx}
                y1={hy}
                y2={hy}
                stroke="var(--color-phosphor)"
                strokeOpacity={0.55}
                strokeDasharray="2 4"
              />
              <line
                x1={hx}
                x2={hx}
                y1={hy}
                y2={PAD.top + innerH}
                stroke="var(--color-phosphor)"
                strokeOpacity={0.55}
                strokeDasharray="2 4"
              />
              <text
                x={PAD.left - 8}
                y={hy + 4}
                textAnchor="end"
                stroke="var(--color-panel)"
                strokeWidth={5}
                strokeLinejoin="round"
                paintOrder="stroke"
                className="fill-phosphor text-[12px] font-semibold tabular-nums"
              >
                {formatHours(hovered.hours)}
              </text>
              <text
                x={hx}
                y={HEIGHT - 12}
                textAnchor="middle"
                stroke="var(--color-panel)"
                strokeWidth={5}
                strokeLinejoin="round"
                paintOrder="stroke"
                className="fill-phosphor text-[12px] font-semibold tabular-nums"
              >
                {formatMoney(hovered.spend)}
              </text>
            </g>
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
                r={isHovered ? 7 : isBest || isPriciest ? 6 : 4.5}
                className={cn(
                  'origin-center animate-pop-in [transform-box:fill-box]',
                  chartPaused,
                  'transition-[r,opacity] duration-150 motion-reduce:transition-none',
                  // Con uno señalado, el resto se apaga para que se lea solo.
                  hovered && !isHovered && 'opacity-30',
                  isBest
                    ? 'fill-success [filter:drop-shadow(0_0_5px_var(--color-success))]'
                    : isPriciest
                      ? 'fill-live [filter:drop-shadow(0_0_5px_var(--color-live))]'
                      : isHovered
                        ? 'fill-phosphor [filter:drop-shadow(0_0_6px_var(--color-phosphor))]'
                        : 'fill-tube/55',
                )}
                style={{ animationDelay: `${Math.min(index, 40) * 12}ms` }}
              />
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
        {hovered && (
          <div
            role="status"
            data-d1-tip
            className="pointer-events-none absolute z-10 flex items-center gap-3 rounded-md border border-line-strong bg-raised px-3 py-2.5 shadow-float"
            style={{ left: tipLeft, top: tipTop, width: TIP_W, minHeight: TIP_H }}
          >
            <CoverThumb
              item={{ title: hovered.title, coverUrl: covers.get(hovered.gameId) ?? null }}
              size="sm"
            />
            <div className="min-w-0">
              <strong className="line-clamp-2 block text-small leading-tight font-semibold text-bone">
                {hovered.title}
              </strong>
              <span className="mt-1 block font-display text-[22px] leading-none font-bold text-phosphor tabular-nums">
                {formatMoney(hovered.costPerHour)}
                <span className="text-[14px] text-phosphor/75">/h</span>
              </span>
              <span className="mt-0.5 block text-micro text-dust tabular-nums">
                {formatMoney(hovered.spend)} over {formatHours(hovered.hours)}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// Las mejores compras por hora y las más caras: la primera con su portada
// grande y la cifra €/h en la tipografía de cifras; las dos siguientes, en
// pequeño debajo. Las portadas van por CoverThumb (GameCover).
const ValuePodium = ({
  title,
  points,
  tone,
  covers,
}: {
  title: string;
  points: readonly D1Point[];
  tone: 'success' | 'live';
  covers: ReadonlyMap<string, string | null>;
}): React.JSX.Element | null => {
  const [lead, ...rest] = points;
  if (!lead) return null;
  const toneClass = tone === 'success' ? 'text-success' : 'text-live';
  return (
    <section aria-label={title} className="min-w-0">
      <h4 className="text-small font-semibold text-dust">{title}</h4>
      <div className="mt-2 flex min-w-0 items-end gap-3.5">
        <CoverThumb
          item={{ title: lead.title, coverUrl: covers.get(lead.gameId) ?? null }}
          size="md"
        />
        <div className="min-w-0 pb-0.5">
          <strong
            className={cn(
              'block font-display text-[34px] leading-none font-bold tabular-nums',
              toneClass,
            )}
          >
            {formatMoney(lead.costPerHour)}
            <span className="text-[20px]">/h</span>
          </strong>
          <span className="mt-1.5 block text-body font-semibold break-words text-bone">
            {lead.title}
          </span>
          <span className="block text-small text-dust tabular-nums">
            {formatMoney(lead.spend)} over {formatHours(lead.hours)}
          </span>
        </div>
      </div>
      {rest.length > 0 && (
        <ol className="mt-3 flex flex-col gap-1.5">
          {rest.map((point) => (
            <li key={point.gameId} className="flex min-w-0 items-center gap-2.5">
              <CoverThumb
                item={{ title: point.title, coverUrl: covers.get(point.gameId) ?? null }}
                size="xs"
              />
              <span className="min-w-0 flex-1 text-small break-words text-bone">{point.title}</span>
              <span className={cn('flex-none text-small font-semibold tabular-nums', toneClass)}>
                {formatMoney(point.costPerHour)}/h
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
};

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
  const covers = useMemo(
    () => new Map([...games].map(([gameId, game]) => [gameId, game.coverUrl])),
    [games],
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

  const best = result.bestValue[0];
  const priciest = result.mostExpensive[0];

  return (
    <InsightCard
      id="what-it-costs.purchase-value"
      variant="feature"
      title="The value of each purchase"
      // Titular: el abanico de lo que costó una hora, de la mejor compra a la
      // más cara. La frase de apoyo dice el precio medio de todas.
      headline={
        best && priciest ? (
          <>
            <b>{formatMoney(best.costPerHour)}</b> to <b>{formatMoney(priciest.costPerHour)}</b> an
            hour
          </>
        ) : undefined
      }
      conclusion={
        result.overallCostPerHour !== null ? (
          <>
            Across {formatNumber(result.n)} games, an hour has cost{' '}
            <b>{formatMoney(result.overallCostPerHour)}</b> overall.
          </>
        ) : undefined
      }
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
    >
      <div className="grid gap-x-10 gap-y-6 min-[1180px]:grid-cols-[minmax(0,1fr)_minmax(260px,340px)]">
        <Scatter result={result} covers={covers} />
        <div className="grid content-start gap-x-8 gap-y-7 min-[700px]:grid-cols-2 min-[1180px]:grid-cols-1">
          <ValuePodium
            title="Best value"
            points={result.bestValue.slice(0, 3)}
            tone="success"
            covers={covers}
          />
          <ValuePodium
            title="Priciest per hour"
            points={result.mostExpensive.slice(0, 3)}
            tone="live"
            covers={covers}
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
