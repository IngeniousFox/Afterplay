import { cn } from '@/lib/utils';
import { CHART_TIP_HEIGHT, CHART_TIP_WIDTH } from './chartHoverMath';
import { CoverThumb } from './CoverStrip';

// Los componentes del hover común de las gráficas de Stats. Las reglas y las
// funciones (punto más cercano, posición de la ficha, clases de las marcas)
// están en chartHoverMath.ts.

/**
 * La ficha flotante. Va dentro del contenedor `relative` de la gráfica, tras
 * el SVG. No captura el puntero: no puede tapar la marca que la abrió.
 */
export const ChartTip = ({
  left,
  top,
  width = CHART_TIP_WIDTH,
  minHeight = CHART_TIP_HEIGHT,
  className,
  children,
}: {
  left: number;
  top: number;
  width?: number;
  minHeight?: number;
  className?: string;
  children: React.ReactNode;
}): React.JSX.Element => (
  <div
    role="status"
    data-chart-tip
    className={cn(
      'pointer-events-none absolute z-10 flex items-center gap-3 rounded-md border border-line-strong bg-raised px-3 py-2.5 shadow-float',
      className,
    )}
    style={{ left, top, width, minHeight }}
  >
    {children}
  </div>
);

/**
 * El contenido habitual: (portada) + título + cifra grande + línea de detalle.
 * `tone` colorea la cifra; por defecto fósforo.
 */
export const ChartTipBody = ({
  title,
  value,
  unit,
  detail,
  cover,
  tone = 'phosphor',
}: {
  title: React.ReactNode;
  value: React.ReactNode;
  /** Sufijo pequeño de la cifra («/h», «h»…). */
  unit?: React.ReactNode;
  detail?: React.ReactNode;
  /** Con `cover` (aunque `coverUrl` sea null) se pinta la portada. */
  cover?: { title: string; coverUrl: string | null };
  tone?: 'phosphor' | 'tube' | 'success' | 'live' | 'bone';
}): React.JSX.Element => {
  const toneClass = {
    phosphor: 'text-phosphor',
    tube: 'text-tube',
    success: 'text-success',
    live: 'text-live',
    bone: 'text-bone',
  }[tone];
  return (
    <>
      {cover && <CoverThumb item={cover} size="sm" />}
      <div className="min-w-0">
        <strong className="line-clamp-2 block text-small leading-tight font-semibold text-bone">
          {title}
        </strong>
        <span
          className={cn(
            'mt-1 block font-display text-[22px] leading-none font-bold tabular-nums',
            toneClass,
          )}
        >
          {value}
          {unit != null && <span className="text-[14px] opacity-75">{unit}</span>}
        </span>
        {detail != null && (
          <span className="mt-0.5 block text-micro text-dust tabular-nums">{detail}</span>
        )}
      </div>
    </>
  );
};

/**
 * La mira, para gráficas SVG con ejes: del dato al eje Y (a la izquierda) y al
 * eje X (abajo), con el valor exacto sobre cada eje. Va ANTES de las marcas
 * para quedar debajo. Cualquiera de las dos mitades es opcional.
 */
export const Crosshair = ({
  x,
  y,
  axisLeft,
  axisBottom,
  yLabel,
  xLabel,
  xLabelY,
}: {
  x: number;
  y: number;
  /** x del eje Y: hasta ahí llega la línea horizontal. Sin él, no se pinta. */
  axisLeft?: number;
  /** y del eje X: hasta ahí baja la línea vertical. Sin él, no se pinta. */
  axisBottom?: number;
  yLabel?: string;
  xLabel?: string;
  /** Línea base del rótulo del eje X (donde van sus ticks). */
  xLabelY?: number;
}): React.JSX.Element => (
  <g className="pointer-events-none" data-chart-crosshair>
    {axisLeft !== undefined && (
      <line
        x1={axisLeft}
        x2={x}
        y1={y}
        y2={y}
        stroke="var(--color-phosphor)"
        strokeOpacity={0.55}
        strokeDasharray="2 4"
      />
    )}
    {axisBottom !== undefined && (
      <line
        x1={x}
        x2={x}
        y1={y}
        y2={axisBottom}
        stroke="var(--color-phosphor)"
        strokeOpacity={0.55}
        strokeDasharray="2 4"
      />
    )}
    {axisLeft !== undefined && yLabel !== undefined && (
      <text
        x={axisLeft - 8}
        y={y + 4}
        textAnchor="end"
        stroke="var(--color-panel)"
        strokeWidth={5}
        strokeLinejoin="round"
        paintOrder="stroke"
        className="fill-phosphor text-[12px] font-semibold tabular-nums"
      >
        {yLabel}
      </text>
    )}
    {xLabel !== undefined && xLabelY !== undefined && (
      <text
        x={x}
        y={xLabelY}
        textAnchor="middle"
        stroke="var(--color-panel)"
        strokeWidth={5}
        strokeLinejoin="round"
        paintOrder="stroke"
        className="fill-phosphor text-[12px] font-semibold tabular-nums"
      >
        {xLabel}
      </text>
    )}
  </g>
);
