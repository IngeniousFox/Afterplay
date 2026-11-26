// HOME 2.0: LA CIUDAD AL OTRO LADO DEL AGUA.
//
// El fondo de Home es una ventana, y al otro lado hay una ciudad hecha con lo
// que has jugado: un edificio por partida terminada, tan alto como sus horas
// (la misma escala que la balda, `SHELF_PX_PER_HOUR`). Lo reciente, delante;
// lo viejo, en filas de profundidad detrás, más pequeñas y oscuras (con pocas
// partidas, las tres capas de siempre: los tres últimos años delante, los
// cuatro de antes en medio y el resto lejos, a la izquierda; con cientos, más
// filas, hasta `CITY_MAX_ROWS`). Lo que tienes en las manos sigue en obras al
// final, con el plano (la duración habitual a tu ritmo) como contorno; lo
// infinito nunca tiene tejado.
//
// `buildCity` decide qué hay; `layoutCity` dónde, en píxeles, con un azar de
// semilla estable (sale de la clave de cada partida, no de su posición, para
// que la ciudad no se mueva al añadir un edificio), crecida con el cielo que
// haya (`cityZoom`) y con todo apoyado en la línea del agua; `moonPhase` dice
// qué luna hay esta noche (vive en sky.ts, que Home carga sin la ciudad). Puro:
// sin React, sin DOM, con `now` inyectado.

import type { BookcaseBook } from './bookcase';
import type { Ms } from './homeCommon';
import { mulberry32 } from './sky';
import {
  SHELF_PX_PER_HOUR,
  type ShelfCartridge,
  type ShelfHand,
  type ShelfPrecision,
} from './shelf';

// ── Las reglas, con sus números ─────────────────────────────────────────────

/** Las tres capas de la ciudad, de la más cercana a la más lejana. */
export type CityLayer = 'near' | 'mid' | 'far';

/**
 * Una fila de profundidad de la ciudad. Las filas van de delante (0) hacia
 * atrás: cada una más pequeña, más oscura y con menos luz que la anterior, en
 * progresión suave y con suelo de escala. Todas pisan la línea del agua: la
 * distancia se cuenta solo con la escala, el velo y el orden, nunca elevando
 * la base. Las tres primeras son las tres capas de siempre (delante, en medio
 * y lejos), con sus mismos números.
 */
export type CityRowRule = {
  /** Escala de alto frente a la balda (la de delante, la regla honesta: 1). */
  scale: number;
  /** Ancho del edificio, de-a (px, antes del zoom y de la densidad). */
  width: readonly [number, number];
  /** El velo de la distancia (opacidad de la noche sobre la carátula). */
  veil: number;
  /** Tope de la proporción de ventanas encendidas. */
  lit: number;
  /** El tramo mínimo que ocupa, como fracción del de la ciudad... */
  minSpan: number;
  /** ...y dónde está su centro (lo lejano, a la izquierda). */
  center: number;
};

export const CITY_ROWS: readonly CityRowRule[] = [
  { scale: 1, width: [13, 19], veil: 0.42, lit: 1, minSpan: 0.48, center: 0.76 },
  { scale: 0.78, width: [10, 15], veil: 0.6, lit: 0.24, minSpan: 0.36, center: 0.49 },
  { scale: 0.58, width: [7, 11], veil: 0.74, lit: 0.13, minSpan: 0.44, center: 0.22 },
  { scale: 0.5, width: [6, 10], veil: 0.76, lit: 0.1, minSpan: 0.44, center: 0.3 },
  { scale: 0.45, width: [5, 9], veil: 0.79, lit: 0.08, minSpan: 0.44, center: 0.36 },
  { scale: 0.42, width: [5, 8], veil: 0.82, lit: 0.07, minSpan: 0.44, center: 0.4 },
  { scale: 0.4, width: [4, 7], veil: 0.85, lit: 0.06, minSpan: 0.44, center: 0.44 },
];
/** El tope de filas: más allá, la última admite más solape (es fondo). */
export const CITY_MAX_ROWS = CITY_ROWS.length;
/**
 * El paso mínimo legible entre vecinos de una fila, frente al ancho medio de
 * sus edificios: por debajo, se abre otra fila detrás.
 */
