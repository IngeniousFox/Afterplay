import { useState } from 'react';
import { cn } from '@/lib/utils';
import type { PeakWindow } from '../../../../../shared/domain/insights/hourGrid';
import { hourLabel } from './whenYouPlayedAdapter';
import { chartGroup, chartPaused, useInView } from '../../fx/chart';
import { ChartTip, ChartTipBody } from '../kit/chartHover';
import { chartTipPosition, pointerIn } from '../kit/chartHoverMath';

// LA REJILLA 7 × 24 DE A8 (logros) Y A1 (sesiones medidas): lunes a domingo
// por 0-23 h, hora local. HTML en vez de SVG para que las etiquetas se lean a
// su tamaño real (text-micro) a cualquier ancho de la tarjeta.
//
// Cada celda va colocada a mano (fila y columna) para que el recuadro de la
// franja destacada pueda solaparse con sus tres celdas sin mover las demás.
// Entrada: las celdas se encienden en diagonal (solo opacidad, como el
// heatmap) la primera vez que la rejilla entra en pantalla; con reduced
// motion están encendidas desde el principio.
//
// El hover común de Stats (kit/chartHover): la celda más cercana al puntero
// (sin pisar el hueco de 3 px) pasa a primer plano con aro de fósforo, el
// resto se apaga y su dato va en una ficha flotante sobre la rejilla.

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const AXIS_HOURS = [0, 6, 12, 18];

// Los mismos cinco tonos que el heatmap de actividad.
const LEVEL_COLORS = [
  'var(--color-raised)',
  'color-mix(in srgb, var(--color-phosphor) 30%, var(--color-panel))',
  'color-mix(in srgb, var(--color-phosphor) 50%, var(--color-panel))',
  'color-mix(in srgb, var(--color-phosphor) 74%, var(--color-panel))',
  'var(--color-phosphor)',
];

const levelOf = (value: number, max: number): number =>
  value <= 0 || max <= 0 ? 0 : Math.min(4, Math.max(1, Math.ceil((value / max) * 4)));

/** Lo que dice la ficha de una celda: la cifra grande, su unidad y el detalle. */
export type HourCellTip = { value: React.ReactNode; unit?: string; detail?: string };

type Hovered = {
  day: number;
  hour: number;
  /** La celda en px del contenedor. */
  left: number;
  top: number;
  width: number;
  height: number;
  /** El área de la rejilla (con el eje de horas) en px del contenedor. */
  areaWidth: number;
  areaHeight: number;
};

