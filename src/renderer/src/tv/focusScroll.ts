// LEER LO QUE NO CABE (TV-H6). Una fila enfocable más alta que su panel (una
// nota de sesión larga) no se podía leer entera con teclado ni mando: el
// foco saltaba a la siguiente fila —o se quedaba quieto en la última— y la
// mitad de la nota quedaba cortada para siempre. La regla de las teles: si lo
// enfocado sigue asomando por fuera en la dirección pulsada, esa pulsación
// DESPLAZA su panel un paso en vez de mover el foco; cuando ya se ve el borde,
// la siguiente mueve el foco como siempre.
//
// Pura (solo números) para probarla sin DOM; focus.tsx mide y aplica.

/** Lo que se ve de un panel desplazable en vertical y dónde cae lo enfocado. */
export interface TallScrollInput {
  readonly dir: 'up' | 'down';
  /** scrollTop al que va el panel (el objetivo del deslizamiento en vuelo, si lo hay). */
  readonly scrollTop: number;
  readonly maxScrollTop: number;
  readonly clientHeight: number;
  /** El colchón del panel (scroll-padding), en px. */
  readonly padTop: number;
  readonly padBottom: number;
  /** Arriba de lo enfocado respecto al borde visible del panel, con el scroll de `scrollTop`. */
  readonly elementTop: number;
  /** Su alto de maquetación (offsetHeight): sin el escalado del foco. */
  readonly elementHeight: number;
}

/** El paso de desplazamiento: un 80 % del panel, para no perder el hilo de la línea. */
export const TALL_SCROLL_STEP = 0.8;

/**
 * El scrollTop al que desplazar el panel en vez de mover el foco, o null si lo
 * enfocado cabe (o ya se ve su borde en esa dirección) y el foco debe moverse.
 */
export function tallScrollTarget(input: TallScrollInput): number | null {
  const view = input.clientHeight - input.padTop - input.padBottom;
  // Solo lo que NO cabe: una fila normal ya la deja entera glideIntoView, y
  // medida contra el objetivo (no el scroll de este frame) nunca asoma.
  if (input.elementHeight <= view) return null;
  const step = Math.max(1, Math.round(input.clientHeight * TALL_SCROLL_STEP));
  const hiddenAbove = input.padTop - input.elementTop;
  const hiddenBelow =
    input.elementTop + input.elementHeight - (input.clientHeight - input.padBottom);
  let target: number;
  if (input.dir === 'down') {
    if (hiddenBelow <= 1) return null;
    target = input.scrollTop + Math.min(step, hiddenBelow);
  } else {
    if (hiddenAbove <= 1) return null;
    target = input.scrollTop - Math.min(step, hiddenAbove);
  }
  target = Math.max(0, Math.min(input.maxScrollTop, target));
  return Math.abs(target - input.scrollTop) < 1 ? null : target;
}

/**
 * Dónde dejar un panel para enseñar algo recién enfocado (la alineación
 * 'nearest' de siempre), salvo que no quepa: entonces se alinea su PRINCIPIO,
 * que es por donde se lee — antes se alineaba el final y la nota larga
 * aparecía empezada por la mitad.
 *
 * `top` y `bottom` son las distancias al borde visible del panel, con márgenes
 * y colchones ya sumados, con el scroll de `scrollTop`. Devuelve null si ya se
 * ve como toca (el llamante conserva el objetivo que llevara).
 *
 * `span` es lo que ocupa SIN transformaciones (el alto de maquetación más
 * márgenes y colchones): el rect de lo enfocado incluye el escalado del foco,
 * y una carátula un 6 % más grande en una fila justa no es "algo que no cabe".
 * Sin darlo, vale `bottom - top`.
 */
export function nearestScrollTop({
  scrollTop,
  top,
  bottom,
  clientHeight,
  span = bottom - top,
}: {
  scrollTop: number;
  top: number;
  bottom: number;
  clientHeight: number;
  span?: number;
}): number | null {
  if (span > clientHeight) return Math.abs(top) < 0.5 ? null : scrollTop + top;
  if (top < 0) return scrollTop + top;
  if (bottom > clientHeight) return scrollTop + bottom - clientHeight;
  return null;
}