export const CITY_MIN_PITCH = 0.58;
/** El paso cómodo: con pocos edificios, la fila no se estira más que esto. */
const CITY_EASY_PITCH = 1;
/** Lo más que encoge el ancho con la densidad (la de delante, ≈ 6 px). */
const CITY_MIN_GIRTH = 6 / 13;
/**
 * Desde esta fila hacia atrás, los edificios se pintan en un lienzo de fondo
 * (carátula pequeña, velo y ventanas) y su nodo solo sirve para señalarlos.
 */
export const CITY_BACKDROP_ROW = 3;
/** El primer `z` de la fila de delante; cada fila hacia atrás, 2000 menos. */
const FRONT_Z = 3000;
const ROW_Z_STEP = 2000;
/**
 * El zócalo y la cornisa de hormigón de un edificio emulado (px): proporcional
 * a su alto, nunca menos de 2 ni más de un cuarto del edificio.
 */
export const cityConcreteBand = (height: number): number =>
  Math.max(1, Math.min(Math.floor(height / 4), Math.max(2, Math.round(height * 0.08))));
/**
 * El `z` del lienzo de las filas de fondo, por debajo de todo: cualquier pieza
 * de cualquier fila (también las de atrás, con `z` negativo) queda encima de
 * él y se puede señalar.
 */
export const CITY_BACKDROP_Z = -20000;
/** El `z` más alto de una fila: hasta ahí sube un edificio al señalarlo. */
export const cityRowTopZ = (row: number): number => FRONT_Z - ROW_Z_STEP * row + ROW_Z_STEP - 1;

/** El barrio de delante: el año actual y los dos anteriores. */
export const CITY_NEAR_YEARS = 3;
/** El de en medio: los cuatro años antes de esos. */
export const CITY_MID_YEARS = 4;

/** Ventanas encendidas: el año actual, el anterior, el de antes, y por capa. */
const LIT_NEAR: readonly number[] = [0.52, 0.42, 0.34];
const LIT_MID = 0.24;
const LIT_FAR = 0.13;
/** Un emulado tiene menos vida dentro. */
const LIT_EMULATED = 0.6;
/** Las torres sin tejado. */
const LIT_ENDLESS = 0.44;

/** Donde acaba la ciudad, como fracción del ancho de la ventana. */
export const CITY_END = 0.9;
/** Donde empiezan las obras, como fracción del ancho. */
export const CITY_SITES_FROM = 0.915;
const SITE_WIDTH = 17;
const SITE_MAX_STEP = 27;
const SITE_SPREAD = 0.075;
const ENDLESS_WIDTH = 17;
const ENDLESS_WIDE = 24;
/** Una torre sin tejado más alta que esto se queda detrás del barrio de delante. */
const ENDLESS_BEHIND_PX = 200;
/** La luz del mástil solo se ve si la torre acaba bastante por debajo del cielo. */
const ENDLESS_MAST_MARGIN = 20;
const MAX_WINDOW_ROWS = 64;

/** El cielo para el que están pensados estos números (px): la ventana a 392. */
export const CITY_DESIGN_SKY = 214;
/** Lo más que crece la ciudad con una ventana grande. */
export const CITY_MAX_ZOOM = 2.6;
/**
 * El ancho de ventana (px) cuyo solape entre vecinos es el de referencia (la
 * ventana a 1600): con zoom, un edificio solo engorda si la ventana es más
 * ancha en proporción, para que no se pisen más que ahí.
 */
export const CITY_REFERENCE_WIDTH = 1576;

/**
 * Cuánto crece la ciudad con el cielo que haya: 1 con el de diseño, en
 * proporción por encima, con tope.
 */
export const cityZoom = (sky: number): number =>
  Math.round(Math.min(CITY_MAX_ZOOM, Math.max(1, sky / CITY_DESIGN_SKY)) * 1000) / 1000;

