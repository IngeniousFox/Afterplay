import { useState } from 'react';
import { cn } from '@/lib/utils';
import { chartGroup, growX, growY, useInView } from '../../fx/chart';
import { focusRingInset } from '../../shell/controls';
import { columnCenters } from '../kit/chartHoverDom';
import { ChartTip, ChartTipBody } from '../kit/chartHover';
import { chartTipPosition, hoverDim, nearestIndex, pointerIn } from '../kit/chartHoverMath';

// LAS FILAS DE BARRAS de las tarjetas de «What you played» (B1, F2, D3):
// rótulo, pista con su barra (crece al entrar en vista) y cifra. Con
// `onSelect`, la fila es un botón que abre el desglose de esa fila.

export type BarTone = 'phosphor' | 'tube' | 'resting' | 'beaten' | 'dust';

export type BarRowItem = {
  key: string;
  label: string;
  /** 0-1 frente a la barra más larga de la lista. */
  fraction: number;
  value: string;
  tone?: BarTone;
  /** Para lectores de pantalla (por defecto «label, value»). */
  ariaLabel?: string;
  onSelect?: () => void;
};

const FILL: Record<BarTone, string> = {
  phosphor: 'bg-phosphor/80 group-hover/bar:bg-phosphor group-hover/bar:shadow-glow-bar',
  tube: 'bg-tube/75 group-hover/bar:bg-tube',
  resting: 'bg-st-resting/75 group-hover/bar:bg-st-resting',
  beaten: 'bg-st-beaten/75 group-hover/bar:bg-st-beaten',
  dust: 'bg-dust/60 group-hover/bar:bg-dust',
};

const DOT: Record<BarTone, string> = {
  phosphor: 'bg-phosphor',
  tube: 'bg-tube',
  resting: 'bg-st-resting',
  beaten: 'bg-st-beaten',
  dust: 'bg-dust',
};

const rowClass = cn(
  'group/bar grid w-full grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_auto] items-center gap-3',
  'rounded-sm px-1.5 py-1.5 text-left',
);

