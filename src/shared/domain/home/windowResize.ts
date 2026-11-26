// HOME 2.0: LA VENTANA AL CAMBIAR DE TAMAÑO. Mientras se arrastra el borde de
// la app, la ciudad no se vuelve a colocar a cada paso: se queda la última
// colocada, apoyada en la línea del agua y empezando a la derecha de la caja
// de delante (`heldCityShift`), y la ventana la recorta o le deja aire. Cuando
// el tamaño lleva un momento quieto (`WINDOW_SETTLE_MS`), se coloca una vez
// para el tamaño nuevo. Aquí, lo que se decide sin DOM: qué tamaño cuenta,
// dónde empieza la ciudad, cuánto esperar y cuánto se corre lo retenido.
//
// Lo usa ShelfWindow, que va en el arranque: este fichero no importa nada.

/** Lo que tiene que estar quieto el tamaño para darlo por bueno (ms). */
export const WINDOW_SETTLE_MS = 160;
/** Dónde empieza la ciudad si no hay caja delante (fracción del ancho). */
export const CITY_LOOSE_START = 0.02;
/** Lo más a la derecha que empieza la ciudad (fracción del ancho). */
export const CITY_MAX_START = 0.6;

/** Lo que mide la ventana y dónde empieza su ciudad. */
export type WindowBox = {
  width: number;
  height: number;
  /** Dónde empieza la ciudad, como fracción del ancho (milésimas). */
  start: number;
  /** El borde derecho de la caja de delante (px), o null si no hay caja. */
  edge: number | null;
};

export const EMPTY_WINDOW_BOX: WindowBox = {
  width: 0,
  height: 0,
  start: CITY_LOOSE_START,
  edge: null,
};

/**
 * La caja de la ventana a partir de lo medido: su ancho y alto (px) y dónde
 * acaba la caja de delante (px desde el borde izquierdo, ya con su margen; 0
 * o menos si no hay).
 */
export const windowBoxOf = (width: number, height: number, right: number): WindowBox => {
  const w = Math.round(width);
  const start = w > 0 && right > 0 ? Math.min(CITY_MAX_START, right / w) : CITY_LOOSE_START;
  return {
    width: w,
    height: Math.round(height),
    start: Math.round(start * 1000) / 1000,
    edge: right > 0 ? right : null,
  };
};

export const sameWindowBox = (a: WindowBox, b: WindowBox): boolean =>
  a.width === b.width && a.height === b.height && a.start === b.start && a.edge === b.edge;

/** Dónde empieza la ciudad de esta caja (px desde el borde izquierdo). */
export const cityStartPx = (box: WindowBox): number => Math.round(box.start * box.width);

/**
 * Cuánto esperar antes de colocar la ciudad para `live`, con la colocada para
 * `settled`: nada la primera vez (Home se pinta con su ciudad), null si no ha
 * cambiado nada y, si no, `WINDOW_SETTLE_MS` desde el último cambio.
 */
export const settleDelay = (settled: WindowBox, live: WindowBox): number | null => {
  if (settled.width <= 0) return 0;
  if (sameWindowBox(settled, live)) return null;
  return WINDOW_SETTLE_MS;
};

/**
 * Cuánto se corre la ciudad retenida (px, en horizontal) para seguir
 * empezando a la derecha de la caja de delante con el tamaño de ahora. En
 * vertical no hace falta: todo se apoya en la línea del agua, que ya sigue al
 * tamaño por CSS. Sin ciudad colocada, nada.
 */
export const heldCityShift = (settled: WindowBox, live: WindowBox): number =>
  settled.width <= 0 ? 0 : cityStartPx(live) - cityStartPx(settled);