export const CITY_WINDOW_COLORS = {
  cold: '#c6e2ff',
  warm: '#ffe0ad',
  amber: '#ffbe5c',
} as const;
export type CityWindowColor = (typeof CITY_WINDOW_COLORS)[keyof typeof CITY_WINDOW_COLORS];

// ── Entrada y salida del modelo ─────────────────────────────────────────────

export type CityInput = {
  /** Los libros del mueble, ya en orden cronológico (`buildBookcase`). */
  books: readonly BookcaseBook[];
  /** En tus manos, en su orden (`buildShelf`). */
  hands: readonly ShelfHand[];
  /** Tus horas por hora habitual (`shelf.pace.ratio`). */
  ratio: number;
  /** Los enchufados (`shelf.plugged`). */
  plugged: readonly ShelfCartridge[];
  /** El año de hoy, en hora local. */
  year: number;
  /** El juego de delante (lleva la grúa). */
  leadId: string | null;
};

export type CityBuilding = {
  /** El id de la partida: también la semilla de su azar. */
  key: string;
  gameId: string;
  title: string;
  coverUrl: string | null;
  hours: number;
  /** Medianoche local del día en que se terminó, y la precisión de esa fecha. */
  day: Ms;
  precision: ShelfPrecision;
  year: number;
  emulated: boolean;
  /** Todos los logros (la misma regla que la línea dorada del mueble). */
  gold: boolean;
  layer: CityLayer;
  /** Proporción de ventanas encendidas. */
  lit: number;
};

export type CitySite = {
  id: string;
  title: string;
  coverUrl: string | null;
  /** Horas construidas: las que llevas. */
  hours: number;
  /** Horas del plano (`hltb × ratio`), o null sin duración habitual. */
  plan: number | null;
  /** El de delante: lleva la grúa. */
  lead: boolean;
  /** Con sesión en vivo: la luz de la grúa parpadea. */
  live: boolean;
};

export type CityEndless = {
  id: string;
  title: string;
  coverUrl: string | null;
  hours: number;
};

export type City = {
  year: number;
  buildings: CityBuilding[];
  sites: CitySite[];
  endless: CityEndless[];
};

export const layerOf = (year: number, current: number): CityLayer => {
  const ago = current - year;
  if (ago < CITY_NEAR_YEARS) return 'near';
  if (ago < CITY_NEAR_YEARS + CITY_MID_YEARS) return 'mid';
  return 'far';
};

const litOf = (year: number, current: number, emulated: boolean): number => {
  const layer = layerOf(year, current);
  const base =
    layer === 'near'
      ? (LIT_NEAR[Math.max(0, current - year)] as number)
      : layer === 'mid'
        ? LIT_MID
        : LIT_FAR;
  return base * (emulated ? LIT_EMULATED : 1);
};

export const buildCity = (input: CityInput): City => ({
  year: input.year,
  buildings: input.books.map((book) => ({
    key: book.key,
    gameId: book.gameId,
    title: book.title,
    coverUrl: book.coverUrl,
    hours: book.hours,
    day: book.day,
    precision: book.precision,
    year: book.year,
    emulated: book.emulated,
    gold: book.achievements?.all ?? false,
    layer: layerOf(book.year, input.year),
    lit: litOf(book.year, input.year, book.emulated),
  })),
  sites: input.hands.map((hand) => ({
    id: hand.id,
    title: hand.title,
    coverUrl: hand.coverUrl,
    hours: hand.hours,
    plan: hand.hltb === null ? null : hand.hltb * input.ratio,
    lead: hand.id === input.leadId,
    live: hand.live !== null,
  })),
  endless: input.plugged.map((cartridge) => ({
    id: cartridge.id,
    title: cartridge.title,
    coverUrl: cartridge.coverUrl,
    hours: cartridge.hours,
  })),
});

// ── El azar con semilla ─────────────────────────────────────────────────────

