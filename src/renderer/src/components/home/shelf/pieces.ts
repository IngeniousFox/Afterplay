import type { Shelf } from '../../../../../shared/domain/home/shelf';
import { useImageSrc } from '../../../hooks/useImageSrc';
import type { ShelfPiece } from './piece';

// LO QUE HACE QUE UNA PIEZA DEL MUEBLE SE PUEDA COGER Y ABRIR: su clave (el
// arrastre la busca por `data-piece`), su clic, su carátula de fondo y el
// contorno de los sitios donde se puede soltar.

export const keyOfPiece = (piece: ShelfPiece): string =>
  `${piece.place}:${piece.place === 'shelf' ? piece.item.key : piece.item.id}`;

/** Lo que cada pieza necesita de la escena. */
export type PieceHandlers = {
  shelf: Shelf;
  onPiece: (piece: ShelfPiece, element: HTMLElement) => void;
};

/** Las props de una pieza: su clave para el arrastre y su clic. */
export const pieceProps = (
  piece: ShelfPiece,
  { onPiece }: PieceHandlers,
): {
  'data-piece': string;
  'data-place': string;
  onClick: (event: React.MouseEvent<HTMLElement>) => void;
} => ({
  'data-piece': keyOfPiece(piece),
  'data-place': piece.place,
  onClick: (event) => onPiece(piece, event.currentTarget),
});

/** La carátula (caché local de imágenes) como fondo CSS. */
export const useArt = (url: string | null, kind: 'covers' | 'heroes' = 'covers'): string | null =>
  useImageSrc(url, kind);

export const artStyle = (src: string | null): React.CSSProperties | undefined =>
  src ? { backgroundImage: `url("${src}")` } : undefined;

// Contorno discontinuo de los sitios donde se puede soltar lo que llevas, y un
// velo ámbar sobre el que tienes debajo.
export const zoneClass =
  'data-[can]:outline-1 data-[can]:outline-offset-[-7px] data-[can]:outline-dashed data-[can]:outline-phosphor/55 data-[over]:bg-phosphor/7';
