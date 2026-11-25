import { CHART_TIP_HEIGHT, CHART_TIP_WIDTH, chartTipPosition } from './kit/chartHoverMath';

// Piezas del hover común (kit/chartHover) que necesitan las gráficas de
// Overview y que el kit aún no trae.

/**
 * Centros horizontales (px del escenario) de las columnas que casan con
 * `selector` dentro de `stage`: la entrada de `nearestIndex` en las gráficas
 * de columnas HTML (CategoryBarChart, Session length, StackedYears…).
 */
export const columnCenters = (stage: Element, selector: string): number[] => {
  const box = stage.getBoundingClientRect();
  return [...stage.querySelectorAll(selector)].map((column) => {
    const rect = column.getBoundingClientRect();
    return rect.left - box.left + rect.width / 2;
  });
};

/**
 * Como `chartTipPosition`, pero si la ficha no cabe a ningún lado del dato
 * sin taparlo (una gráfica estrecha), va ENCIMA del dato, o debajo si arriba
 * no hay sitio, centrada en horizontal dentro del área.
 */
export const tipBesideOrAbove = (
  x: number,
  y: number,
  area: { left: number; right: number; top: number; bottom: number },
  size: { width: number; height: number } = { width: CHART_TIP_WIDTH, height: CHART_TIP_HEIGHT },
  gap = 14,
): { left: number; top: number } => {
  const fitsRight = x + gap + size.width <= area.right;
  const fitsLeft = x - gap - size.width >= area.left;
  if (fitsRight || fitsLeft) return chartTipPosition(x, y, area, size, gap);
  const left = Math.min(Math.max(x - size.width / 2, area.left), area.right - size.width);
  const above = y - gap - size.height;
  return { left, top: above >= area.top ? above : y + gap };
};
