import { cn } from '../../lib/utils';
import { useCallback, useId, useMemo, useRef, useState } from 'react';
import { chartGroup, drawLine, spinIn, useInView } from '../fx/chart';
import { formatHours, pluralize } from '../../lib/format';
import { useDayNow } from '../../hooks/useDayNow';
import { ChartTip, ChartTipBody } from './kit/chartHover';
import { chartTipPosition, hoverDim, pointerIn } from './kit/chartHoverMath';
import { StatCard } from './StatCard';
import { StatCardEmpty } from './StatCardEmpty';
import type { Year } from './YearPicker';

export type AgeEntry = { hours: number; releaseYear: number | null };

type GameAgeDonutProps = {
  entries: AgeEntry[];
  year: Year;
};

const SIZE = 236;
const CENTER = SIZE / 2;
const RADIUS = 82;
const STROKE = 27;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const SLICE_GAP = 3.5;

type Bucket = {
  key: string;
  label: string;
  shortLabel: string;
  description: (referenceYear: number) => string;
  color: string;
  matches: (age: number) => boolean;
};

const BUCKETS: Bucket[] = [
  {
    key: 'new',
    label: 'New releases',
    shortLabel: 'new',
    description: (referenceYear) => `released in ${referenceYear}`,
    color: 'var(--color-phosphor)',
    matches: (age) => age <= 0,
  },
  {
    key: 'recent',
    label: '1–5 years',
    shortLabel: 'recent',
    description: () => '1 to 5 years old',
    color: 'color-mix(in srgb, var(--color-phosphor) 74%, var(--color-panel))',
    matches: (age) => age >= 1 && age <= 5,
  },
  {
    key: 'modern',
    label: '5–10 years',
    shortLabel: 'modern',
    description: () => '5 to 10 years old',
    color: 'color-mix(in srgb, var(--color-phosphor) 52%, var(--color-panel))',
    matches: (age) => age > 5 && age <= 10,
  },
  {
    key: 'classic',
    label: '10+ years',
    shortLabel: 'classic',
    description: () => 'over 10 years old',
    color: 'color-mix(in srgb, var(--color-phosphor) 32%, var(--color-panel))',
    matches: (age) => age > 10,
  },
];

