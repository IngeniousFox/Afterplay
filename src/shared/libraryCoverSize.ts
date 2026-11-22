// Tamaño de las portadas de Library: el ancho mínimo (px) de cada columna de
// la rejilla. Es una preferencia de este PC, como el formato de hora: se
// guarda en config/store.ts y no viaja con el sync.
export const LIBRARY_COVER_SIZE_MIN = 110;
export const LIBRARY_COVER_SIZE_MAX = 300;
export const LIBRARY_COVER_SIZE_STEP = 10;
export const LIBRARY_COVER_SIZE_DEFAULT = 150;

export const clampLibraryCoverSize = (value: number): number => {
  if (!Number.isFinite(value)) return LIBRARY_COVER_SIZE_DEFAULT;
  const stepped = Math.round(value / LIBRARY_COVER_SIZE_STEP) * LIBRARY_COVER_SIZE_STEP;
  return Math.min(LIBRARY_COVER_SIZE_MAX, Math.max(LIBRARY_COVER_SIZE_MIN, stepped));
};
