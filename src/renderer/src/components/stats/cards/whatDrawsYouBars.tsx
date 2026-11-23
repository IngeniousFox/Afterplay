import { cn } from '@/lib/utils';
import { chartGroup, growX, useInView } from '../../fx/chart';

// Las barras horizontales del capítulo «What draws you» (B3, B5, B6): etiqueta
// a la izquierda (se parte en dos líneas si no cabe, nunca se recorta), pista
// con la barra que crece desde la izquierda al entrar en pantalla y la cifra a
// la derecha. Reduced motion: barra entera desde el principio (fx/chart).

export type HBar = {
  key: string;
  label: React.ReactNode;
  /** 0..1 respecto a la pista. */
  fraction: number;
  value: React.ReactNode;
  /** Una segunda línea pequeña bajo la etiqueta. */
  detail?: React.ReactNode;
  tone?: 'phosphor' | 'tube' | 'beaten' | 'dust';
  /** Lectura completa para lectores de pantalla. */
  ariaLabel: string;
};

const TONE: Record<NonNullable<HBar['tone']>, string> = {
  phosphor: 'bg-phosphor',
  tube: 'bg-tube',
  beaten: 'bg-st-beaten',
  dust: 'bg-st-dropped',
};

export const HBarList = ({
  bars,
  labelWidthClass = 'w-[38%]',
  className,
}: {
  bars: readonly HBar[];
  /** Ancho de la columna de etiquetas. */
  labelWidthClass?: string;
  className?: string;
}): React.JSX.Element => {
  const { observe, inView } = useInView();
  return (
    <ul
      ref={observe}
      data-inview={inView || undefined}
      className={cn('flex flex-col gap-2.5', chartGroup, className)}
    >
      {bars.map((bar, index) => (
        <li key={bar.key} aria-label={bar.ariaLabel} className="flex min-w-0 items-center gap-3">
          <span
            className={cn('min-w-0 flex-none text-small break-words text-bone', labelWidthClass)}
          >
            {bar.label}
            {bar.detail != null && <span className="block text-micro text-dust">{bar.detail}</span>}
          </span>
          <span className="relative h-2.5 min-w-0 flex-1 overflow-hidden rounded-[2px] bg-inset">
            <span
              className={cn(
                'absolute inset-y-0 left-0 rounded-[2px]',
                TONE[bar.tone ?? 'phosphor'],
                growX,
              )}
              style={{
                width: `${Math.max(bar.fraction > 0 ? 2 : 0, Math.min(1, bar.fraction) * 100)}%`,
                animationDelay: `${index * 50}ms`,
              }}
            />
          </span>
          <span className="w-16 flex-none text-right text-small font-semibold text-bone tabular-nums">
            {bar.value}
          </span>
        </li>
      ))}
    </ul>
  );
};

/** Una cifra grande con su unidad y una línea de contexto (las «fig» de la maqueta). */
export const BigFigure = ({
  value,
  unit,
  caption,
}: {
  value: React.ReactNode;
  unit: string;
  caption: string;
}): React.JSX.Element => (
  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
    <span className="font-display text-[44px] leading-none font-bold text-phosphor tabular-nums [text-shadow:0_0_18px_color-mix(in_srgb,var(--color-phosphor)_35%,transparent)]">
      {value}
    </span>
    <span className="font-display text-[22px] leading-none font-semibold text-bone">{unit}</span>
    <span className="basis-full text-small text-dust">{caption}</span>
  </div>
);
