import { MAX_PACE_WEEKS, SHELF_PX_PER_HOUR, type ShelfSlab } from './shelf';

// LA PILA EN COLUMNAS: la pila nunca pasa del alféizar. Cuando la siguiente
// losa ya no cabe en el hueco (del suelo al alféizar), o cuando su nombre ya no
// cabe en la columna de nombres, sigue en otra columna a la derecha. Se lee
// como un texto: de arriba abajo y de izquierda a derecha; la primera columna
// es lo siguiente que jugarás. El grosor sigue siendo tiempo real (una sola
// escala, `SHELF_PX_PER_HOUR`): una losa más alta que el hueco se recorta al
// hueco y queda marcada (`cut`), nunca se encoge la escala.
//
// Si aun así no caben todas las columnas en el ancho, se enseñan por tandas
// (`pileBatch`): lo que queda detrás, con cuántos juegos y horas, se pasa con
// un botón en el suelo.

/** Alto de una losa sin duración conocida (sin cronometrar o sin salir). */
export const PILE_FLAT_PX = 12;
/** Lo más fina que se dibuja una losa con horas. */
export const PILE_MIN_PX = 3;

/** El alto de una losa a la escala de toda la estantería, sin recortar. */
export const slabPx = (slab: Pick<ShelfSlab, 'kind' | 'yours'>): number =>
  slab.kind === 'timed' && slab.yours !== null
    ? Math.max(PILE_MIN_PX, Math.round(slab.yours * SHELF_PX_PER_HOUR))
    : PILE_FLAT_PX;

export type PileColumnItem = {
  /** Alto de la losa en px (`slabPx`). */
  height: number;
  /** Alto que ocupa su nombre al lado, con su hueco; 0 si lo lleva dentro. */
  label: number;
};

export type PileColumnSlab = {
  /** Su sitio en la pila entera (0 = lo siguiente). */
  index: number;
  /** Alto dibujado: el suyo, o el del hueco si es más alta (`cut`). */
  height: number;
  cut: boolean;
};

export type PileColumn = {
  slabs: PileColumnSlab[];
  /** Lo que miden sus losas juntas. */
  height: number;
  /** Lo que miden sus nombres juntos. */
  labels: number;
};

/**
 * Reparte las losas, en orden, en columnas de `room` px de alto como mucho.
 * Una columna se cierra cuando la siguiente losa no cabe o cuando su nombre ya
 * no cabe; una columna vacía acepta siempre la siguiente (recortada si hace
 * falta), así que nunca hay columnas vacías ni bucles.
 */
export const pileColumns = (items: readonly PileColumnItem[], room: number): PileColumn[] => {
  const space = Math.max(1, room);
  const columns: PileColumn[] = [];
  let column: PileColumn | null = null;
  items.forEach((item, index) => {
    const cut = item.height > space;
    const height = cut ? space : Math.max(0, item.height);
    const label = Math.max(0, item.label);
    if (
      column === null ||
      (column.slabs.length > 0 &&
        (column.height + height > space || (label > 0 && column.labels + label > space)))
    ) {
      column = { slabs: [], height: 0, labels: 0 };
      columns.push(column);
    }
    column.slabs.push({ index, height, cut });
    column.height += height;
    column.labels += label;
  });
  return columns;
};

/** Cuántos juegos y cuántas horas tuyas (de los cronometrados) hay en unas columnas. */
export type PileCount = { games: number; hours: number };

export type PileBatch = {
  /** La tanda que se enseña (0 = la primera), ya dentro de rango. */
  page: number;
  pages: number;
  /** Las columnas de esta tanda. */
  columns: PileColumn[];
  /** Lo de las tandas anteriores. */
  front: PileCount;
  /** Lo de las tandas siguientes. */
  behind: PileCount;
};

/**
 * La tanda `page` de `perPage` columnas. `hours[i]` son las horas tuyas de la
 * losa `i` (0 si no tiene); para decir qué queda delante y detrás.
 */
