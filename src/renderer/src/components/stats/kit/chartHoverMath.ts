// EL HOVER DE LAS GRÁFICAS DE STATS. Todas se comportan igual al señalar un
// dato, y ninguna mueve nada al hacerlo:
//
//   1. El detalle va en una FICHA FLOTANTE junto al dato (`ChartTip`), con
//      tamaño fijo. Nunca en una línea encima o debajo que cambie de alto:
//      eso empuja la gráfica (el fallo que originó este fichero).
//   2. Se señala el dato MÁS CERCANO al puntero (`nearestPoint`), no hace
//      falta pisar una marca de 9 px.
//   3. Una MIRA lleva la vista del dato a los ejes, con el valor exacto
//      escrito sobre cada eje (`Crosshair`), cuando la gráfica tiene ejes.
//   4. El resto de marcas SE APAGAN (`hoverDim`) y la señalada pasa a fósforo.
//   5. Sin `<title>` de SVG: el cartel gris del sistema duplicaba la ficha.
//      Lo que una marca dice a un lector de pantalla va en `aria-label`.
//
// Las marcas que además abren algo (un desglose, la ficha) siguen siendo
// botones con foco visible; con teclado, el foco señala igual que el ratón.

/** El punto más cercano a (px, py) dentro de `radius`, o null. */
export const nearestPoint = <T>(
  items: readonly T[],
  at: (item: T) => { x: number; y: number },
  px: number,
  py: number,
  radius = 28,
): T | null => {
  let nearest: T | null = null;
  let best = radius;
  for (const item of items) {
    const point = at(item);
    const distance = Math.hypot(point.x - px, point.y - py);
    if (distance < best) {
      nearest = item;
      best = distance;
    }
  }
  return nearest;
};

/** El índice de la columna/franja más cercana en horizontal (barras, líneas por mes). */
export const nearestIndex = (centers: readonly number[], px: number): number | null => {
  let nearest: number | null = null;
  let best = Infinity;
  centers.forEach((center, index) => {
    const distance = Math.abs(center - px);
    if (distance < best) {
      nearest = index;
      best = distance;
    }
  });
  return nearest;
};

/** Coordenadas del puntero dentro del elemento que escucha (px del propio elemento). */
export const pointerIn = (event: React.MouseEvent<Element>): { x: number; y: number } => {
  const box = event.currentTarget.getBoundingClientRect();
  return { x: event.clientX - box.left, y: event.clientY - box.top };
};

export const CHART_TIP_WIDTH = 232;
export const CHART_TIP_HEIGHT = 76;

/**
 * Dónde poner la ficha: al lado del dato que tenga sitio y sin salirse del
 * área. `area` son los límites útiles del contenedor (px).
 */
export const chartTipPosition = (
  x: number,
  y: number,
  area: { left: number; right: number; top: number; bottom: number },
  size: { width: number; height: number } = { width: CHART_TIP_WIDTH, height: CHART_TIP_HEIGHT },
  gap = 14,
): { left: number; top: number } => {
  const fitsRight = x + gap + size.width <= area.right;
  const left = fitsRight ? x + gap : Math.max(area.left, x - gap - size.width);
  const top = Math.min(Math.max(y - size.height / 2, area.top), area.bottom - size.height);
  return { left, top: Math.max(area.top, top) };
};

/** Clase para una marca cuando HAY otra señalada: se apaga. */
export const hoverDim = 'opacity-30';
/** Transición común de las marcas al señalar. */
export const hoverTransition =
  'transition-[r,opacity,fill-opacity] duration-150 motion-reduce:transition-none';
/** Relleno de la marca señalada (SVG). */
export const hoverMark = 'fill-phosphor [filter:drop-shadow(0_0_6px_var(--color-phosphor))]';