/** Una semilla de 32 bits a partir de un texto (FNV-1a). */
export const seedOf = (text: string): number => {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
};

// ── Dónde va cada cosa ──────────────────────────────────────────────────────

export type CityLayoutOptions = {
  /** Ancho de la ventana (px). */
  width: number;
  /** Alto del cielo, del horizonte hacia arriba (px). */
  sky: number;
  /** Fracción del ancho donde acaba la caja de delante (0,02 en una franja suelta). */
  start: number;
  /**
   * Cuánto crece la ciudad (≥ 1, `cityZoom`): multiplica altos, anchos y la
   * rejilla de ventanas; no las posiciones, que ya son fracciones del ancho.
   * 1 por defecto.
   */
  zoom?: number;
};

/** Las ventanas encendidas, relativas a la esquina de arriba del edificio. */
export type CityWindows = {
  /** Tamaño de cada ventana (px). */
  width: number;
  height: number;
  cells: { x: number; y: number; color: CityWindowColor }[];
};

export type PlacedBuilding = {
  building: CityBuilding;
  /** Borde izquierdo desde el de la ventana (px). */
  left: number;
  width: number;
  height: number;
  z: number;
  /** La fila de profundidad (0, delante) y su velo. */
  row: number;
  veil: number;
  /** Si va pintado en el lienzo de fondo (de la fila `CITY_BACKDROP_ROW` hacia atrás). */
  backdrop: boolean;
  windows: CityWindows;
};

export type PlacedSite = {
  site: CitySite;
  left: number;
  width: number;
  /** Lo construido (px). */
  height: number;
  /** El plano (px), o null sin él. Se dibuja si es más alto que lo construido. */
  planHeight: number | null;
  /** Dónde se apoya la grúa: lo más alto entre lo construido y el plano. */
  top: number;
  z: number;
};

export type PlacedEndless = {
  endless: CityEndless;
  left: number;
  width: number;
  height: number;
  z: number;
  /** El mástil con su luz, si la torre acaba bastante por debajo del cielo. */
  mast: boolean;
  windows: CityWindows;
};

/** Todo se apoya en la línea del agua (`bottom: 0`): ninguna pieza lleva base. */
export type CityLayout = {
  /** En el mismo orden que `city.buildings` (cronológico). */
  buildings: PlacedBuilding[];
  /** Cuántas filas de profundidad salen (de 1 a `CITY_MAX_ROWS`). */
  rows: number;
  /** Cuánto han adelgazado los edificios por la densidad (1, nada). */
  thin: number;
  sites: PlacedSite[];
  endless: PlacedEndless[];
};

const tenth = (value: number): number => Math.round(value * 10) / 10;

/**
 * Las ventanas encendidas de un edificio: una rejilla de 4×5 px (por la escala,
 * nunca por debajo de 0,7, y por el zoom) con ventanas de 2×3 centradas, y solo
 * en los pisos que se ven: uno más alto que el cielo empieza a contar desde lo
 * visible.
 */
const windowsOf = (
  random: () => number,
  width: number,
  height: number,
  share: number,
  scale: number,
  sky: number,
  zoom: number,
): CityWindows => {
  const k = Math.max(0.7, scale) * zoom;
  const cellW = 4 * k;
  const cellH = 5 * k;
  const cols = Math.max(1, Math.floor((width - 1.5) / cellW));
  const rows = Math.max(
    0,
    Math.min(MAX_WINDOW_ROWS, Math.floor((Math.min(height, sky) - 2) / cellH)),
  );
  const offset = (width - cols * cellW) / 2 + (cellW - 2 * k) / 2;
  const from = Math.max(0, height - sky) + 2;
  const cells: CityWindows['cells'] = [];
  for (let col = 0; col < cols; col++) {
    for (let row = 0; row < rows; row++) {
      if (random() >= share) continue;
      const color =
        random() < 0.2
          ? CITY_WINDOW_COLORS.cold
          : random() < 0.5
            ? CITY_WINDOW_COLORS.warm
            : CITY_WINDOW_COLORS.amber;
      cells.push({ x: tenth(offset + col * cellW), y: tenth(from + row * cellH), color });
    }
  }
  return { width: tenth(2 * k), height: tenth(3 * k), cells };
};

