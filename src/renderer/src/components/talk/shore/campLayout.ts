// LAS CAJAS EN LA ARENA, MEDIDAS (Talk «la orilla»): dónde se ponen y a qué
// escala. En la apertura, hasta cuatro cajas de pie en un arco suave bajo la
// caja de escribir, juntas (sin hueco en medio), las dos de fuera un poco más
// abajo y más inclinadas. En una charla, abajo a la derecha, un grupo suelto:
// la caja del juego de la charla, más grande, y las que miró la última
// respuesta. El tamaño sale del sitio que hay; los pies de las cajas conservan
// su letra. Todo en px de pantalla, desde el origen del grupo (el centro de su
// base). Puro: se prueba solo.

/** Por debajo de este ancho, una columna: las charlas se abren encima y las cajas se esconden al hablar. */
export const SHORE_WIDE = 1100;
/** Por debajo de este ancho, el arco de la apertura pasa a una lista de preguntas. */
export const SHORE_NARROW = 760;

/** La caja del arco a escala 1 (px) y su proporción. */
export const BOX_W = 132;
const BOX_RATIO = 4 / 3;
/** Lo mínimo que mide el pie de una caja (px), para que la pregunta respire. */
export const CAPTION_MIN_W = 164;
/** El alto que se reserva para el pie de las cajas del arco (dos o tres líneas). */
export const CAPTION_ROOM = 112;
/** El hueco entre lo de arriba (la caja de escribir) y el arco (px). */
const RING_GAP = 34;

export type CampPlace = {
  /** El origen del grupo, desde la izquierda de la orilla (px). */
  x: number;
  /** Su base, desde abajo de la orilla (px). */
  y: number;
  scale: number;
  /** Sin sitio (una columna con una charla abierta): no se pinta. */
  hidden: boolean;
};

const clamp = (min: number, value: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export type BoxSlot = {
  /** El centro de la caja, desde el origen (px). */
  x: number;
  /** Su base, desde la base del grupo (px). */
  y: number;
  width: number;
  /** Grados. */
  tilt: number;
  /** Más atrás: un poco más apagada. */
  back?: boolean;
};

/** El alto de una caja de este ancho. */
export const boxHeight = (width: number): number => width * BOX_RATIO;

/** El ancho del pie de una caja del arco a esta escala. */
export const captionWidth = (scale: number): number => Math.max(BOX_W * scale + 44, CAPTION_MIN_W);

/** De centro a centro entre dos cajas del arco: juntas, pero sin que se pisen los pies. */
const ringStep = (scale: number): number =>
  Math.max(BOX_W * scale + 22 * scale, captionWidth(scale) + 12);

/**
 * Los puestos del arco para `count` cajas (cuatro como mucho), de izquierda a
 * derecha y centrados en el origen: las de fuera (con tres o cuatro) más abajo
 * y más inclinadas.
 */
export function ringSlots(count: number, scale: number): BoxSlot[] {
  const n = Math.min(4, Math.max(0, count));
  const step = ringStep(scale);
  const width = BOX_W * scale;
  return Array.from({ length: n }, (_, index) => {
    const offset = index - (n - 1) / 2;
    const outer = n >= 3 && (index === 0 || index === n - 1);
    const side = offset < 0 ? -1 : offset > 0 ? 1 : 0;
    return {
      x: offset * step,
      y: (outer ? 4 : 26) * scale,
      width,
      tilt: side * (outer ? 3 : 1.2),
    };
  });
}

/** Lo que ocupa el arco hacia cada lado desde su centro (px). */
export const ringReach = (scale: number, count: number): number => {
  const slots = ringSlots(count, scale);
  return Math.max(
    0,
    ...slots.map((slot) => Math.abs(slot.x) + Math.max(slot.width, captionWidth(scale)) / 2),
  );
};

/** La caja del juego de la charla: la más grande, delante a la izquierda del grupo. */
export const subjectSlot = (scale: number): BoxSlot => ({
  x: -110 * scale,
  y: 0,
  width: 124 * scale,
  tilt: -3,
});

const LOOKED = [
  // Delante, a la derecha del juego de la charla.
  [40, 10, 3, false],
  [118, 26, -2, false],
  [196, 6, 4, false],
  // Detrás, un poco más pequeñas y apagadas.
  [78, 76, -3, true],
  [156, 84, 2, true],
  [236, 64, -4, true],
] as const;

/** Cuántas de las que miró caben en el grupo (el resto lo dice la fila del hilo). */
export const LOOKED_IN_CAMP = LOOKED.length;

/** Las que miró, en el grupo suelto junto a la caja del juego. */
export const lookedSlots = (scale: number): BoxSlot[] =>
  LOOKED.map(([x, y, tilt, back]) => ({
    x: x * scale,
    y: y * scale,
    width: (back ? 52 : 62) * scale,
    tilt,
    back,
  }));

/** El grupo de una charla, de su borde izquierdo a su borde derecho, a escala 1. */
const GROUP_LEFT = -172;
const GROUP_RIGHT = 262;

/**
 * Dónde va el grupo. En la apertura, `top` es dónde acaba lo de arriba (el
 * titular, la caja de escribir y la pastilla de las notas), desde arriba de la
 * orilla, y `ring` cuántas cajas hay en el arco.
 */
export function layoutCamp(input: {
  mode: 'opening' | 'talk';
  width: number;
  height: number;
  /** El ancho de «Other nights» a la izquierda (0 en una columna). */
  nights: number;
  /** El ancho de la columna de las cajas (en una charla). */
  column: number;
  top: number;
  ring: number;
  /** Sin pies bajo las cajas (llegando desde un juego: la caja sola, ya elegida). */
  bare?: boolean;
}): CampPlace {
  const { width, height, nights } = input;
  if (input.mode === 'talk') {
    if (width < SHORE_WIDE) return { x: width / 2, y: 40, scale: 0.6, hidden: true };
    const column = Math.max(250, input.column);
    const scale = clamp(0.55, column / 560, 1.2);
    // Centrado en su columna.
    const x = width - column / 2 - ((GROUP_LEFT + GROUP_RIGHT) / 2) * scale;
    return { x, y: 40, scale, hidden: false };
  }
  const x = nights + (width - nights) / 2;
  if (width < SHORE_NARROW) return { x, y: 40, scale: 0.7, hidden: true };
  // Del alto que queda bajo lo de arriba: la caja (levantada) y su pie.
  const room = height - input.top - RING_GAP - CAPTION_ROOM - 12;
  let scale = clamp(0.5, room / (boxHeight(BOX_W) + 26), 1.05);
  // Y del ancho: que el arco y sus pies quepan a los dos lados.
  const half = (width - nights) / 2 - 20;
  while (scale > 0.5 && ringReach(scale, input.ring) > half) scale = Math.max(0.5, scale - 0.02);
  scale = Math.round(scale * 1000) / 1000;
  // Bajo lo de arriba, en medio del sitio que queda (un poco más arriba que
  // el centro): la base del arco, desde abajo de la orilla.
  const caption = input.bare ? 24 : CAPTION_ROOM;
  const block = boxHeight(BOX_W * scale) + 26 * scale + caption;
  const gap = Math.max(RING_GAP, (height - input.top - block) * 0.42);
  const y = Math.max(caption, height - input.top - gap - boxHeight(BOX_W * scale) - 26 * scale);
  return { x, y, scale, hidden: false };
}
