import { cn } from '@/lib/utils';
import type { Shelf } from '../../../../../shared/domain/home/shelf';
import { Tip, TipBody } from '../../ui/tip';
import { subOf, type ShelfPiece } from './piece';

// LAS PIEZAS COMUNES DEL MUEBLE: el canto de madera de cada balda, el nombre
// de cada sitio sobre ese canto, el Tip de cada juego y la línea de un sitio
// vacío. La escena (ShelfScene) decide qué pasa.

/** El Tip del kit con el título y la línea de ese sitio. */
export const PieceTip = ({
  piece,
  shelf,
  children,
}: {
  piece: ShelfPiece;
  shelf: Shelf;
  children: React.ReactElement;
}): React.JSX.Element => (
  <Tip label={<TipBody title={piece.item.title} detail={subOf(piece, shelf)} />}>{children}</Tip>
);

// ── La madera ──────────────────────────────────────────────────────────────

/** El canto de una balda: madera con veta, el borde de arriba con luz. */
export const Board = ({ className }: { className?: string }): React.JSX.Element => (
  <div
    aria-hidden
    className={cn(
      'relative z-2',
      'bg-[repeating-linear-gradient(90deg,rgb(255_230_200/0.028)_0_3px,transparent_3px_11px,rgb(0_0_0/0.07)_11px_13px,transparent_13px_31px),linear-gradient(180deg,var(--color-wood-edge)_0_1px,var(--color-wood-hi)_1px_4px,var(--color-wood)_4px,var(--color-wood-lo)_100%)]',
      className,
    )}
  />
);

/**
 * El nombre de un sitio, sobre el canto de la balda en la que está, justo
 * debajo de él: «In your hands» y, más suave, «three on the go».
 */
export const PlaceLabel = ({
  children,
  sub,
  after,
  right = false,
  className,
}: {
  children: React.ReactNode;
  sub?: React.ReactNode;
  /** Lo que va detrás, en la misma línea (el botón «Step back»). */
  after?: React.ReactNode;
  right?: boolean;
  className?: string;
}): React.JSX.Element => (
  <span
    className={cn(
      'pointer-events-none absolute top-[calc(100%+5px)] z-1 flex h-[21px] items-center text-[13.5px] leading-none font-semibold whitespace-nowrap text-bone',
      right ? 'right-0' : 'left-0',
      className,
    )}
  >
    {children}
    {sub ? <small className="ml-1.25 text-[13.5px] font-normal text-on-wood">{sub}</small> : null}
    {after}
  </span>
);

/**
 * Lo que solo se dice de un sitio vacío: mientras la estantería espera sus
 * datos (`data-loading` en la escena, ShelfScene) no se ve, para no decir
 * «The pile is empty» un instante antes de que llegue la pila (HOM-H7).
 */
export const whenLoadedClass = 'group-data-[loading]/shelf:invisible';

/** Un sitio vacío: qué es y cómo se llena, en una línea. */
export const EmptyLine = ({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}): React.JSX.Element => (
  <p className={cn('max-w-[34ch] self-center text-body text-dust', whenLoadedClass, className)}>
    {children}
  </p>
);
