import { cn } from '../../lib/utils';
import { type CSSProperties, useState } from 'react';
import { chartGroup, growY, useInView } from '../fx/chart';
import { ChartHeading, StatCard } from './StatCard';
import { barValueClass, barValueStyle } from './chartMotion';
import { columnCenters } from './kit/chartHoverDom';
import { ChartTip, ChartTipBody } from './kit/chartHover';
import { chartTipPosition, hoverDim, nearestIndex, pointerIn } from './kit/chartHoverMath';

export type CategoryBar = {
  label: string;
  value: number;
  /** El título de la ficha flotante («March 2026»); por defecto, `label`. */
  title?: string;
  /** Lo que lleva dentro y se dice («incl. 45m not linked to a game yet», P3-H4). */
  note?: string;
};

type CategoryBarChartProps = {
  title: string;
  subtitle: string;
  // Texto de la cabecera derecha — varía en FORMA entre los charts que
  // comparten este componente (un total con la ventana de tiempo en Hours/
  // Spent per month, un "X is your day" condicional en When do you play?),
  // así que recibe el pico ya calculado.
  headerRight?: (peakIndex: number, peakValue: number) => React.ReactNode;
  bars: CategoryBar[];
  formatValue: (value: number) => string;
  // Color de la serie: Phosphor para horas (la serie principal), Tube para
  // euros (la secundaria) y el color del juego en su página.
  accent?: string;
  // max-w-8 (meses, 12 barras) o max-w-9 (días, 7 barras).
  maxBarWidthClass?: string;
  // Qué cubre la gráfica (ChartHeading coverage).
  coverage?: string;
  // Color de la cifra de la ficha flotante (el mismo de la serie).
  tone?: 'phosphor' | 'tube';
};

const BAR_AREA_PX = 140;

/** La columna señalada, con los centros de todas y el ancho del escenario (px). */
type Hover = { index: number; centers: number[]; width: number };