export const BarRows = ({
  items,
  className,
  label,
}: {
  items: readonly BarRowItem[];
  className?: string;
  /** Nombre accesible de la lista. */
  label?: string;
}): React.JSX.Element => {
  const { observe, inView } = useInView();
  return (
    <ul
      ref={observe}
      data-inview={inView || undefined}
      aria-label={label}
      className={cn('flex flex-col', chartGroup, className)}
    >
      {items.map((item, index) => {
        const body = (
          <>
            <span className="text-body leading-snug break-words text-bone">{item.label}</span>
            <span className="relative h-2.5 overflow-hidden rounded-[2px] bg-inset">
              <span
                className={cn(
                  'absolute inset-y-0 left-0 rounded-[2px] transition-[background-color,box-shadow] duration-150',
                  FILL[item.tone ?? 'phosphor'],
                  growX,
                )}
                style={{
                  width: `${Math.max(2, Math.min(1, item.fraction) * 100)}%`,
                  animationDelay: `${index * 50}ms`,
                }}
              />
            </span>
            <span className="min-w-12 text-right text-body font-semibold text-bone tabular-nums">
              {item.value}
            </span>
          </>
        );
        return (
          <li key={item.key} className="afterplay-wyp-bar-row border-b border-line last:border-b-0">
            {item.onSelect ? (
              <button
                type="button"
                onClick={item.onSelect}
                aria-label={item.ariaLabel ?? `${item.label}, ${item.value}`}
                className={cn(
                  rowClass,
                  'transition-colors duration-150 hover:bg-raised',
                  focusRingInset,
                )}
              >
                {body}
              </button>
            ) : (
              <div className={rowClass} aria-label={item.ariaLabel}>
                {body}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
};

/** Una leyenda de colores en línea. */
export const Legend = ({
  items,
}: {
  items: readonly { label: string; tone: BarTone }[];
}): React.JSX.Element => (
  <div className="flex flex-wrap gap-x-4 gap-y-1 text-small text-dust">
    {items.map((item) => (
      <span key={item.label} className="flex items-center gap-1.5">
        <i className={cn('size-2 flex-none rounded-full', DOT[item.tone])} aria-hidden />
        {item.label}
      </span>
    ))}
  </div>
);

/**
 * Columnas apiladas por año (F2, D3): cada columna suma sus segmentos; la más
 * alta llena el área. Rótulo del año debajo; el total, en el aria-label.
 */
export const StackedYears = ({
  columns,
  label,
  formatTotal,
  formatSegment = formatTotal,
}: {
  columns: readonly {
    year: number;
    segments: readonly { tone: BarTone; value: number; label: string }[];
  }[];
  label: string;
  formatTotal: (value: number) => string;
  /** Cada tramo en el detalle de la ficha (por defecto, como el total). */
  formatSegment?: (value: number) => string;
}): React.JSX.Element => {
  const { observe, inView } = useInView();
  // El hover común de Stats (kit/chartHover): el año más cercano al puntero
  // (toda su franja) se enciende, el resto se apaga y su reparto va en una
  // ficha flotante.
  const [hovered, setHovered] = useState<{
    index: number;
    centers: number[];
    width: number;
    height: number;
  } | null>(null);
  const totals = columns.map((column) =>
    column.segments.reduce((sum, segment) => sum + segment.value, 0),
  );
  const max = Math.max(1, ...totals);
  const heightOf = (index: number): number => Math.max(2, (totals[index] / max) * 100);
  // Con muchos años, el rótulo va abreviado («’19»).
  const short = columns.length > 9;
  const pick = (event: React.MouseEvent<HTMLDivElement>): void => {
    const centers = columnCenters(event.currentTarget, '[data-year-column]');
    const index = nearestIndex(centers, pointerIn(event).x);
    const box = event.currentTarget.getBoundingClientRect();
    setHovered((current) =>
      index === null
        ? null
        : current?.index === index && current.width === box.width
          ? current
          : { index, centers, width: box.width, height: box.height },
    );
  };
  const hoveredColumn = hovered ? columns[hovered.index] : undefined;
  return (
    <div role="group" aria-label={label}>
      <div
        ref={observe}
        data-inview={inView || undefined}
        className={cn(
          'relative flex h-32 items-end gap-1.5 border-b border-line-strong',
          chartGroup,
        )}
        onMouseMove={pick}
        onMouseLeave={() => setHovered(null)}
      >
        {columns.map((column, index) => (
          <div
            key={column.year}
            data-year-column
            role="img"
            aria-label={`${column.year}: ${formatTotal(totals[index])}, ${column.segments
              .filter((segment) => segment.value > 0)
              .map((segment) => `${segment.label} ${formatTotal(segment.value)}`)
              .join(', ')}`}
            className={cn(
              'flex h-full min-w-0 flex-1 flex-col justify-end transition-opacity duration-150 motion-reduce:transition-none',
              hovered && hovered.index !== index && hoverDim,
            )}
          >
            <div
              className={cn(
                'mx-auto flex w-full max-w-10 flex-col-reverse overflow-hidden rounded-t-[2px]',
                growY,
                hovered?.index === index &&
                  'shadow-[0_0_0_1.5px_var(--color-phosphor),0_0_12px_rgb(255_179_71/0.35)]',
              )}
              style={{
                height: `${heightOf(index)}%`,
                animationDelay: `${index * 40}ms`,
              }}
            >
              {column.segments
                .filter((segment) => segment.value > 0)
                .map((segment) => (
                  <span
                    key={segment.label}
                    className={cn('block w-full border-t border-panel', DOT[segment.tone])}
                    style={{ height: `${(segment.value / totals[index]) * 100}%` }}
                  />
                ))}
            </div>
          </div>
        ))}
        {hovered && hoveredColumn && (
          <ChartTip
            {...chartTipPosition(
              hovered.centers[hovered.index] ?? 0,
              hovered.height * (1 - heightOf(hovered.index) / 100),
              { left: 0, right: hovered.width, top: 0, bottom: hovered.height },
            )}
          >
            <ChartTipBody
              title={String(hoveredColumn.year)}
              value={formatTotal(totals[hovered.index] ?? 0)}
              detail={
                hoveredColumn.segments
                  .filter((segment) => segment.value > 0)
                  .map((segment) => `${segment.label} ${formatSegment(segment.value)}`)
                  .join(' · ') || 'Nothing that year'
              }
            />
          </ChartTip>
        )}
      </div>
      <div className="mt-1.5 flex gap-1.5" aria-hidden>
        {columns.map((column) => (
          <span key={column.year} className="min-w-0 flex-1 text-center text-micro text-dust">
            {short ? `’${String(column.year).slice(2)}` : column.year}
          </span>
        ))}
      </div>
    </div>
  );
};
