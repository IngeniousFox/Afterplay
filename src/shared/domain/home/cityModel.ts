// LA CIUDAD GUARDADA: el modelo de la ciudad de la ventana (lo que sale de
// `buildCity`), guardado en el renderer para que al abrir la app la ciudad de
// verdad esté en el primer fotograma de Home, sin esperar a la consulta. No es
// una foto: se guarda QUÉ hay (partidas, horas, fechas, carátulas, títulos
// para la ficha, obras y torres), nunca DÓNDE; `layoutCity` lo coloca otra vez
// para el ancho de ventana que haya.
//
// Aquí, lo puro: pasarlo a texto y leerlo validando cada campo (una entrada
// rota o de otra versión no existe), compararlo con el que llega de verdad,
// qué piezas son nuevas desde el guardado (las únicas que suben) y qué
// miniaturas de carátula guardadas ya no hacen falta. El almacenamiento
// (localStorage para el modelo, IndexedDB para las miniaturas) vive en el
// renderer (components/home/shelf).

import type { City, CityBuilding, CityEndless, CityLayer, CityLayout, CitySite } from './city';
import type { ShelfPrecision } from './shelf';

/** Sube si cambia la forma de `City`: lo guardado con otra versión se ignora. */
export const CITY_MODEL_VERSION = 1;

export type CityModel = {
  version: number;
  /**
   * Dónde empezó la ciudad la última vez (px desde el borde izquierdo de la
   * ventana, a la derecha de la caja de delante), o null si no había caja.
   * Solo sirve mientras se pinta lo guardado: luego manda lo medido.
   */
  startPx: number | null;
  city: City;
};

export const serializeCityModel = (city: City, startPx: number | null): string =>
  JSON.stringify({ version: CITY_MODEL_VERSION, startPx, city } satisfies CityModel);

// ── Validar lo leído ────────────────────────────────────────────────────────

type Shape = Record<string, unknown>;

const isObject = (value: unknown): value is Shape =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const isText = (value: unknown): value is string => typeof value === 'string';
const isCover = (value: unknown): value is string | null => value === null || isText(value);

const LAYERS: readonly CityLayer[] = ['near', 'mid', 'far'];
const PRECISIONS: readonly ShelfPrecision[] = ['datetime', 'day', 'month', 'year', 'unknown'];

const isBuilding = (value: unknown): value is CityBuilding =>
  isObject(value) &&
  isText(value.key) &&
  isText(value.gameId) &&
  isText(value.title) &&
  isCover(value.coverUrl) &&
  isNumber(value.hours) &&
  isNumber(value.day) &&
  PRECISIONS.includes(value.precision as ShelfPrecision) &&
  isNumber(value.year) &&
  typeof value.emulated === 'boolean' &&
  typeof value.gold === 'boolean' &&
  LAYERS.includes(value.layer as CityLayer) &&
  isNumber(value.lit);

const isSite = (value: unknown): value is CitySite =>
  isObject(value) &&
  isText(value.id) &&
  isText(value.title) &&
  isCover(value.coverUrl) &&
  isNumber(value.hours) &&
  (value.plan === null || isNumber(value.plan)) &&
  typeof value.lead === 'boolean' &&
  typeof value.live === 'boolean';

const isEndless = (value: unknown): value is CityEndless =>
  isObject(value) &&
  isText(value.id) &&
  isText(value.title) &&
  isCover(value.coverUrl) &&
  isNumber(value.hours);

const listOf = <T>(value: unknown, check: (item: unknown) => item is T): T[] | null =>
  Array.isArray(value) && value.every(check) ? value : null;

/**
 * El modelo guardado, o null si no hay, no se puede leer, es de otra versión o
 * le falta o le sobra forma a cualquier pieza. Nunca lanza.
 */
export const parseCityModel = (text: string | null | undefined): CityModel | null => {
  if (!text) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(raw) || raw.version !== CITY_MODEL_VERSION) return null;
  if (!(raw.startPx === null || (isNumber(raw.startPx) && raw.startPx >= 0))) return null;
  const city = raw.city;
  if (!isObject(city) || !isNumber(city.year)) return null;
  const buildings = listOf(city.buildings, isBuilding);
  const sites = listOf(city.sites, isSite);
  const endless = listOf(city.endless, isEndless);
  if (!buildings || !sites || !endless) return null;
  return {
    version: CITY_MODEL_VERSION,
    startPx: raw.startPx,
    city: { year: city.year, buildings, sites, endless },
  };
};

// ── Comparar con lo que llega ───────────────────────────────────────────────

/** La firma de una ciudad: dos ciudades con la misma son la misma ciudad. */
export const citySignature = (city: City): string =>
  JSON.stringify([
    city.year,
    city.buildings.map((item) => [
      item.key,
      item.gameId,
      item.title,
      item.coverUrl,
      item.hours,
      item.day,
      item.precision,
      item.year,
      item.emulated,
      item.gold,
      item.layer,
      item.lit,
    ]),
    city.sites.map((item) => [
      item.id,
      item.title,
      item.coverUrl,
      item.hours,
      item.plan,
      item.lead,
      item.live,
    ]),
    city.endless.map((item) => [item.id, item.title, item.coverUrl, item.hours]),
  ]);