// Barras con pico persistente — compartido por Hours per month, Spent per
// month y When do you play?. Fósforo: la serie a media intensidad y la barra
// activa (el pico) a opacidad total con su valor encima en Bone.
//
// El hover común de Stats (kit/chartHover): la columna más cercana al puntero
// (toda su franja vertical, no solo la barra) se enciende, el resto se apaga
// y el dato va en una ficha flotante. La línea de lectura de encima es FIJA
// (el pico): si cambiara al señalar, cambiaría de alto y movería la gráfica.
export const CategoryBarChart = ({
  title,
  subtitle,
  headerRight,
  bars,
  formatValue,
  accent = 'var(--color-phosphor)',
  maxBarWidthClass = 'max-w-8',
  coverage,
  tone = 'phosphor',
}: CategoryBarChartProps): React.JSX.Element => {
  const [hover, setHover] = useState<Hover | null>(null);
  // Las barras crecen desde la base, escalonadas, la primera vez que la
  // gráfica entra en vista (fx/chart). Cambiar de año ya no las repite.
  const { observe, inView } = useInView();

  const maxValue = Math.max(0, ...bars.map((bar) => bar.value));
  const peakIndex = maxValue > 0 ? bars.findIndex((bar) => bar.value === maxValue) : -1;
  const hoveredIndex = hover?.index ?? null;
  const activeIndex = hoveredIndex ?? peakIndex;
  const peakBar = peakIndex >= 0 ? bars[peakIndex] : undefined;
  const totalValue = bars.reduce((sum, bar) => sum + bar.value, 0);
  const shareOf = (value: number): number =>
    totalValue > 0 ? Math.round((value / totalValue) * 100) : 0;
  const fillOf = (value: number): number =>
    maxValue > 0 && value > 0 ? Math.max(3, (value / maxValue) * 100) : 0;
  const headerRightContent = headerRight?.(peakIndex, maxValue);

  const pick = (event: React.MouseEvent<HTMLDivElement>): void => {
    const centers = columnCenters(event.currentTarget, '.afterplay-category-column');
    const index = nearestIndex(centers, pointerIn(event).x);
    const width = event.currentTarget.getBoundingClientRect().width;
    setHover((current) =>
      index === null
        ? null
        : current?.index === index && current.width === width
          ? current
          : { index, centers, width },
    );
  };
  // Con teclado, el foco señala igual que el ratón.
  const focusColumn = (event: React.FocusEvent<HTMLDivElement>, index: number): void => {
    const stage = event.currentTarget.parentElement;
    if (!stage) return;
    setHover({
      index,
      centers: columnCenters(stage, '.afterplay-category-column'),
      width: stage.getBoundingClientRect().width,
    });
  };

  const hoveredBar = hover ? bars[hover.index] : undefined;
  const tip =
    hover && hoveredBar
      ? chartTipPosition(
          hover.centers[hover.index] ?? 0,
          BAR_AREA_PX * (1 - fillOf(hoveredBar.value) / 100),
          { left: 0, right: hover.width, top: 0, bottom: BAR_AREA_PX },
        )
      : null;

  return (
    <StatCard
      className="afterplay-category-card relative flex h-full flex-col overflow-hidden"
      style={{ '--chart-accent': accent } as CSSProperties}
    >
      <ChartHeading
        title={title}
        subtitle={subtitle}
        right={headerRightContent}
        coverage={coverage}
      />

      <div
        className={cn(
          'afterplay-category-focus mt-3 flex min-h-10 items-end justify-between gap-4 border-b border-line pb-2.5',
          '[&>div:last-child]:flex-none [&>div:last-child]:text-right',
        )}
      >
        {peakBar ? (
          <>
            <div>
              <span className="block text-micro font-semibold text-dust">Peak</span>
              <strong className="block text-small font-semibold text-bone tabular-nums">
                {peakBar.label}
              </strong>
            </div>
            <div>
              <strong className="block font-display text-[20px] leading-none font-bold text-(--chart-accent) tabular-nums">
                {formatValue(peakBar.value)}
              </strong>
              <small className="mt-0.5 block text-micro text-dust">
                {shareOf(peakBar.value)}% of this view
              </small>
            </div>
          </>
        ) : (
          <>
            <div>
              <span className="block text-micro font-semibold text-dust">No activity</span>
              <strong className="block text-small font-semibold text-bone">—</strong>
            </div>
            <small className="block text-micro text-dust">Nothing tracked in this view</small>
          </>
        )}
      </div>

      <div
        ref={observe}
        data-inview={inView || undefined}
        className={cn(
          'afterplay-category-stage relative mt-7 flex flex-none items-stretch gap-2 border-b border-line-strong',
          chartGroup,
        )}
        style={{ height: BAR_AREA_PX }}
        onMouseMove={pick}
        onMouseLeave={() => setHover(null)}
      >
        <span
          className="afterplay-category-grid pointer-events-none absolute inset-0 -z-1 grid grid-rows-[repeat(3,_1fr)]"
          aria-hidden="true"
        >
          <i className="border-t border-line" />
          <i className="border-t border-line" />
          <i className="border-t border-line" />
        </span>
        {bars.map((bar, index) => {
          const isHovered = hoveredIndex === index;
          const isActive = activeIndex === index;
          const fillPct = fillOf(bar.value);

          return (
            <div
              key={index}
              tabIndex={bar.value > 0 ? 0 : -1}
              role="group"
              aria-label={`${bar.title ?? bar.label}, ${formatValue(bar.value)}${bar.note ? `, ${bar.note}` : ''}${totalValue > 0 ? `, ${shareOf(bar.value)}% of this view` : ''}`}
              data-active={isActive}
              style={{ '--bar-height': `${fillPct}%` } as CSSProperties}
              onFocus={(event) => focusColumn(event, index)}
              onBlur={() => setHover(null)}
              className={cn(
                'afterplay-category-column relative h-full min-w-0 flex-1 rounded-t-sm outline-hidden',
                'transition-[background-color,opacity] duration-150 motion-reduce:transition-none',
                'focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-phosphor',
                isHovered && 'bg-raised/60',
                isActive ? 'is-active' : '',
                hoveredIndex !== null && !isHovered && hoverDim,
                bar.value === 0 ? 'is-empty' : '',
              )}
            >
              {bar.value > 0 && (
                <span
                  className={cn(
                    'afterplay-category-fill absolute bottom-0 left-1/2 h-(--bar-height) min-h-0.75 w-[74%] -translate-x-1/2',
                    'rounded-t-[2px]',
                    'bg-[color-mix(in_srgb,var(--chart-accent)_55%,transparent)]',
                    growY,
                    'transition-[background-color,box-shadow] duration-150',
                    '[.afterplay-category-column.is-active_&]:bg-(--chart-accent)',
                    // Bloom en la barra activa (el pico o la señalada).
                    '[.afterplay-category-column.is-active_&]:shadow-[0_0_14px_color-mix(in_srgb,var(--chart-accent)_55%,transparent),0_0_3px_var(--chart-accent)]',
                    'motion-reduce:transition-none',
                    maxBarWidthClass,
                  )}
                  style={{ animationDelay: `${index * 40}ms` }}
                />
              )}
              {/* La cifra del pico, en reposo; al señalar la dice la ficha. */}
              {bar.value > 0 && isActive && hoveredIndex === null && (
                <span
                  className={cn(
                    'text-micro font-semibold whitespace-nowrap text-bone tabular-nums',
                    barValueClass,
                  )}
                  style={barValueStyle(index, 40)}
                >
                  {formatValue(bar.value)}
                </span>
              )}
            </div>
          );
        })}
        {tip && hoveredBar && (
          <ChartTip left={tip.left} top={tip.top}>
            <ChartTipBody
              title={hoveredBar.title ?? hoveredBar.label}
              value={formatValue(hoveredBar.value)}
              detail={
                hoveredBar.value > 0
                  ? `${hoveredBar.note ? `${hoveredBar.note}, ` : ''}${shareOf(hoveredBar.value)}% of this view`
                  : 'Nothing here'
              }
              tone={tone}
            />
          </ChartTip>
        )}
      </div>

      <div className="afterplay-category-axis mt-2 flex gap-2">
        {bars.map((bar, index) => (
          <div
            key={index}
            className={cn(
              activeIndex === index ? 'is-active' : '',
              // Solo el color: la negrita cambiaría el ancho del rótulo.
              'min-w-0 flex-1 text-center text-micro break-words whitespace-normal text-dust',
              '[&.is-active]:text-bone',
            )}
          >
            {bar.label}
          </div>
        ))}
      </div>
    </StatCard>
  );
};