/**
 * Las filas de profundidad: de delante atrás, cada una un tramo de tiempo
 * contiguo (lo más reciente delante). Se llenan con años enteros mientras
 * quepan con el paso mínimo legible (`capacity`); un año que no cabe en lo que
 * queda empieza fila nueva, y uno que no cabe ni en una fila entera se parte
 * (lo más nuevo delante). Además, una fila no mezcla barrios (`layerOf`): con
 * pocos juegos salen las tres capas de siempre. La última fila admite todo lo
 * que sobre. Devuelve cada fila en orden cronológico.
 */
const rowsOf = (
  buildings: readonly CityBuilding[],
  capacity: (row: number) => number,
): CityBuilding[][] => {
  // Los años, del más nuevo al más viejo; dentro de cada uno, lo más nuevo primero.
  const years: CityBuilding[][] = [];
  for (let index = buildings.length - 1; index >= 0; index--) {
    const building = buildings[index] as CityBuilding;
    const last = years[years.length - 1];
    if (last && last[0]?.year === building.year) last.push(building);
    else years.push([building]);
  }
  const rows: CityBuilding[][] = [[]];
  let band: CityLayer | null = null;
  for (const year of years) {
    const layer = (year[0] as CityBuilding).layer;
    const open = rows[rows.length - 1] as CityBuilding[];
    if (band !== null && layer !== band && open.length > 0 && rows.length < CITY_MAX_ROWS) {
      rows.push([]);
    }
    band = layer;
    let rest = year;
    while (rest.length > 0) {
      const row = rows.length - 1;
      const current = rows[row] as CityBuilding[];
      if (row === CITY_MAX_ROWS - 1) {
        current.push(...rest);
        break;
      }
      const room = capacity(row) - current.length;
      if (rest.length <= room) {
        current.push(...rest);
        break;
      }
      // Si el año cabe entero en la fila siguiente, empieza allí.
      if (current.length > 0 && rest.length <= capacity(row + 1)) {
        rows.push([]);
        continue;
      }
      const cut = Math.max(0, room);
      current.push(...rest.slice(0, cut));
      rest = rest.slice(cut);
      rows.push([]);
    }
  }
  return rows.filter((row) => row.length > 0).map((row) => row.reverse());
};

