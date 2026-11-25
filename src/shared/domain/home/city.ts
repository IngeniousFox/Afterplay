// HOME 2.0: LA CIUDAD AL OTRO LADO DEL AGUA.
//
// El fondo de Home es una ventana, y al otro lado hay una ciudad hecha con lo
// que has jugado: un edificio por partida terminada, tan alto como sus horas
// (la misma escala que la balda, `SHELF_PX_PER_HOUR`). Los años viejos quedan
// lejos, a la izquierda y más pequeños; los tres últimos son el barrio de
// delante. Lo que tienes en las manos sigue en obras al final, con el plano
// (la duración habitual a tu ritmo) como contorno; lo infinito nunca tiene
// tejado.
//
// `buildCity` decide qué hay; `layoutCity` dónde, en píxeles, con un azar de
// semilla estable (sale de la clave de cada partida, no de su posición, para
// que la ciudad no se mueva al añadir un edificio); `moonPhase` dice qué luna
// hay esta noche. Puro: sin React, sin DOM, con `now` inyectado.

import type { BookcaseBook } from './bookcase';
import type { Ms } from './homeCommon';
import {
  SHELF_PX_PER_HOUR,
  type ShelfCartridge,
  type ShelfHand,
  type ShelfPrecision,
} from './shelf';

// ── Las reglas, con sus números ─────────────────────────────────────────────

/** Las tres capas de la ciudad, de la más cercana a la más lejana. */
export type CityLayer = 'near' | 'mid' | 'far';

type LayerRule = {
  /** Escala de alto frente a la balda. */
  scale: number;
  /** Ancho del edificio, de-a (px). */
  width: readonly [number, number];
  /** Cuánto se eleva la base sobre el horizonte (px). */
  base: number;
  /** Primer `z` de la capa: dentro, el más bajo delante. */
  z: number;
  /** Tramo de la ciudad que ocupa, como fracción del tramo total. */
  from: number;
  to: number;
};

export const CITY_LAYERS: Readonly<Record<CityLayer, LayerRule>> = {
  far: { scale: 0.58, width: [7, 11], base: 26, z: 1000, from: 0, to: 0.44 },
  mid: { scale: 0.78, width: [10, 15], base: 12, z: 2000, from: 0.31, to: 0.67 },
  near: { scale: 1, width: [13, 19], base: 0, z: 3000, from: 0.52, to: 1 },
};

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