export const pileBatch = (
  columns: readonly PileColumn[],
  perPage: number,
  page: number,
  hours: readonly number[],
): PileBatch => {
  const size = Math.max(1, Math.floor(perPage));
  const pages = Math.max(1, Math.ceil(columns.length / size));
  const at = Math.min(Math.max(0, Math.floor(page)), pages - 1);
  const count = (list: readonly PileColumn[]): PileCount => {
    let games = 0;
    let sum = 0;
    for (const column of list) {
      for (const slab of column.slabs) {
        games += 1;
        sum += hours[slab.index] ?? 0;
      }
    }
    return { games, hours: sum };
  };
  return {
    page: at,
    pages,
    columns: columns.slice(at * size, at * size + size),
    front: count(columns.slice(0, at * size)),
    behind: count(columns.slice(at * size + size)),
  };
};

/** Cuántas columnas de `column` px, separadas por `gap`, caben en `width`. */
export const columnsThatFit = (width: number, column: number, gap: number): number =>
  Math.max(1, Math.floor((width + gap) / (column + gap)));

// LA REGLA DE LA PILA dice semanas de tus tardes solo hasta donde una previsión
// es honesta: un año (`MAX_PACE_WEEKS`, el mismo tope que `weeksAtPace`). La
// última marca es «a year»; más allá no hay marcas ni semanas de tres cifras, y
// la columna que empieza pasado el año lo dice: «more than a year».

export type PileRulerMark = { hours: number; text: string };

/** Las marcas de semanas (cada cuatro) entre `from` y `to` horas de pila. */
export const pileWeekMarks = (from: number, to: number, weekHours: number): PileRulerMark[] => {
  if (!(weekHours > 0)) return [];
  const marks: PileRulerMark[] = [];
  const first = Math.max(4, Math.ceil(from / weekHours / 4) * 4);
  for (let week = first; week <= MAX_PACE_WEEKS; week += 4) {
    const hours = week * weekHours;
    if (hours > to) break;
    marks.push({ hours, text: week === MAX_PACE_WEEKS ? 'a year' : `${week} wk` });
  }
  return marks;
};

/** Un rótulo de la regla de la pila, ya colocado (px desde arriba). */
export type PileRulerTick = { y: number; text: string; flag: boolean };

/** El hueco mínimo entre dos rótulos de la regla (12 px de letra y aire). */
export const PILE_TICK_GAP_PX = 18;

/**
 * Qué rótulos de la regla se pintan sin montarse: primero las fechas (las
 * banderas), luego «now» (el ancla de la regla) y luego las marcas, cada una
 * solo si no cae a menos de `gap` de otra ya puesta. Con una pila corta, «now»
 * y «4 wk» se pintaban uno encima de otro (v13): ahora gana «now».
 */
export const placePileTicks = (
  flags: readonly PileRulerTick[],
  now: PileRulerTick | null,
  marks: readonly PileRulerTick[],
  gap: number = PILE_TICK_GAP_PX,
): PileRulerTick[] => {
  const placed: PileRulerTick[] = [];
  const near = (y: number, within: number): boolean =>
    placed.some((tick) => Math.abs(tick.y - y) < within);
  for (const flag of flags) if (!near(flag.y, 1)) placed.push(flag);
  if (now && !near(now.y, gap)) placed.push(now);
  for (const mark of marks) if (!near(mark.y, gap)) placed.push(mark);
  return placed;
};

/** Lo que dice encima una columna que continúa la anterior, a `at` horas de pila. */
export const pileColumnCaption = (at: number, weekHours: number | null): string => {
  if (weekHours === null || !(weekHours > 0)) return `from ${Math.round(at)} h`;
  const weeks = Math.round(at / weekHours);
  return weeks > MAX_PACE_WEEKS ? 'more than a year' : `from ${weeks} wk`;
};
