import {
  CHART_TIP_HEIGHT,
  CHART_TIP_WIDTH,
  chartTipPosition,
  type MarkBox,
  type TipAt,
} from './chartHoverMath';

// EL HOVER COMÚN, MIDIENDO EL DOM. Muchas gráficas no son un SVG con
// coordenadas en píxeles, sino rejillas, tiras y columnas de HTML en
// porcentajes. Aquí se pasa de la caja real de una marca a píxeles del
// contenedor `relative` de la gráfica (`stage`), que es donde va la ficha.
// Solo se mide al señalar, nunca en reposo.

/** La caja de `el` en px de `stage`, con su centro y sus bordes. */
export const boxIn = (
  el: Element,
  stage: Element,
): MarkBox & {
  left: number;
  right: number;
  top: number;
  bottom: number;
  cx: number;
  cy: number;
} => {
  const a = el.getBoundingClientRect();
  const b = stage.getBoundingClientRect();
  const left = a.left - b.left;
  const top = a.top - b.top;
  return {
    x: left,
    y: top,
    width: a.width,
    height: a.height,
    left,
    top,
    right: left + a.width,
    bottom: top + a.height,
    cx: left + a.width / 2,
    cy: top + a.height / 2,
  };
};

/**
 * La ficha junto a (x, y), en px de `stage`, sin salirse de él. `inset`
 * deja fuera una franja del contenedor (p. ej. los rótulos de un eje).
 */
export const tipIn = (
  stage: Element,
  x: number,
  y: number,
  size: { width: number; height: number } = { width: CHART_TIP_WIDTH, height: CHART_TIP_HEIGHT },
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
 * Centros horizontales (px de `stage`) de las columnas que casan con
 * `selector`: la entrada de `nearestIndex` en las gráficas de columnas HTML.
 */
export const columnCenters = (stage: Element, selector: string): number[] =>
  [...stage.querySelectorAll(selector)].map((column) => boxIn(column, stage).cx);