/** Un generador pequeño y determinista (mulberry32): de 0 a 1, sin el 1. */
export const mulberry32 = (seed: number): (() => number) => {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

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
  /** Cuánto se eleva sobre el horizonte (px). */
  base: number;
  z: number;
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

export type CityLayout = {
  /** En el mismo orden que `city.buildings` (cronológico). */
  buildings: PlacedBuilding[];
  sites: PlacedSite[];
  endless: PlacedEndless[];
};

const tenth = (value: number): number => Math.round(value * 10) / 10;

/**
 * Las ventanas encendidas de un edificio: una rejilla de 4×5 px (por la escala,
 * nunca por debajo de 0,7) con ventanas de 2×3 centradas, y solo en los pisos
 * que se ven: uno más alto que el cielo empieza a contar desde lo visible.
 */
const windowsOf = (
  random: () => number,
  width: number,
  height: number,
  share: number,
  scale: number,
  sky: number,
): CityWindows => {
  const k = Math.max(0.7, scale);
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

const LAYER_ORDER: readonly CityLayer[] = ['far', 'mid', 'near'];

export const layoutCity = (city: City, { width, sky, start }: CityLayoutOptions): CityLayout => {
  const span = CITY_END - start;
  const placed = new Map<CityBuilding, PlacedBuilding>();

  for (const layer of LAYER_ORDER) {
    const rule = CITY_LAYERS[layer];
    const from = start + span * rule.from;
    const to = start + span * rule.to;
    const items = city.buildings.filter((building) => building.layer === layer);
    const pitch = ((to - from) * width) / Math.max(1, items.length);
    const built = items.map((building, index): PlacedBuilding => {
      const random = mulberry32(seedOf(building.key));
      const [min, max] = rule.width;
      const w = Math.round(min + random() * (max - min));
      const h = Math.max(2, Math.round(building.hours * SHELF_PX_PER_HOUR * rule.scale));
      const left = from * width + index * pitch + (random() - 0.5) * pitch * 0.6;
      return {
        building,
        left: tenth(left),
        width: w,
        height: h,
        base: rule.base,
        z: rule.z,
        windows: windowsOf(random, w, h, building.lit, rule.scale, sky),
      };
    });
    // Los altos detrás, para que de todos se vea al menos el tejado.
    [...built]
      .sort((a, b) => b.height - a.height)
      .forEach((item, rank) => {
        item.z = rule.z + rank;
      });
    for (const item of built) placed.set(item.building, item);
  }

  const endless = city.endless.map((item, index): PlacedEndless => {
    const h = Math.round(item.hours * SHELF_PX_PER_HOUR);
    const w = h > sky ? ENDLESS_WIDE : ENDLESS_WIDTH;
    return {
      endless: item,
      left: tenth((start + span * (0.5 + index * 0.05)) * width),
      width: w,
      height: h,
      z: h > ENDLESS_BEHIND_PX ? CITY_LAYERS.near.z - 1 : 3900 + index,
      mast: h < sky - ENDLESS_MAST_MARGIN,
      windows: windowsOf(mulberry32(seedOf(`endless:${item.id}`)), w, h, LIT_ENDLESS, 1, sky),
    };
  });

  const step = Math.min(SITE_MAX_STEP, (SITE_SPREAD * width) / Math.max(1, city.sites.length));
  const sites = city.sites.map((site, index): PlacedSite => {
    const h = Math.max(2, Math.round(site.hours * SHELF_PX_PER_HOUR));
    const plan = site.plan === null ? null : Math.round(site.plan * SHELF_PX_PER_HOUR);
    return {
      site,
      left: tenth(CITY_SITES_FROM * width + index * step),
      width: SITE_WIDTH,
      height: h,
      planHeight: plan,
      top: Math.max(h, plan ?? 0),
      z: 4000 + index,
    };
  });

  return {
    buildings: city.buildings.map((building) => placed.get(building) as PlacedBuilding),
    sites,
    endless,
  };
};

// ── La luna de esta noche ───────────────────────────────────────────────────

/** El mes sinódico medio, en días. */
export const SYNODIC_DAYS = 29.530588853;
/** Una luna nueva de referencia: 6 de enero de 2000, 18:14 UTC. */
export const NEW_MOON_EPOCH = Date.UTC(2000, 0, 6, 18, 14);

export type MoonPhase = {
  /** De 0 a 1: 0 nueva, 0,5 llena. */
  phase: number;
  /** Creciente (de nueva a llena). */
  waxing: boolean;
  /** Fracción iluminada del disco, de 0 a 1. */
  lit: number;
};

export const moonPhase = (now: Ms): MoonPhase => {
  const days = (now - NEW_MOON_EPOCH) / 86_400_000;
  const phase = (((days % SYNODIC_DAYS) + SYNODIC_DAYS) % SYNODIC_DAYS) / SYNODIC_DAYS;
  const turn = phase * 2 * Math.PI;
  return { phase, waxing: phase < 0.5, lit: (1 - Math.cos(turn)) / 2 };
};

/**
 * La parte iluminada de la luna como trazado SVG, en una caja de 34×34 con el
 * disco de radio 14 centrado (el de la maqueta): media circunferencia del lado
 * que da al sol y la elipse del terminador.
 */
export const moonLitPath = ({ phase, waxing, lit }: MoonPhase): string => {
  const rx = (Math.abs(Math.cos(phase * 2 * Math.PI)) * 14).toFixed(2);
  return `M17 3A14 14 0 0 ${waxing ? 1 : 0} 17 31A${rx} 14 0 0 ${lit > 0.5 === waxing ? 1 : 0} 17 3Z`;
};
