// HOME 2.0: CÓMO SE MUEVE LA CIUDAD ENTERA. Dos momentos, decididos aquí sin
// DOM y pintados por City.tsx con un número fijo de capas animadas, sea cual
// sea la ciudad:
//
// - LA LLEGADA, una vez por sesión de la app: la ciudad sale de la bruma de la
//   noche como siluetas oscuras y la luz se enciende en una ola que empieza en
//   la obra de delante (o en la caja de delante) y corre por el perfil hacia
//   los lados. Las siluetas son un velo negro con la forma exacta de las piezas
//   (`cityArrivalRects`), en dos mitades que se retiran hacia fuera
//   (`cityArrivalWave`); en el agua, lo mismo del revés.
// - EL REACOMODO tras cambiar de tamaño: la ciudad recién colocada sale donde
//   estaba la retenida y se desliza a su sitio (`cityGlide`), una sola capa.

import { CITY_END, CITY_ROWS, type CityLayout } from './city';

/** La bruma: de siluetas tenues a la ciudad entera (ms). */
export const CITY_ARRIVAL_HAZE_MS = 360;
/** La ola de luz empieza un poco después... */
export const CITY_ARRIVAL_WAVE_DELAY_MS = 140;
/** ...y tarda esto en llegar al extremo más lejano. */
export const CITY_ARRIVAL_WAVE_MS = 600;
/** El borde blando de la ola (px). Es el mismo que el de la máscara en City.tsx. */
export const CITY_ARRIVAL_FEATHER = 48;
/**
 * Lo oscuro del velo: negro con esta opacidad sobre una pieza opaca es lo
 * mismo que `brightness(1 - CITY_ARRIVAL_DARK)` (el filtro de mientras sube).
 */
export const CITY_ARRIVAL_DARK = 0.82;
/** Lo que dura la subida de cada edificio (`afterplay-city-rise`, .9 s). */
export const CITY_RISE_MS = 900;

/** Cuándo acaba la llegada entera, desde que la ciudad sale (ms). */
export const CITY_ARRIVAL_MS = CITY_ARRIVAL_WAVE_DELAY_MS + CITY_ARRIVAL_WAVE_MS;

/** Cuándo acaba la subida de `count` piezas escalonadas `delay` ms. */
export const cityRiseEndMs = (count: number, delay: number): number =>
  Math.round(Math.max(0, count - 1) * Math.max(0, delay)) + CITY_RISE_MS;

/**
 * Un rectángulo del velo, en px del lienzo (arriba a la izquierda; suelo
 * abajo), con lo opaco que va (de 0 a 1, antes de `CITY_ARRIVAL_DARK`).
 */
export type ArrivalRect = { x: number; y: number; width: number; height: number; alpha: number };

/**
 * Las siluetas: un rectángulo por pieza (edificios, lo construido de las obras
 * y las torres), en un lienzo del alto del cielo con el suelo abajo, medio
 * píxel más grandes por cada lado para que no asome luz por los bordes. Lo que
 * pasa del cielo se recorta. En orden de pintado (de atrás adelante): las
 * filas de atrás, que ya se ven apagadas por su velo, se oscurecen en
 * proporción a lo que aún se ve de ellas (`1 − velo`, frente a la de
 * delante), para no salir como siluetas negras que luego se desvanecen.
 */
export const cityArrivalRects = (
  layout: Pick<CityLayout, 'buildings' | 'sites' | 'endless'>,
  sky: number,
): ArrivalRect[] => {
  const front = Math.max(0.01, 1 - (CITY_ROWS[0]?.veil ?? 0));
  return [...layout.buildings, ...layout.sites, ...layout.endless]
    .map((piece) => {
      const height = Math.min(sky, piece.height) + 0.5;
      const veil = 'row' in piece && piece.row > 0 ? piece.veil : null;
      return {
        z: piece.z,
        rect: {
          x: piece.left - 0.5,
          y: Math.max(0, sky - height),
          width: piece.width + 1,
          height,
          alpha: veil === null ? 1 : Math.round(Math.min(1, (1 - veil) / front) * 100) / 100,
        },
      };
    })
    .sort((a, b) => a.z - b.z)
    .map((item) => item.rect);
};

/**
 * Dónde empieza la ola (px desde el borde izquierdo): en el centro de la obra
 * de delante si la hay; si no, donde empieza la ciudad, a la derecha de la
 * caja de delante.
 */
export const cityArrivalOrigin = (layout: Pick<CityLayout, 'sites'>, startPx: number): number => {
  const lead = layout.sites.find((placed) => placed.site.lead);
  return lead ? lead.left + lead.width / 2 : startPx;
};

/** Una mitad del velo: dónde está, cuánto mide, cuánto se retira y en cuánto. */
export type ArrivalHalf = { left: number; width: number; travel: number; duration: number };

/**
 * Las dos mitades del velo: la de la izquierda cubre hasta el origen y se
 * retira hacia la izquierda; la otra, desde el origen hacia la derecha. Las
 * dos a la misma velocidad (la más larga tarda `CITY_ARRIVAL_WAVE_MS`), para
 * que se lea como una sola ola. No se solapan: dos velos uno encima del otro
 * harían una banda más oscura.
 */
export const cityArrivalWave = (
  width: number,
  origin: number,
): { left: ArrivalHalf; right: ArrivalHalf } => {
  const w = Math.max(0, width);
  const at = Math.round(Math.min(w, Math.max(0, origin)));
  const longest = Math.max(1, at, w - at);
  const duration = (distance: number): number =>
    Math.max(1, Math.round((CITY_ARRIVAL_WAVE_MS * distance) / longest));
  return {
    left: { left: 0, width: at, travel: -at, duration: duration(at) },
    right: { left: at, width: w - at, travel: w - at, duration: duration(w - at) },
  };
};

// ── El reacomodo tras cambiar de tamaño ─────────────────────────────────────

/** Lo que dura el deslizamiento de la ciudad a su sitio nuevo (ms). */
export const CITY_GLIDE_MS = 280;

/** Lo que define dónde cae la ciudad: el ancho, dónde empieza y su zoom. */
export type CityFrame = { width: number; startPx: number; zoom: number };

/**
 * El deslizamiento: la transformación que pone la ciudad recién colocada
 * (`to`) donde se veía la retenida (`from`), para animarla hasta quitarla.
 * La retenida se corría para empezar donde empieza la nueva, así que el punto
 * fijo es ese comienzo, sobre la línea del agua; en horizontal escala lo que
 * escala el tramo de la ciudad y en vertical lo que escala su zoom. Null si
 * no hay nada que mover.
 */
export const cityGlide = (
  from: CityFrame,
  to: CityFrame,
): { scaleX: number; scaleY: number; originX: number } | null => {
  const span = (frame: CityFrame): number => Math.max(1, CITY_END * frame.width - frame.startPx);
  const scaleX = Math.round((span(from) / span(to)) * 10_000) / 10_000;
  const scaleY = Math.round((from.zoom / Math.max(0.001, to.zoom)) * 10_000) / 10_000;
  if (Math.abs(scaleX - 1) < 0.002 && Math.abs(scaleY - 1) < 0.002) return null;
  return { scaleX, scaleY, originX: to.startPx };
};