export const layoutCity = (
  city: City,
  { width, sky, start, zoom: asked = 1 }: CityLayoutOptions,
): CityLayout => {
  const zoom = Math.min(CITY_MAX_ZOOM, Math.max(1, asked));
  // Los anchos crecen con el zoom, pero no más que la ventana sobre la de
  // referencia: así el solape entre vecinos no pasa del de 1600.
  const girth = Math.max(1, Math.min(zoom, width / CITY_REFERENCE_WIDTH));
  const span = CITY_END - start;
  const spanPx = Math.max(1, span * width);
  const meanWidth = (row: number, thin: number): number => {
    const [min, max] = (CITY_ROWS[row] as CityRowRule).width;
    return ((min + max) / 2) * girth * thin;
  };

  // Las filas con el ancho de siempre; si ni con el tope de filas cabe todo
  // con el paso mínimo, los edificios adelgazan (red de seguridad) hasta un
  // mínimo, y lo que siga sin caber se apiña en la última fila, que es fondo.
  const capacityAt =
    (thin: number) =>
    (row: number): number =>
      Math.max(1, Math.floor(spanPx / (CITY_MIN_PITCH * meanWidth(row, thin))));
  let thin = 1;
  let rows = rowsOf(city.buildings, capacityAt(thin));
  const overflows = (): boolean =>
    rows.length === CITY_MAX_ROWS &&
    (rows[CITY_MAX_ROWS - 1] as CityBuilding[]).length > capacityAt(thin)(CITY_MAX_ROWS - 1);
  while (overflows() && thin > CITY_MIN_GIRTH) {
    thin = Math.max(CITY_MIN_GIRTH, thin * 0.9);
    rows = rowsOf(city.buildings, capacityAt(thin));
  }

  const placed = new Map<CityBuilding, PlacedBuilding>();
  rows.forEach((items, row) => {
    const rule = CITY_ROWS[row] as CityRowRule;
    // Con pocos edificios, la fila ocupa su tramo de siempre; con más, se
    // estira hasta la ciudad entera.
    const share = Math.min(
      1,
      Math.max(rule.minSpan, (items.length * CITY_EASY_PITCH * meanWidth(row, thin)) / spanPx),
    );
    const center = Math.min(1 - share / 2, Math.max(share / 2, rule.center));
    const from = start + span * (center - share / 2);
    const pitch = (share * spanPx) / Math.max(1, items.length);
    // Un desfase por fila, para que las filas no se alineen en columnas.
    const phase = ((row * 0.618) % 1) * 0.7;
    const z = FRONT_Z - ROW_Z_STEP * row;
    const built = items.map((building, index): PlacedBuilding => {
      const random = mulberry32(seedOf(building.key));
      const [min, max] = rule.width;
      const w = tenth(Math.round(min + random() * (max - min)) * girth * thin);
      const h = tenth(
        Math.max(2, Math.round(building.hours * SHELF_PX_PER_HOUR * rule.scale)) * zoom,
      );
      const left = from * width + (index + phase) * pitch + (random() - 0.5) * pitch * 0.6;
      return {
        building,
        left: tenth(left),
        width: w,
        height: h,
        z,
        row,
        veil: rule.veil,
        backdrop: row >= CITY_BACKDROP_ROW,
        windows: windowsOf(random, w, h, Math.min(building.lit, rule.lit), rule.scale, sky, zoom),
      };
    });
    // Los altos detrás, para que de todos se vea al menos el tejado.
    [...built]
      .sort((a, b) => b.height - a.height)
      .forEach((item, rank) => {
        item.z = z + Math.min(rank, ROW_Z_STEP - 1);
      });
    for (const item of built) placed.set(item.building, item);
  });

  const endless = city.endless.map((item, index): PlacedEndless => {
    const plain = Math.round(item.hours * SHELF_PX_PER_HOUR);
    const h = tenth(plain * zoom);
    const w = tenth((h > sky ? ENDLESS_WIDE : ENDLESS_WIDTH) * girth);
    return {
      endless: item,
      left: tenth((start + span * (0.5 + index * 0.05)) * width),
      width: w,
      height: h,
      z: plain > ENDLESS_BEHIND_PX ? FRONT_Z - 1 : 3900 + index,
      mast: h < sky - ENDLESS_MAST_MARGIN,
      windows: windowsOf(mulberry32(seedOf(`endless:${item.id}`)), w, h, LIT_ENDLESS, 1, sky, zoom),
    };
  });

  const step = Math.min(
    SITE_MAX_STEP * girth,
    (SITE_SPREAD * width) / Math.max(1, city.sites.length),
  );
  const sites = city.sites.map((site, index): PlacedSite => {
    const h = tenth(Math.max(2, Math.round(site.hours * SHELF_PX_PER_HOUR)) * zoom);
    const plan =
      site.plan === null ? null : tenth(Math.round(site.plan * SHELF_PX_PER_HOUR) * zoom);
    return {
      site,
      left: tenth(CITY_SITES_FROM * width + index * step),
      width: tenth(SITE_WIDTH * girth),
      height: h,
      planHeight: plan,
      top: Math.max(h, plan ?? 0),
      z: 4000 + index,
    };
  });

  return {
    buildings: city.buildings.map((building) => placed.get(building) as PlacedBuilding),
    rows: rows.length,
    thin,
    sites,
    endless,
  };
};

export {
  moonLitPath,
  moonPhase,
  mulberry32,
  NEW_MOON_EPOCH,
  SYNODIC_DAYS,
  type MoonPhase,
} from './sky';
