import { cn } from '@/lib/utils';
import { CoverThumb, type CoverSize } from '../kit';
import { hoverDim } from '../kit/chartHoverMath';

// PIEZAS COMUNES de las tarjetas de «How you finish»: las cifras en fila
// (C7, C10, C9), la cifra enorme sin caja (C9), la portada con su dato (C1,
// C2, A4, C6) y la cifra grande (C3, C5). Las ayudas sin componentes están en
// howYouFinishFormat.ts.

/** Una cifra de una fila de cifras (C7, C10, C9): etiqueta, cifra y nota. */
export type FigureItem = {
  key: string;
  label: string;
  value: string;
  /** Debajo de la cifra, pequeño: «10 games». */
  note?: string;
  /** Grupo sin muestra: la cifra pasa a texto pequeño atenuado («too few»). */
  muted?: boolean;
  /** Algo bajo la cifra (una barra apilada, por ejemplo). */
  extra?: React.ReactNode;
};

const FIGURE_SIZE = {
  lg: 'text-[44px] leading-[0.95]',
  md: 'text-[30px] leading-none',
} as const;

/**
 * Cifras grandes en fila, sin barras: la forma de las tasas por tramo. La
 * fila envuelve en lugar de encoger las cifras.
 */
export const FigureRow = ({
  items,
  size = 'lg',
  label,
  className,
  pointed = null,
  onPoint,
}: {
  items: readonly FigureItem[];
  size?: keyof typeof FIGURE_SIZE;
  /** Nombre accesible de la lista. */
  label: string;
  className?: string;
  /** La cifra señalada (hover común): las demás se apagan. */
  pointed?: number | null;
  /** Al pasar el ratón por una cifra, con su elemento para colocar la ficha. */
  onPoint?: (index: number, element: Element) => void;
}): React.JSX.Element => (
  <ul
    aria-label={label}
    className={cn(
      'grid gap-x-6 gap-y-5',
      size === 'lg'
        ? 'grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))]'
        : 'grid-cols-[repeat(auto-fit,minmax(5.5rem,1fr))]',
      className,
    )}
  >
    {items.map((item, index) => (
      <li
        key={item.key}
        onMouseEnter={onPoint ? (event) => onPoint(index, event.currentTarget) : undefined}
        className={cn(
          'min-w-0',
          onPoint && 'transition-opacity duration-150 motion-reduce:transition-none',
          pointed !== null && pointed !== index && hoverDim,
        )}
      >
        <span className="block text-small leading-tight text-dust">{item.label}</span>
        <span
          className={cn(
            'mt-1.5 block font-display font-bold tabular-nums',
            item.muted ? 'text-figure font-semibold text-dust' : ['text-bone', FIGURE_SIZE[size]],
          )}
        >
          {item.value}
        </span>
        {item.extra}
        {item.note && (
          <span className="mt-1 block text-micro text-dust tabular-nums">{item.note}</span>
        )}
      </li>
    ))}
  </ul>
);

/** Una portada con su juego al lado: título y una o dos líneas de dato. */
export const CoverNote = ({
  title,
  coverUrl,
  size = 'sm',
  detail,
  note,
  className,
}: {
  title: string;
  coverUrl: string | null;
  size?: CoverSize;
  /** La cifra del juego, en bone: «at 8%», «91h in 30 days». */
  detail: React.ReactNode;
  /** Una línea más, atenuada. */
  note?: React.ReactNode;
  className?: string;
}): React.JSX.Element => (
  <div className={cn('flex min-w-0 items-center gap-3', className)}>
    <CoverThumb item={{ title, coverUrl }} size={size} />
    <div className="min-w-0">
      <p className="text-small leading-tight font-semibold text-bone [overflow-wrap:anywhere]">
        {title}
      </p>
      <p className="mt-0.5 text-small text-bone/85 tabular-nums">{detail}</p>
      {note != null && <p className="text-micro text-dust tabular-nums">{note}</p>}
    </div>
  </div>
);

/** La cifra enorme de una pieza sin caja (C9): la cifra manda, el pie debajo. */
export const HugeFigure = ({
  value,
  unit,
  caption,
}: {
  value: string;
  unit?: string;
  caption: React.ReactNode;
}): React.JSX.Element => (
  <div>
    <p className="font-display text-hero font-bold text-phosphor tabular-nums">
      {value}
      {unit && <span className="ml-2 text-title text-phosphor/80">{unit}</span>}
    </p>
    <p className="mt-2 max-w-[38ch] text-lead text-bone">{caption}</p>
  </div>
);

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
