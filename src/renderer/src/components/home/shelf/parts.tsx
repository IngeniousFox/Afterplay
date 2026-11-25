import { cn } from '@/lib/utils';
import type { Shelf } from '../../../../../shared/domain/home/shelf';
import { Tip, TipBody } from '../../ui/tip';
import { subOf, type ShelfPiece } from './piece';

// LAS PIEZAS COMUNES DEL MUEBLE: la balda con sus etiquetas, el Tip de cada
// juego y lo que hace falta para que una pieza se pueda coger (arrastrar) y
// abrir (clic o Enter). La escena (ShelfScene) decide qué pasa.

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

// ── La balda y sus etiquetas ───────────────────────────────────────────────

export const Board = ({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}): React.JSX.Element => (
  <div
    className={cn(
      'relative z-2 flex min-h-[27px] flex-wrap items-center justify-between gap-x-3.5 gap-y-1.5 px-6.5 pt-1.75 pb-0.75',
      'bg-[linear-gradient(180deg,#303a40_0_5px,#232b30_5px,#1a2125_100%)] shadow-[0_12px_20px_rgb(0_0_0/0.5)]',
      className,
    )}
  >
    {children}
  </div>
);

export const Label = ({
  children,
  sub,
}: {
  children: React.ReactNode;
  sub?: React.ReactNode;
}): React.JSX.Element => (
  <span className="rounded-[2px] border border-line-strong bg-[#090c0e] px-2 pt-0.5 pb-px font-osd text-[18px] leading-none text-phosphor">
    {children}
    {sub ? <span className="text-dust"> {sub}</span> : null}
  </span>
);

/** Un sitio vacío: qué es y cómo se llena, en una línea. */
export const EmptyLine = ({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}): React.JSX.Element => (
  <p className={cn('max-w-[34ch] self-center text-body text-dust', className)}>{children}</p>
);