// La edad se mide contra el año filtrado (qué edad tenía el juego CUANDO lo
// jugaste) y contra el año actual en All Time. Las horas, no el número de
// títulos, deciden el tamaño de cada era.
export const GameAgeDonut = ({ entries, year }: GameAgeDonutProps): React.JSX.Element => {
  // La edad de un juego va por el calendario (su salida es una fecha): el año
  // de referencia cambia a medianoche del 1 de enero con Stats abierta.
  const thisYear = new Date(useDayNow('calendar')).getFullYear();
  const referenceYear = year === 'all' ? thisYear : year;
  // La era señalada (anillo o fila) y dónde va su ficha, en px del escenario.
  const [hover, setHover] = useState<{
    key: string;
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const orbitRef = useRef<HTMLDivElement | null>(null);
  // Al entrar en vista la donut gira hasta su sitio (spinIn) mientras una
  // máscara la va rellenando en el sentido de las agujas del reloj. La
  // máscara no toca los arcos: su dash (lo que leen los e2e) no cambia.
  const { observe, inView } = useInView();
  const fillMaskId = `afterplay-age-fill-${useId().replace(/:/g, '')}`;
  const measureOrbit = useCallback(
    (node: HTMLDivElement | null) => {
      orbitRef.current = node;
      return observe(node);
    },
    [observe],
  );

  const { slices, biggest, totalHours, unknownCount, datedCount } = useMemo(() => {
    const played = entries.filter((entry) => entry.hours > 0);
    const dated = played.filter((entry) => entry.releaseYear !== null);

    const totals = BUCKETS.map((bucket) => {
      const bucketEntries = dated.filter((entry) =>
        bucket.matches(referenceYear - (entry.releaseYear as number)),
      );
      return {
        ...bucket,
        hours: bucketEntries.reduce((sum, entry) => sum + entry.hours, 0),
        gameCount: bucketEntries.length,
      };
    });

    const totalHours = totals.reduce((sum, bucket) => sum + bucket.hours, 0);
    const fractions = totals.map((bucket) => (totalHours > 0 ? bucket.hours / totalHours : 0));
    const slices = totals.map((bucket, index) => ({
      ...bucket,
      fraction: fractions[index],
      offset: fractions.slice(0, index).reduce((sum, fraction) => sum + fraction, 0),
    }));
    const biggest = slices.reduce(
      (best, slice) => (slice.hours > best.hours ? slice : best),
      slices[0],
    );

    return {
      slices,
      biggest,
      totalHours,
      datedCount: dated.length,
      unknownCount: played.length - dated.length,
    };
  }, [entries, referenceYear]);

  const hoveredKey = hover?.key ?? null;
  const hovered = slices.find((slice) => slice.key === hoveredKey);
  const active = hovered ?? biggest;
  // El centro y la línea de abajo dicen SIEMPRE la era más grande (el dato
  // en reposo): si cambiaran al señalar, la línea cambiaría de alto y movería
  // la tarjeta. La era señalada va en la ficha flotante.
  const biggestPercent = Math.round(biggest.fraction * 100);
  const visibleSlices = slices.filter((slice) => slice.fraction > 0);

  // La ficha, junto al punto medio del arco de la era (px del escenario).
  const show = (key: string): void => {
    const stage = stageRef.current?.getBoundingClientRect();
    const orbit = orbitRef.current?.getBoundingClientRect();
    const slice = slices.find((candidate) => candidate.key === key);
    if (!stage || !orbit || !slice) return;
    const angle = (slice.offset + slice.fraction / 2) * 2 * Math.PI;
    setHover({
      key,
      x: orbit.left - stage.left + CENTER + RADIUS * Math.sin(angle),
      y: orbit.top - stage.top + CENTER - RADIUS * Math.cos(angle),
      width: stage.width,
      height: stage.height,
    });
  };
  // Sobre el anillo, la era del ángulo del puntero (el hueco del centro no
  // señala nada).
  const pick = (event: React.MouseEvent<HTMLDivElement>): void => {
    const pointer = pointerIn(event);
    const dx = pointer.x - CENTER;
    const dy = pointer.y - CENTER;
    if (Math.hypot(dx, dy) < RADIUS - STROKE) {
      if (hover) setHover(null);
      return;
    }
    const turn = (((Math.atan2(dx, -dy) / (2 * Math.PI)) % 1) + 1) % 1;
    const slice =
      visibleSlices.find((candidate) => turn < candidate.offset + candidate.fraction) ??
      visibleSlices[visibleSlices.length - 1];
    if (slice && slice.key !== hover?.key) show(slice.key);
  };
  const tip = hover
    ? chartTipPosition(hover.x, hover.y, {
        left: 0,
        right: hover.width,
        top: 0,
        bottom: hover.height,
      })
    : null;

  return (
    <StatCard className="afterplay-age-card relative flex h-full flex-col overflow-hidden">
      <div
        className="afterplay-age-accent relative flex flex-1 flex-col"
        style={{ '--age-accent': active.color } as React.CSSProperties}
      >
        <div className="afterplay-age-header flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <div>
            <div className="text-[16px] leading-tight font-semibold text-bone">
              Playtime by game age
            </div>
            <div className="text-small text-dust">Age when you played it</div>
          </div>
          {totalHours > 0 && (
            <div className="afterplay-age-total text-right">
              <span className="block text-micro text-dust">Dated playtime</span>
              <strong className="mr-1 font-display text-[20px] leading-none font-bold text-bone tabular-nums">
                {formatHours(totalHours)}
              </strong>
              <small className="text-micro text-dust">across {pluralize(datedCount, 'game')}</small>
            </div>
          )}
        </div>

        {totalHours <= 0 ? (
          <div className="mt-4">
            <StatCardEmpty>Nothing tracked yet.</StatCardEmpty>
          </div>
        ) : (
          <div className="afterplay-age-stage mt-3 flex flex-1 flex-col">
            <div ref={stageRef} className="relative flex flex-wrap items-center gap-6">
              <div
                ref={measureOrbit}
                data-inview={inView || undefined}
                className={cn(
                  'afterplay-age-orbit-wrap relative mx-auto size-59 flex-none',
                  chartGroup,
                )}
                onMouseMove={pick}
                onMouseLeave={() => setHover(null)}
              >
                <svg
                  className={cn('afterplay-age-orbit relative z-1 block overflow-visible', spinIn)}
                  width={SIZE}
                  height={SIZE}
                  viewBox={`0 0 ${SIZE} ${SIZE}`}
                  role="img"
                  aria-label={`Game age distribution. ${biggest.label}: ${biggestPercent}%`}
                >
                  <circle
                    cx={CENTER}
                    cy={CENTER}
                    r={RADIUS}
                    fill="none"
                    stroke="var(--color-raised)"
                    strokeWidth={STROKE}
                  />
                  <defs>
                    <mask id={fillMaskId} maskUnits="userSpaceOnUse">
                      <circle
                        cx={CENTER}
                        cy={CENTER}
                        r={RADIUS}
                        fill="none"
                        stroke="white"
                        strokeWidth={STROKE + 12}
                        pathLength={1}
                        transform={`rotate(-90 ${CENTER} ${CENTER})`}
                        className={drawLine}
                        style={{ animationDelay: '120ms' }}
                      />
                    </mask>
                  </defs>
                  <g transform={`rotate(-90 ${CENTER} ${CENTER})`} mask={`url(#${fillMaskId})`}>
                    {visibleSlices.map((slice) => {
                      const isActive = slice.key === active.key;
                      // Flat ends stay inside each sector, including very small shares.
                      // A single era fills the entire ring without an artificial seam.
                      const sectorLength = slice.fraction * CIRCUMFERENCE;
                      const gap =
                        visibleSlices.length === 1 ? 0 : Math.min(SLICE_GAP, sectorLength / 4);
                      const visibleLength = sectorLength - gap;
                      const dashOffset = -(slice.offset * CIRCUMFERENCE + gap / 2);
                      return (
                        <circle
                          key={slice.key}
                          cx={CENTER}
                          cy={CENTER}
                          r={RADIUS}
                          fill="none"
                          stroke={slice.color}
                          strokeWidth={isActive ? STROKE + 4 : STROKE}
                          strokeDasharray={`${visibleLength} ${CIRCUMFERENCE}`}
                          strokeDashoffset={dashOffset}
                          strokeLinecap="butt"
                          className={cn(
                            'afterplay-age-slice',
                            'transition-[stroke-width,filter,opacity] duration-200',
                            // Bloom en el sector activo; con otro señalado, se apaga.
                            isActive && '[filter:drop-shadow(0_0_6px_rgb(255_179_71/0.45))]',
                            hoveredKey !== null && !isActive && hoverDim,
                            'motion-reduce:transition-none',
                          )}
                          data-age-slice={slice.key}
                        />
                      );
                    })}
                  </g>
                </svg>

                <div className="afterplay-age-core pointer-events-none absolute top-1/2 left-1/2 z-2 flex size-29.5 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full">
                  <span className="text-micro text-dust">Share of time</span>
                  <strong className="font-display text-[40px] leading-none font-bold text-bone tabular-nums">
                    {biggestPercent}%
                  </strong>
                  <small className="mt-0.5 text-micro text-dust">{biggest.shortLabel}</small>
                </div>
              </div>

              {/* STA-H10: las filas no son botones (no filtran nada). Son la
                  leyenda: con el ratón o con el foco señalan su era en el anillo
                  y abren su ficha, igual que al pasar por el sector. */}
              <ul
                aria-label="Playtime by game age"
                className="afterplay-age-eras flex min-w-55 flex-1 flex-col"
              >
                {slices.map((slice) => {
                  const isActive = slice.key === active.key;
                  return (
                    <li
                      key={slice.key}
                      // Enfocable para que el teclado vea la misma ficha que el ratón.
                      tabIndex={0}
                      data-age-era={slice.key}
                      aria-label={`${slice.label}: ${formatHours(slice.hours)}, ${Math.round(slice.fraction * 100)}% of the time, ${pluralize(slice.gameCount, 'game')}`}
                      className={cn(
                        'afterplay-age-era grid grid-cols-[12px_minmax(0,1fr)_auto_44px] items-center gap-3 rounded-sm border-b border-line px-1.5 py-2 text-left last:border-b-0',
                        'transition-colors duration-150 outline-hidden hover:bg-raised',
                        'focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-phosphor',
                        "data-[active='true']:bg-raised",
                      )}
                      data-active={isActive ? 'true' : 'false'}
                      onMouseEnter={() => show(slice.key)}
                      onMouseLeave={() => setHover(null)}
                      onFocus={() => show(slice.key)}
                      onBlur={() => setHover(null)}
                    >
                      <span
                        className="afterplay-age-era-stripe size-3 rounded-[2px]"
                        style={{ background: slice.color }}
                      />
                      <span className="afterplay-age-era-copy min-w-0">
                        <strong className="block text-body font-semibold text-bone">
                          {slice.label}
                        </strong>
                        <small className="block text-micro text-dust">
                          {pluralize(slice.gameCount, 'game')}
                        </small>
                      </span>
                      <span className="font-display text-[24px] leading-none font-bold text-bone tabular-nums">
                        {formatHours(slice.hours)}
                      </span>
                      <span className="afterplay-age-era-percent text-right text-micro text-dust tabular-nums">
                        {Math.round(slice.fraction * 100)}%
                      </span>
                    </li>
                  );
                })}
              </ul>
              {hover && tip && hovered && hovered.fraction > 0 && (
                <ChartTip left={tip.left} top={tip.top}>
                  <ChartTipBody
                    title={`Games ${hovered.description(referenceYear)}`}
                    value={`${Math.round(hovered.fraction * 100)}%`}
                    unit=" of the time"
                    detail={`${formatHours(hovered.hours)} · ${pluralize(hovered.gameCount, 'game')}`}
                  />
                </ChartTip>
              )}
            </div>

            <div className="afterplay-age-focus mt-auto border-t border-line pt-3">
              <div>
                <span className="block text-micro text-dust">Biggest era</span>
                <strong className="block text-body font-semibold text-bone">{biggest.label}</strong>
                <p className="text-small text-dust">
                  {biggestPercent}% of your {year === 'all' ? 'all-time' : year} hours went to games{' '}
                  {biggest.description(referenceYear)}.
                </p>
              </div>
            </div>

            {unknownCount > 0 && (
              <div className="afterplay-age-unknown mt-1.5 text-micro text-dust">
                {pluralize(unknownCount, 'game')} without a release year stays outside the ring.
              </div>
            )}
          </div>
        )}
      </div>
    </StatCard>
  );
};
