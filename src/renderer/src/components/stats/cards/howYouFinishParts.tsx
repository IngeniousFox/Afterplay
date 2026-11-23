import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';
import { chartGroup, growX, useInView } from '../../fx/chart';
import type { HBarRow, HBarTone } from './howYouFinishFormat';

// PIEZAS COMUNES de las tarjetas de «How you finish»: la lista de barras
// horizontales (C7, C10, C9…) y la cifra grande. Las ayudas sin componentes
// están en howYouFinishFormat.ts.

const TONE_FILL: Record<HBarTone, string> = {
  beaten: 'bg-st-beaten/80',
  phosphor: 'bg-phosphor/85',
  tube: 'bg-tube/80',
  dust: 'bg-st-dropped/60',
};

/** Barras horizontales: etiqueta (envuelve, no se corta) · pista · cifra. */
export const HBarList = ({
  rows,
  className,
  label,
}: {
  rows: readonly HBarRow[];
  className?: string;
  /** Nombre accesible de la lista. */
  label: string;
}): React.JSX.Element => {
  const { observe, inView } = useInView();
  return (
    <ul
      ref={observe}
      data-inview={inView || undefined}
      aria-label={label}
      className={cn(
        'grid grid-cols-[minmax(6.5rem,max-content)_minmax(4rem,1fr)_auto] items-center gap-x-3 gap-y-2.5',
        chartGroup,
        className,
      )}
    >
      {rows.map((row, index) => (
        <li key={row.key} className="col-span-3 grid grid-cols-subgrid items-center">
          <span className="min-w-0 text-small leading-tight text-bone">
            {row.label}
            {row.note && <span className="block text-micro text-dust">{row.note}</span>}
          </span>
          <span className="relative h-2.5 overflow-hidden rounded-sm bg-inset" aria-hidden>
            {!row.muted && row.fraction > 0 && (
              <span
                className={cn(
                  'absolute inset-y-0 left-0 w-(--bar-w) rounded-sm',
                  TONE_FILL[row.tone ?? 'phosphor'],
                  growX,
                )}
                style={
                  {
                    '--bar-w': `${Math.max(2, Math.min(1, row.fraction) * 100)}%`,
                    animationDelay: `${index * 50}ms`,
                  } as CSSProperties
                }
              />
            )}
          </span>
          <span
            className={cn(
              'text-right text-small font-semibold tabular-nums',
              row.muted ? 'font-normal text-dust' : 'text-bone',
            )}
          >
            {row.value}
          </span>
        </li>
      ))}
    </ul>
  );
};

/** Una pequeña cifra destacada con su pie (la «fig» de la maqueta). */
export const BigFigure = ({
  value,
  unit,
  caption,
}: {
  value: string;
  unit?: string;
  caption: string;
}): React.JSX.Element => (
  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
    <span className="font-display text-[44px] leading-none font-bold text-phosphor tabular-nums [text-shadow:0_0_18px_rgb(255_179_71/0.35)]">
      {value}
      {unit && <small className="ml-1 text-[20px] text-phosphor/80">{unit}</small>}
    </span>
    <span className="max-w-[34ch] text-small text-dust">{caption}</span>
  </div>
);