export const HourWeekGrid = ({
  values,
  peak,
  label,
  describeCell,
  size = 'md',
  className,
}: {
  /** `values[día][hora]`, día 0 = lunes. */
  values: readonly (readonly number[])[];
  peak: PeakWindow | null;
  /** La descripción accesible de la rejilla entera. */
  label: string;
  /** La ficha de una celda (también de las vacías). */
  describeCell: (value: number) => HourCellTip;
  /** 'lg': filas más altas, para la pieza principal del capítulo (de lado a lado). */
  size?: 'md' | 'lg';
  className?: string;
}): React.JSX.Element => {
  const { observe, inView } = useInView();
  const [hovered, setHovered] = useState<Hovered | null>(null);
  const max = Math.max(0, ...values.flat());

  // La celda más cercana, por la geometría de la rejilla: la primera y la
  // última celda dan el origen y el paso de cada eje.
  const pick = (event: React.MouseEvent<HTMLDivElement>): void => {
    const grid = event.currentTarget;
    const first = grid.querySelector('[data-cell="0-0"]');
    const last = grid.querySelector('[data-cell="6-23"]');
    if (!first || !last) return;
    const box = grid.getBoundingClientRect();
    const a = first.getBoundingClientRect();
    const b = last.getBoundingClientRect();
    const stepX = (b.left - a.left) / 23;
    const stepY = (b.top - a.top) / 6;
    const pointer = pointerIn(event);
    const x0 = a.left - box.left;
    const y0 = a.top - box.top;
    const column = Math.round((pointer.x - x0 - a.width / 2) / stepX);
    const row = Math.round((pointer.y - y0 - a.height / 2) / stepY);
    // Fuera del bloque de celdas (los rótulos de días u horas): nada.
    if (column < 0 || column > 23 || row < 0 || row > 6) {
      setHovered(null);
      return;
    }
    setHovered((current) =>
      current?.day === row && current.hour === column && current.areaWidth === box.width
        ? current
        : {
            day: row,
            hour: column,
            left: x0 + column * stepX,
            top: y0 + row * stepY,
            width: a.width,
            height: a.height,
            areaWidth: box.width,
            areaHeight: box.height,
          },
    );
  };

  const hoveredValue = hovered ? (values[hovered.day]?.[hovered.hour] ?? 0) : 0;
  const tipContent = hovered ? describeCell(hoveredValue) : null;
  const tip = hovered
    ? chartTipPosition(hovered.left + hovered.width / 2, hovered.top + hovered.height / 2, {
        left: 0,
        right: hovered.areaWidth,
        top: 0,
        bottom: hovered.areaHeight,
      })
    : null;

  return (
    <div className={cn('min-w-0', className)}>
      <div className="relative">
        <div
          ref={observe}
          data-inview={inView || undefined}
          data-hovering={hovered ? '' : undefined}
          role="img"
          aria-label={label}
          onMouseMove={pick}
          onMouseLeave={() => setHovered(null)}
          className={cn(
            chartGroup,
            'group/hours afterplay-hour-grid grid grid-cols-[2.4rem_repeat(24,minmax(0,1fr))] gap-[3px]',
            size === 'lg'
              ? 'grid-rows-[repeat(7,1.625rem)_auto] max-[1279px]:grid-rows-[repeat(7,1.25rem)_auto]'
              : 'grid-rows-[repeat(7,1rem)_auto]',
          )}
        >
          {DAY_LABELS.map((day, dayIndex) => (
            <span
              key={day}
              aria-hidden
              className="flex items-center text-micro leading-none text-dust"
              style={{ gridRow: dayIndex + 1, gridColumn: 1 }}
            >
              {day}
            </span>
          ))}
          {values.map((row, dayIndex) =>
            row.map((value, hour) => {
              const level = levelOf(value, max);
              return (
                <span
                  key={`${dayIndex}-${hour}`}
                  data-cell={`${dayIndex}-${hour}`}
                  className={cn(
                    'afterplay-hour-cell',
                    size === 'lg' ? 'rounded-[3px]' : 'rounded-[2px]',
                    'animate-[afterplay-heat-on_380ms_var(--ease-out)_backwards]',
                    // Con una celda señalada, el resto se apaga (hoverDim).
                    'transition-opacity duration-150 group-data-[hovering]/hours:opacity-30 motion-reduce:transition-none',
                    chartPaused,
                  )}
                  style={{
                    gridRow: dayIndex + 1,
                    gridColumn: hour + 2,
                    background: LEVEL_COLORS[level],
                    animationDelay: `${(dayIndex + hour) * 14}ms`,
                  }}
                />
              );
            }),
          )}
          {peak && (
            <span
              aria-hidden
              className="afterplay-hour-peak pointer-events-none -m-[2px] rounded-[4px] border-[1.5px] border-bone"
              style={{
                gridRow: peak.day + 1,
                gridColumn: `${peak.startHour + 2} / span ${peak.endHour - peak.startHour}`,
              }}
            />
          )}
          {AXIS_HOURS.map((hour) => (
            <span
              key={hour}
              aria-hidden
              className="pt-1 text-micro leading-none text-dust tabular-nums"
              style={{ gridRow: 8, gridColumn: `${hour + 2} / span 6` }}
            >
              {hourLabel(hour)}
            </span>
          ))}
        </div>
        {/* La celda señalada a plena luz, encima de las apagadas. */}
        {hovered && (
          <span
            aria-hidden
            className={cn(
              'pointer-events-none absolute',
              size === 'lg' ? 'rounded-[3px]' : 'rounded-[2px]',
            )}
            style={{
              left: hovered.left,
              top: hovered.top,
              width: hovered.width,
              height: hovered.height,
              background: LEVEL_COLORS[levelOf(hoveredValue, max)],
              boxShadow: '0 0 0 2px var(--color-phosphor), 0 0 8px var(--color-phosphor)',
            }}
          />
        )}
        {hovered && tip && tipContent && (
          <ChartTip left={tip.left} top={tip.top}>
            <ChartTipBody
              title={`${DAY_NAMES[hovered.day]} ${hourLabel(hovered.hour)}–${hourLabel((hovered.hour + 1) % 24)}`}
              value={tipContent.value}
              unit={tipContent.unit}
              detail={tipContent.detail}
            />
          </ChartTip>
        )}
      </div>
      <div
        aria-hidden
        className="mt-2.5 flex items-center justify-end gap-1.5 text-micro text-dust"
      >
        <span>Less</span>
        {LEVEL_COLORS.map((color) => (
          <i key={color} className="size-2.5 rounded-[2px]" style={{ background: color }} />
        ))}
        <span>More</span>
      </div>
    </div>
  );
};
