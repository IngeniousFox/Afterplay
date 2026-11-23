import { cn } from '@/lib/utils';
import type { PeakWindow } from '../../../../../shared/domain/insights/hourGrid';
import { hourLabel } from './whenYouPlayedAdapter';
import { chartGroup, chartPaused, useInView } from '../../fx/chart';

// LA REJILLA 7 × 24 DE A8 (logros) Y A1 (sesiones medidas): lunes a domingo
// por 0-23 h, hora local. HTML en vez de SVG para que las etiquetas se lean a
// su tamaño real (text-micro) a cualquier ancho de la tarjeta.
//
// Cada celda va colocada a mano (fila y columna) para que el recuadro de la
// franja destacada pueda solaparse con sus tres celdas sin mover las demás.
// Entrada: las celdas se encienden en diagonal (solo opacidad, como el
// heatmap) la primera vez que la rejilla entra en pantalla; con reduced
// motion están encendidas desde el principio.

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
  /** El texto del tooltip de una celda con valor («Sunday 21:00 · 1h 20m»). */
  describeCell: (value: number) => string;
  /** 'lg': filas más altas, para la pieza principal del capítulo (de lado a lado). */
  size?: 'md' | 'lg';
  className?: string;
}): React.JSX.Element => {
  const { observe, inView } = useInView();
  const max = Math.max(0, ...values.flat());
  return (
    <div className={cn('min-w-0', className)}>
      <div
        ref={observe}
        data-inview={inView || undefined}
        role="img"
        aria-label={label}
        className={cn(
          chartGroup,
          'afterplay-hour-grid grid grid-cols-[2.4rem_repeat(24,minmax(0,1fr))] gap-[3px]',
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
                title={
                  value > 0
                    ? `${DAY_NAMES[dayIndex]} ${hourLabel(hour)} · ${describeCell(value)}`
                    : undefined
                }
                className={cn(
                  'afterplay-hour-cell',
                  size === 'lg' ? 'rounded-[3px]' : 'rounded-[2px]',
                  'animate-[afterplay-heat-on_380ms_var(--ease-out)_backwards]',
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
