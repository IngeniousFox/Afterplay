import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { resolveImageSrc } from '../../../hooks/useImageSrc';
import { fallbackLight, lightFromPixels } from './gameLight';

// LAS LUCES DE LOS JUEGOS, CARGADAS (A3): la regla pura está en gameLight.ts;
// aquí se leen los píxeles de cada carátula por la misma vía que las <img>
// (`resolveImageSrc`, la caché de imágenes del main, pedida con CORS como hace
// la ciudad de Home en cityCovers.ts) reducida a una miniatura de 24×32, y se
// guarda el resultado por URL de carátula: en memoria para la sesión y en
// localStorage para la siguiente, así un juego tiene la misma luz cada vez y
// en cada pantalla. Mientras llega (o si no hay carátula), la luz del id.

const STORAGE_KEY = 'afterplay:game-lights:v1';
const THUMB_W = 24;
const THUMB_H = 32;
const PARALLEL = 3;

/** url de la carátula → luz ('' = la carátula no da color: manda el id). */
const known = new Map<string, string>();
const queued = new Set<string>();
const queue: string[] = [];
let running = 0;
let version = 0;
const listeners = new Set<() => void>();

const readStored = (): void => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, string>;
    for (const [url, value] of Object.entries(parsed)) {
      if (typeof value === 'string' && (value === '' || /^#[0-9a-f]{6}$/.test(value))) {
        known.set(url, value);
      }
    }
  } catch {
    // Es una caché: sin ella, se vuelven a leer las carátulas.
  }
};
readStored();

let saveTimer: ReturnType<typeof setTimeout> | null = null;
const saveSoon = (): void => {
  if (saveTimer !== null) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(known)));
    } catch {
      // Sin sitio: la próxima vez se vuelven a leer.
    }
  }, 1500);
};

const notify = (): void => {
  version += 1;
  for (const listener of listeners) listener();
};

const readCover = async (url: string): Promise<string> => {
  try {
    const src = await resolveImageSrc(url, 'covers');
    if (!src) return '';
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    image.src = src;
    await image.decode();
    const canvas = new OffscreenCanvas(THUMB_W, THUMB_H);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return '';
    context.drawImage(image, 0, 0, THUMB_W, THUMB_H);
    return lightFromPixels(context.getImageData(0, 0, THUMB_W, THUMB_H).data) ?? '';
  } catch {
    return '';
  }
};

const pump = (): void => {
  while (running < PARALLEL && queue.length > 0) {
    const url = queue.shift() as string;
    running += 1;
    void readCover(url).then((light) => {
      running -= 1;
      known.set(url, light);
      queued.delete(url);
      saveSoon();
      notify();
      pump();
    });
  }
};

const request = (url: string): void => {
  if (known.has(url) || queued.has(url)) return;
  queued.add(url);
  queue.push(url);
  pump();
};

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** La luz de un juego con lo que ya se sabe (sin pedir nada). */
export const lightOf = (gameId: string, coverUrl: string | null): string => {
  const fromCover = coverUrl ? known.get(coverUrl) : undefined;
  return fromCover || fallbackLight(gameId);
};

export type GameLightSource = { id: string; coverUrl: string | null };

/**
 * Las luces de estos juegos: pide las carátulas que falten y devuelve con qué
 * preguntar la de cada uno (la del id mientras no llega la de la carátula).
 */
export const useGameLights = (games: readonly GameLightSource[]): ((gameId: string) => string) => {
  const tick = useSyncExternalStore(subscribe, () => version);
  useEffect(() => {
    for (const game of games) if (game.coverUrl) request(game.coverUrl);
  }, [games]);
  return useMemo(() => {
    const covers = new Map(games.map((game) => [game.id, game.coverUrl]));
    // `tick` está en las dependencias para que la función cambie al llegar luces.
    void tick;
    return (gameId: string) => lightOf(gameId, covers.get(gameId) ?? null);
  }, [games, tick]);
};

/**
 * La luz de un juego solo cuando ya es la definitiva: null mientras su carátula
 * se está leyendo, para que quien la usa de tinte (el edificio de la ficha) se
 * quede en su color por defecto y no pase por la luz provisional del id.
 */
export const useSettledGameLight = (gameId: string, coverUrl: string | null): string | null => {
  const tick = useSyncExternalStore(subscribe, () => version);
  useEffect(() => {
    if (coverUrl) request(coverUrl);
  }, [coverUrl]);
  void tick;
  if (coverUrl && !known.has(coverUrl)) return null;
  return lightOf(gameId, coverUrl);
};

/** La luz de un solo juego (su ficha). */
export const useGameLight = (gameId: string, coverUrl: string | null): string => {
  const games = useMemo(() => [{ id: gameId, coverUrl }], [gameId, coverUrl]);
  return useGameLights(games)(gameId);
};
