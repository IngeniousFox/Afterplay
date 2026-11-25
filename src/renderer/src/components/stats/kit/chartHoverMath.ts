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

// ── Gráficas HTML (barras, tiras, filas y mosaicos de <div>) ────────────────

/** `hoverMark` en HTML: la barra señalada, en fósforo y con su brillo. */
export const hoverMarkBar = 'bg-phosphor shadow-glow-bar';
/** `hoverTransition` en HTML. */
export const hoverTransitionHtml =
  'transition-[opacity,background-color,box-shadow,filter] duration-150 motion-reduce:transition-none';

/** La caja de una marca, en px del contenedor `relative` de la gráfica. */
export type MarkBox = { x: number; y: number; width: number; height: number };

/** Dónde va una ficha (`left`/`top` de `ChartTip`). */
export type TipAt = { left: number; top: number };

type TipSize = { width: number; height: number };
const TIP_SIZE: TipSize = { width: CHART_TIP_WIDTH, height: CHART_TIP_HEIGHT };

/**
 * La ficha debajo (o encima) de una marca alargada (una fila, una tira):
 * centrada en `x` y sin salirse de `[0, width]`; debajo si cabe en `bottom`,
 * si no encima. A un lado taparía el rótulo de la propia fila.
 */
export const tipBeside = (
  mark: MarkBox,
  x: number,
  area: { width: number; top: number; bottom: number },
  size: TipSize = TIP_SIZE,
  gap = 8,
): TipAt => {
  const left = Math.min(Math.max(0, x - size.width / 2), Math.max(0, area.width - size.width));
  const below = mark.y + mark.height + gap;
  const above = mark.y - gap - size.height;
  const top = below + size.height <= area.bottom || above < area.top ? below : above;
  return { left, top };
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
  size: TipSize = TIP_SIZE,
  gap = 14,
): TipAt => {
  const fitsRight = x + gap + size.width <= area.right;
  const fitsLeft = x - gap - size.width >= area.left;
  if (fitsRight || fitsLeft) return chartTipPosition(x, y, area, size, gap);
  const left = Math.min(Math.max(x - size.width / 2, area.left), area.right - size.width);
  const above = y - gap - size.height;
  return { left, top: above >= area.top ? above : y + gap };
};
