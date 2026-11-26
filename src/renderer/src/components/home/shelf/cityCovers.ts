import { resolveImageSrc } from '../../../hooks/useImageSrc';

// LAS CARÁTULAS PEQUEÑAS DE LA CIUDAD (City.tsx, cityCanvas.ts): los lienzos
// del reflejo y de las filas de fondo pintan cada edificio con su carátula,
// pero allí un edificio mide 5-20 px de ancho: basta una miniatura. Se
// resuelven por la misma vía que las <img> (`resolveImageSrc`, la caché de
// imágenes del main), se decodifican fuera del hilo (`img.decode`) y se
// reducen a un ImageBitmap de 32×45. Se cargan pocas a la vez, en el orden
// pedido (de delante atrás), y se guardan para toda la sesión: al volver a
// Home, la ciudad las tiene ya.
//
// Se piden con `crossOrigin` (el esquema afterplay-image: admite CORS): así
// los lienzos no quedan «manchados» y la instantánea de la ciudad
// (citySnapshot.ts) se puede guardar como imagen.

const THUMB_W = 32;
const THUMB_H = 45;
/**
 * Las de lo que va delante (las filas del DOM, las obras y las torres), más
 * grandes: con ellas se pinta también la instantánea, sin volver a pedir nada.
 */
const LARGE_W = 80;
const LARGE_H = 113;
/** Cuántas a la vez: sin saturar el IPC ni el decodificador. */
const PARALLEL = 4;

/** url de la carátula → miniatura (null: no hay o no se pudo). */
const thumbs = new Map<string, ImageBitmap | null>();
const pending = new Set<string>();

export const coverThumb = (url: string | null): ImageBitmap | null =>
  url ? (thumbs.get(url) ?? null) : null;

/** Lo que se espera antes del segundo y último intento (ms). */
const RETRY_MS = 1_500;

/** La carátula entera, decodificada y limpia para un lienzo; o null. */
const coverImage = async (url: string): Promise<HTMLImageElement | null> => {
  try {
    const src = await resolveImageSrc(url, 'covers');
    if (!src) return null;
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    image.src = src;
    await image.decode();
    return image;
  } catch {
    return null;
  }
};

/**
 * Una miniatura, o null si no se puede: sin fichero local (la caché del main
 * no la tiene y devuelve la URL remota, que no se puede pintar), una imagen
 * que no decodifica o un formato que `createImageBitmap` no reduce.
 */
const tryThumb = async (url: string, large: boolean): Promise<ImageBitmap | null> => {
  try {
    const image = await coverImage(url);
    if (!image) return null;
    return await createImageBitmap(image, {
      resizeWidth: large ? LARGE_W : THUMB_W,
      resizeHeight: large ? LARGE_H : THUMB_H,
      resizeQuality: 'medium',
    });
  } catch {
    return null;
  }
};

/** Dos intentos; si los dos fallan, la pieza se queda en color plano toda la sesión. */
const loadThumb = async (url: string, large: boolean): Promise<void> => {
  let thumb = await tryThumb(url, large);
  if (!thumb) {
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    thumb = await tryThumb(url, large);
  }
  thumbs.set(url, thumb);
};

/**
 * Carga las miniaturas que falten, en este orden, y avisa (como mucho una vez
 * cada `every` ms) para que los lienzos se repinten; `onDone`, cuando ya no
 * queda ninguna por llegar. Devuelve con qué parar.
 */
export const loadCoverThumbs = (
  urls: readonly (string | null)[],
  /** Las que se quieren grandes (ver LARGE_W). */
  large: ReadonlySet<string>,
  onReady: () => void,
  onDone: () => void = () => {},
  every = 160,
): (() => void) => {
  const queue = [
    ...new Set(urls.filter((url): url is string => !!url && !thumbs.has(url) && !pending.has(url))),
  ];
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const notify = (): void => {
    if (timer !== null || stopped) return;
    timer = setTimeout(() => {
      timer = null;
      if (!stopped) onReady();
    }, every);
  };
  const worker = async (): Promise<void> => {
    while (!stopped) {
      const url = queue.shift();
      if (!url) return;
      pending.add(url);
      await loadThumb(url, large.has(url));
      pending.delete(url);
      notify();
    }
  };
  void Promise.all(Array.from({ length: PARALLEL }, worker)).then(() => {
    if (!stopped) onDone();
  });
  return () => {
    stopped = true;
    if (timer !== null) clearTimeout(timer);
  };
};