export const sameCity = (a: City, b: City): boolean =>
  a === b || citySignature(a) === citySignature(b);

/** La clave de cada pieza, como la usa la ciudad para montar y animar. */
export const cityPieceKey = {
  building: (item: CityBuilding): string => item.key,
  site: (item: CitySite): string => `site:${item.id}`,
  endless: (item: CityEndless): string => `endless:${item.id}`,
} as const;

/**
 * Las piezas de `next` que no estaban en lo guardado: las únicas que suben al
 * llegar la ciudad de verdad. Sin nada guardado, null (sube todo, como siempre).
 */
export const freshCityPieces = (saved: City | null, next: City): Set<string> | null => {
  if (!saved) return null;
  const before = new Set([
    ...saved.buildings.map(cityPieceKey.building),
    ...saved.sites.map(cityPieceKey.site),
    ...saved.endless.map(cityPieceKey.endless),
  ]);
  return new Set(
    [
      ...next.buildings.map(cityPieceKey.building),
      ...next.sites.map(cityPieceKey.site),
      ...next.endless.map(cityPieceKey.endless),
    ].filter((key) => !before.has(key)),
  );
};

// ── Las miniaturas guardadas ────────────────────────────────────────────────

/** Las carátulas de una ciudad, sin repetir ni vacías. */
export const cityCoverUrls = (city: City): string[] => [
  ...new Set(
    [
      ...city.sites.map((item) => item.coverUrl),
      ...city.endless.map((item) => item.coverUrl),
      ...city.buildings.map((item) => item.coverUrl),
    ].filter((url): url is string => !!url),
  ),
];

/**
 * La clave de una miniatura guardada: su tamaño y su URL. Una carátula
 * cambiada es otra URL y una miniatura de otro tamaño, otra clave: lo viejo
 * nunca se confunde con lo nuevo, solo sobra.
 */
export const cityThumbKey = (url: string, width: number, height: number): string =>
  `${width}x${height}|${url}`;

// ── Las carátulas de delante ────────────────────────────────────────────────
//
// Lo que va en el DOM (las filas de delante, las obras y las torres) se pinta
// con la carátula entera, que tarda en llegar (pedir su dirección al main,
// leerla y decodificarla). Para que salga con su edificio, se guarda una copia
// reducida de cada una al tamaño más grande al que se pinta, y la entera la
// releva después sin que se note.

/** Un tamaño en píxeles. */
export type CitySize = { width: number; height: number };

/** La clave de la copia reducida de una carátula de delante. */
export const cityFrontKey = (url: string): string => `front|${url}`;

/** Las carátulas que van en el DOM, con el tamaño (px de CSS) de cada pieza que las lleva. */
export const cityFrontPieces = (layout: CityLayout): Map<string, CitySize[]> => {
  const pieces = new Map<string, CitySize[]>();
  const add = (url: string | null, width: number, height: number): void => {
    if (!url) return;
    const list = pieces.get(url) ?? [];
    list.push({ width, height });
    pieces.set(url, list);
  };
  for (const item of layout.buildings) {
    if (!item.backdrop) add(item.building.coverUrl, item.width, item.height);
  }
  for (const item of layout.sites) add(item.site.coverUrl, item.width, item.height);
  for (const item of layout.endless) add(item.endless.coverUrl, item.width, item.height);
  return pieces;
};

/**
 * El tamaño de copia que basta para pintar una carátula de este tamaño
 * natural en estas piezas, recortada como `object-cover`, a esta densidad de
 * pantalla: nunca más grande que la original. null sin piezas o sin imagen.
 */
export const cityFrontCoverSize = (
  natural: CitySize,
  pieces: readonly CitySize[],
  ratio: number,
): CitySize | null => {
  if (pieces.length === 0 || natural.width <= 0 || natural.height <= 0) return null;
  const scale = Math.min(
    1,
    Math.max(
      ...pieces.map((piece) =>
        Math.max((piece.width * ratio) / natural.width, (piece.height * ratio) / natural.height),
      ),
    ),
  );
  return {
    width: Math.max(1, Math.ceil(natural.width * scale)),
    height: Math.max(1, Math.ceil(natural.height * scale)),
  };
};

/** Margen: una copia algo más pequeña de lo justo aún no se nota. */
const FRONT_SLACK = 0.9;

/** Si la copia guardada basta para lo que se pinta ahora (si no, se rehace). */
export const cityFrontCoverFits = (stored: CitySize | undefined, needed: CitySize): boolean =>
  !!stored &&
  stored.width >= needed.width * FRONT_SLACK &&
  stored.height >= needed.height * FRONT_SLACK;

/**
 * Qué guardado sobra: las miniaturas de carátulas que ya no están en la
 * ciudad (o de otro tamaño) y las copias de delante de carátulas que ya no
 * van delante.
 */
export const staleCityCovers = (
  stored: Iterable<string>,
  thumbUrls: Iterable<string>,
  frontUrls: Iterable<string>,
  width: number,
  height: number,
): string[] => {
  const wanted = new Set([
    ...[...thumbUrls].map((url) => cityThumbKey(url, width, height)),
    ...[...frontUrls].map(cityFrontKey),
  ]);
  return [...stored].filter((key) => !wanted.has(key));
};
