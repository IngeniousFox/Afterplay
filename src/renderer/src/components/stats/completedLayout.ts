// Reparto del espacio de la tarjeta Completed de Stats (CompletedGallery).
//
// La tarjeta comparte fila con la donut de Playtime by game age, que es más
// alta, así que su cuerpo recibe un alto que no elige: el de la fila. Con una
// fila fija de portadas pequeñas quedaba un hueco muerto debajo. Aquí se
// decide, con el ancho y el alto REALES del cuerpo (ResizeObserver), cuántas
// filas y columnas de portadas caben llenando el alto y cuánto ocupa a su lado
// el último completado destacado, que se queda con el ancho que sobre. El
// tamaño de página del paginador es columnas × filas.
//
// Función pura (sin DOM) para poder probarla: los números son los de las
// clases del componente, y si cambian allí, cambian aquí.

// Bajo cada portada: mt-2 (8) + título en dos líneas de text-small (2 × 18) +
// la fecha en text-micro (16).
export const COMPLETED_CAPTION_HEIGHT = 60;
// Separación entre filas y separación MÍNIMA entre columnas. Lo que sobra en
// horizontal se lo queda el destacado; si no hay destacado (o ya está en su
// máximo), se reparte entre columnas (justify-content: space-between) hasta
// MAX_COLUMN_GAP, y más allá compensa meter otra columna.
export const COMPLETED_ROW_GAP = 16;
export const COMPLETED_MIN_COLUMN_GAP = 16;
const MAX_COLUMN_GAP = 40;

// Una portada de menos de 96 px de ancho ya no deja leer el título en dos
// líneas; para pasar a dos filas o más se exige algo más de presencia.
const MIN_COVER_WIDTH = 96;
const MIN_MULTI_ROW_COVER_WIDTH = 120;
const MAX_COVER_WIDTH = 240;
const MAX_ROWS = 4;
const COVER_RATIO = 3 / 2;

// El destacado: de partida un 30 % del ancho (240-340 px); puede crecer con el
// sobrante hasta la mitad. Por debajo de MIN_BODY_FOR_FEATURE de cuerpo no se
// enseña: la rejilla sola rinde más.
const MIN_BODY_FOR_FEATURE = 600;
const FEATURE_SHARE = 0.3;
const MIN_FEATURE_WIDTH = 240;
const MAX_FEATURE_WIDTH = 340;
const MAX_FEATURE_SHARE = 0.5;
export const COMPLETED_FEATURE_GAP = 24;

export type CompletedLayout = {
  // 0 = sin destacado.
  featuredWidth: number;
  columns: number;
  rows: number;
  coverWidth: number;
  coverHeight: number;
};

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const rowWidth = (columns: number, cover: number): number =>
  columns * cover + (columns - 1) * COMPLETED_MIN_COLUMN_GAP;

// Columnas de portadas de como mucho `maxCover` px en `width`. `absorb` es
// cuánto sobrante puede llevarse el destacado: lo que no se lleve se reparte
// entre columnas, y si eso deja huecos de más de MAX_COLUMN_GAP se mete una
// columna más con portadas algo menores. Null si ni así llegan a `minCover`.
const fitColumns = (
  width: number,
  maxCover: number,
  minCover: number,
  absorb: number,
): { columns: number; coverWidth: number } | null => {
  if (maxCover < minCover) return null;
  const columns = Math.max(
    1,
    Math.floor((width + COMPLETED_MIN_COLUMN_GAP) / (maxCover + COMPLETED_MIN_COLUMN_GAP)),
  );
  const coverWidth = Math.min(maxCover, Math.floor(width));
  const leftover = Math.max(0, width - rowWidth(columns, coverWidth) - absorb);
  const extraGap = columns > 1 ? leftover / (columns - 1) : leftover;
  if (extraGap + COMPLETED_MIN_COLUMN_GAP <= MAX_COLUMN_GAP) return { columns, coverWidth };
  const tighter = Math.floor((width - columns * COMPLETED_MIN_COLUMN_GAP) / (columns + 1));
  if (tighter >= minCover) return { columns: columns + 1, coverWidth: tighter };
  return { columns, coverWidth };
};

export const fitCompletedLayout = (
  width: number,
  height: number,
  // Cuántos completados hay. Uno solo es el destacado y ocupa todo el
  // cuerpo; con pocos no se añaden filas que no harían falta y la fila usa
  // solo las columnas que llena: el destacado se queda con el resto del ancho,
  // hasta su tope.
  total = Infinity,
): CompletedLayout => {
  const hasFeature = total > 0 && width >= MIN_BODY_FOR_FEATURE;
  const items = hasFeature ? total - 1 : total;
  if (hasFeature && items === 0) {
    return { featuredWidth: width, columns: 0, rows: 0, coverWidth: 0, coverHeight: 0 };
  }
  const baseFeature = hasFeature
    ? clamp(Math.round(width * FEATURE_SHARE), MIN_FEATURE_WIDTH, MAX_FEATURE_WIDTH)
    : 0;
  const gridWidth = hasFeature ? width - baseFeature - COMPLETED_FEATURE_GAP : width;
  const absorb = hasFeature ? Math.max(0, Math.round(width * MAX_FEATURE_SHARE) - baseFeature) : 0;

  // Una fila siempre vale (con el mínimo de ancho); se pasa a más filas
  // mientras las portadas sigan teniendo presencia.
  let best: { rows: number; columns: number; coverWidth: number } | null = null;
  for (let rows = 1; rows <= MAX_ROWS; rows++) {
    const tileHeight = (height - (rows - 1) * COMPLETED_ROW_GAP) / rows;
    const byHeight = Math.floor((tileHeight - COMPLETED_CAPTION_HEIGHT) / COVER_RATIO);
    const maxCover = Math.min(
      MAX_COVER_WIDTH,
      rows === 1 ? Math.max(MIN_COVER_WIDTH, byHeight) : byHeight,
    );
    const fit = fitColumns(
      gridWidth,
      maxCover,
      rows === 1 ? MIN_COVER_WIDTH : MIN_MULTI_ROW_COVER_WIDTH,
      absorb,
    );
    if (!fit) break;
    best = { rows, ...fit };
    if (fit.columns * rows >= items) break;
  }
  const fitted = best ?? { rows: 1, columns: 1, coverWidth: MIN_COVER_WIDTH };
  const chosen =
    fitted.rows === 1 && items < fitted.columns
      ? { ...fitted, columns: Math.max(1, items) }
      : fitted;

  // El destacado se queda con el sobrante de la rejilla, hasta su tope.
  const featuredWidth = hasFeature
    ? Math.min(
        baseFeature + absorb,
        width - COMPLETED_FEATURE_GAP - rowWidth(chosen.columns, chosen.coverWidth),
      )
    : 0;

  return {
    featuredWidth: Math.max(baseFeature, Math.floor(featuredWidth)),
    columns: chosen.columns,
    rows: chosen.rows,
    coverWidth: chosen.coverWidth,
    coverHeight: Math.round(chosen.coverWidth * COVER_RATIO),
  };
};
