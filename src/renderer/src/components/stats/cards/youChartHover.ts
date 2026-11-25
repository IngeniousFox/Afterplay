import { CHART_TIP_HEIGHT, CHART_TIP_WIDTH, chartTipPosition } from '../kit/chartHoverMath';

// AYUDAS DEL HOVER COMÚN (kit/chartHover) para las gráficas HTML de la
// pestaña You («Your history», «What draws you», «How you finish»): muchas
// no son un SVG con coordenadas en píxeles, sino rejillas, tiras y columnas
// de HTML en porcentajes. Aquí se pasa de la caja de una marca (o del
// puntero) a píxeles del contenedor `relative` de la gráfica, para colocar la
// ficha con `chartTipPosition` sin medir nada en reposo.

export type TipAt = { left: number; top: number };

type Size = { width: number; height: number };

const DEFAULT_SIZE: Size = { width: CHART_TIP_WIDTH, height: CHART_TIP_HEIGHT };

/**
 * La ficha junto a (x, y), en px de `stage`, sin salirse de él. `inset`
 * deja fuera una franja del contenedor (p. ej. los rótulos de un eje).
 */
export const tipIn = (
  stage: Element,
  x: number,
  y: number,
  size: Size = DEFAULT_SIZE,
  inset: Partial<{ left: number; right: number; top: number; bottom: number }> = {},
): TipAt => {
  const box = stage.getBoundingClientRect();
  return chartTipPosition(
    x,
    y,
    {
      left: inset.left ?? 0,
      right: box.width - (inset.right ?? 0),
      top: inset.top ?? 0,
      bottom: Math.max(size.height, box.height - (inset.bottom ?? 0)),
    },
    size,
  );
};

/**
 * La ficha DEBAJO de una fila (o encima, si abajo no cabe), centrada en `cx`:
 * para listas de filas, donde a un lado taparía el rótulo de la propia fila.
 */
export const tipAcross = (
  stage: Element,
  cx: number,
  row: { top: number; bottom: number },
  size: Size = DEFAULT_SIZE,
  gap = 8,
): TipAt => {
  const box = stage.getBoundingClientRect();
  const left = Math.min(Math.max(0, cx - size.width / 2), Math.max(0, box.width - size.width));
  const below = row.bottom + gap;
  const top = below + size.height <= box.height ? below : Math.max(0, row.top - gap - size.height);
  return { left, top };
};

/** La caja de `el` en px de `stage` (su centro, su borde de arriba…). */
export const boxIn = (
  el: Element,
  stage: Element,
): { left: number; right: number; top: number; bottom: number; cx: number; cy: number } => {
  const a = el.getBoundingClientRect();
  const b = stage.getBoundingClientRect();
  const left = a.left - b.left;
  const top = a.top - b.top;
  return {
    left,
    top,
    right: left + a.width,
    bottom: top + a.height,
    cx: left + a.width / 2,
    cy: top + a.height / 2,
  };
};
