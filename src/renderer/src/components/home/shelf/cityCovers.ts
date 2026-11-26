import { resolveImageSrc } from '../../../hooks/useImageSrc';
import { evictStoredThumbs, readStoredThumbs, storeThumbs } from './cityThumbStore';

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
// la miniatura no queda «manchada» y se puede leer para guardarla.
//
// Las ya reducidas se guardan (cityThumbStore.ts): al arrancar llegan todas
// de una vez (`restoreCoverThumbs`), y la carga de siempre solo pide las que
// falten; las nuevas se guardan al terminar.

export const THUMB_W = 32;
export const THUMB_H = 45;
/** Cuántas a la vez: sin saturar el IPC ni el decodificador. */
const PARALLEL = 4;

/** url de la carátula → miniatura (null: no hay o no se pudo). */
const thumbs = new Map<string, ImageBitmap | null>();
const pending = new Set<string>();

export const coverThumb = (url: string | null): ImageBitmap | null =>
  url ? (thumbs.get(url) ?? null) : null;

let restoring: Promise<void> | null = null;
let restored = false;

/** Si las miniaturas guardadas ya están (o no había ninguna que leer). */
export const coverThumbsRestored = (): boolean => restored;

/**
 * Trae de una vez todas las miniaturas guardadas. Una vez por sesión; las
 * siguientes llamadas esperan a la misma lectura. Nunca falla.
 */
export const restoreCoverThumbs = (): Promise<void> =>
  (restoring ??= readStoredThumbs(THUMB_W, THUMB_H)
    .then((stored) => {
      for (const [url, thumb] of stored) if (!thumbs.has(url)) thumbs.set(url, thumb);
    })
    .catch(() => {})
    .finally(() => {
      restored = true;
    }));

/** Borra lo guardado de carátulas que ya no están en la ciudad. */
export const evictCoverThumbs = (urls: readonly string[]): Promise<void> =>
  restoreCoverThumbs().then(() => evictStoredThumbs(urls, THUMB_W, THUMB_H));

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
const tryThumb = async (url: string): Promise<ImageBitmap | null> => {
  try {
    const image = await coverImage(url);
    if (!image) return null;
    return await createImageBitmap(image, {
      resizeWidth: THUMB_W,
      resizeHeight: THUMB_H,
      resizeQuality: 'medium',
    });
  } catch {
    return null;
  }
};

/** Dos intentos; si los dos fallan, la pieza se queda en color plano toda la sesión. */
const loadThumb = async (url: string): Promise<ImageBitmap | null> => {
  let thumb = await tryThumb(url);
  if (!thumb) {
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    thumb = await tryThumb(url);
  }
  thumbs.set(url, thumb);
  return thumb;
};

/**
 * Carga las miniaturas que falten (después de las guardadas), en este orden,
 * y avisa (como mucho una vez cada `every` ms) para que los lienzos se
 * repinten; `onDone`, cuando ya no queda ninguna por llegar. Las nuevas se
 * guardan al final, aunque se pare a medias. Devuelve con qué parar.
 */
export const loadCoverThumbs = (
  urls: readonly (string | null)[],
  onReady: () => void,
  onDone: () => void = () => {},
  every = 160,
): (() => void) => {
  const queue: string[] = [];
  const fresh: [string, ImageBitmap][] = [];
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
      const thumb = await loadThumb(url);
      pending.delete(url);
      if (thumb) fresh.push([url, thumb]);
      notify();
    }
  };
  void restoreCoverThumbs()
    .then(() => {
      queue.push(
        ...new Set(
          urls.filter((url): url is string => !!url && !thumbs.has(url) && !pending.has(url)),
        ),
      );
      return Promise.all(Array.from({ length: PARALLEL }, worker));
    })
    .then(() => {
      if (!stopped) onDone();
    })
    .finally(() => void storeThumbs(fresh.splice(0)));
  return () => {
    stopped = true;
    if (timer !== null) clearTimeout(timer);
  };
};
