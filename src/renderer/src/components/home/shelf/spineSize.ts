import { SHELF_PX_PER_HOUR } from '../../../../../shared/domain/home/shelf';

// LAS MEDIDAS DE UN LOMO (Spine.tsx), aparte para poder probarlas.

/** El grosor de un lomo: las horas a escala, con un mínimo para poder verlo. */
export const spineWidth = (hours: number): number =>
  Math.max(2, Math.round(hours * SHELF_PX_PER_HOUR));

/**
 * Cuántas cajas pequeñas de «In your hands» caben enteras (cada una solapa a la
 * anterior `overlap` px), dejando sitio para el «+N» si no caben todas. Antes
 * se encogían todas hasta ~40 px, montadas, con la carátula cortada (y el
 * nombre, que es la carátula, ilegible). Ahora conservan su ancho y lo que no
 * cabe va a un recuento que las abre.
 */
export const handsThatFit = (input: {
  available: number;
  caseWidth: number;
  overlap: number;
  moreWidth: number;
  total: number;
}): number => {
  const { available, caseWidth, overlap, moreWidth, total } = input;
  if (total <= 0 || caseWidth <= overlap) return 0;
  const step = caseWidth - overlap;
  const room = (width: number): number => Math.max(0, Math.floor((width - overlap) / step));
  if (room(available) >= total) return total;
  return Math.min(total, room(available - moreWidth));
};

export type SpineKind = 'wide' | 'vertical' | 'art';

/**
 * Qué lleva un lomo de `width × height`: horizontal a partir de 64 px; en
 * vertical, solo si el nombre entero cabe (Barlow semibold de 12 px: unos
 * 6 px por letra y 12 px por renglón, como en la maqueta).
 */
export const spineKind = (title: string, width: number, height: number): SpineKind => {
  if (width >= 64) return 'wide';
  if (width < 15) return 'art';
  const lines = Math.floor((width - 3) / 12);
  const perLine = Math.floor((height - 14) / 6);
  const room = lines > 1 ? Math.floor(lines * perLine * 0.78) : perLine;
  return title.length <= room ? 'vertical' : 'art';
};
