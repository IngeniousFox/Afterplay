import { SHELF_PX_PER_HOUR } from '../../../../../shared/domain/home/shelf';

// LAS MEDIDAS DE UN LOMO (Spine.tsx), aparte para poder probarlas.

/** El grosor de un lomo: las horas a escala, con un mínimo para poder verlo. */
export const spineWidth = (hours: number): number =>
  Math.max(2, Math.round(hours * SHELF_PX_PER_HOUR));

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
