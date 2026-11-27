// LO QUE PASÓ, ESCRITO JUNTO A SU PLANTA. Elige como mucho siete notas por
// importancia y las coloca en una columna sin que se pisen entre ellas ni con
// la calle, cada una lo más cerca posible de la planta a la que apunta. Las
// alturas se estiman por el largo del texto (las mismas medidas que pinta el
// componente), así que es puro y se prueba solo.

export const MAX_ANNOTATIONS = 7;

export type Annotation = {
  key: string;
  /** Menor = más importante. */
  priority: number;
  /** Las horas (acumuladas) de la planta a la que apunta. */
  hours: number;
  title: string;
  detail: string | null;
  /** Una cita (una nota tuya): en cursiva. */
  quote: boolean;
  /** El día del que habla (para ir a su piso), o null si no nombra uno. */
  day?: { at: number; precision: 'datetime' | 'day' | 'month' | 'year' | 'unknown' } | null;
};

export type PlacedAnnotation = Annotation & {
  /** El punto del edificio, en px desde arriba del dibujo. */
  anchorY: number;
  /** El borde de arriba del rótulo, en px desde arriba del dibujo. */
  top: number;
  height: number;
};

/** Medidas del rótulo (las del componente: 14.5/20 el título, 13/18 el detalle). */
export const LABEL = {
  titleLine: 20,
  detailLine: 18,
  titleCharPx: 7.3,
  detailCharPx: 6.4,
  gap: 10,
} as const;

const linesFor = (text: string, charPx: number, width: number): number => {
  const perLine = Math.max(8, Math.floor(width / charPx));
  // Por palabras, como el navegador: una palabra que no cabe pasa entera.
  let lines = 1;
  let used = 0;
  for (const word of text.split(/\s+/)) {
    const length = word.length;
    if (used === 0) used = length;
    else if (used + 1 + length <= perLine) used += 1 + length;
    else {
      lines += 1;
      used = length;
    }
    while (used > perLine) {
      lines += 1;
      used -= perLine;
    }
  }
  return lines;
};

/** El alto que ocupará un rótulo a ese ancho. */
export const labelHeight = (annotation: Annotation, width: number): number =>
  linesFor(annotation.title, LABEL.titleCharPx, width) * LABEL.titleLine +
  (annotation.detail
    ? linesFor(annotation.detail, LABEL.detailCharPx, width) * LABEL.detailLine
    : 0);

/**
 * Coloca los rótulos. `height` es el alto del dibujo (la calle está ahí) y
 * `toY` pasa horas a px desde arriba. Si no caben todos, se quitan los menos
 * importantes hasta que caben.
 */
export const layoutAnnotations = (
  candidates: readonly Annotation[],
  options: { height: number; width: number; toY: (hours: number) => number; top?: number },
): PlacedAnnotation[] => {
  const minTop = options.top ?? 0;
  let chosen = [...candidates].sort((a, b) => a.priority - b.priority).slice(0, MAX_ANNOTATIONS);
  while (chosen.length > 0) {
    const placed = settle(chosen, options, minTop);
    if (placed) return placed;
    chosen = chosen.slice(0, -1);
  }
  return [];
};

const settle = (
  chosen: readonly Annotation[],
  options: { height: number; width: number; toY: (hours: number) => number },
  minTop: number,
): PlacedAnnotation[] | null => {
  const items = chosen
    .map((annotation) => {
      const anchorY = options.toY(annotation.hours);
      const height = labelHeight(annotation, options.width);
      // El título centrado en su planta.
      return { ...annotation, anchorY, height, top: anchorY - LABEL.titleLine / 2 };
    })
    .sort((a, b) => a.anchorY - b.anchorY || a.priority - b.priority);
  const total = items.reduce((sum, item) => sum + item.height, 0) + LABEL.gap * (items.length - 1);
  if (total > options.height - minTop) return null;
  // Hacia abajo, sin pisar al de arriba.
  let floor = minTop;
  for (const item of items) {
    item.top = Math.max(item.top, floor);
    floor = item.top + item.height + LABEL.gap;
  }
  // Hacia arriba desde la calle: nada la pisa.
  let ceiling = options.height;
  for (let index = items.length - 1; index >= 0; index--) {
    const item = items[index]!;
    item.top = Math.min(item.top, ceiling - item.height);
    ceiling = item.top - LABEL.gap;
  }
  return items[0]!.top < minTop - 0.5 ? null : items;
};

/** Dos rótulos colocados se pisan (para las pruebas y las comprobaciones). */
export const overlaps = (a: PlacedAnnotation, b: PlacedAnnotation): boolean =>
  a.top < b.top + b.height && b.top < a.top + a.height;
