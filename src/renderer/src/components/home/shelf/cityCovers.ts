import { resolveImageSrc } from '../../../hooks/useImageSrc';
import {
  cityFrontCoverFits,
  cityFrontCoverSize,
  type CitySize,
} from '../../../../../shared/domain/home/cityModel';
import {
  evictStoredCovers,
  readStoredCovers,
  storeFrontCovers,
  storeThumbs,
  type StoredFront,
} from './cityThumbStore';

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
// falten; las nuevas se guardan al terminar. Con ellas llegan las copias de
// las carátulas de delante (`frontCover`), hechas a partir de la carátula
// entera ya pintada (`rememberFrontCover`).

export const THUMB_W = 32;
export const THUMB_H = 45;
/** Cuántas a la vez: sin saturar el IPC ni el decodificador. */
const PARALLEL = 4;

/** url de la carátula → miniatura (null: no hay o no se pudo). */
const thumbs = new Map<string, ImageBitmap | null>();
const pending = new Set<string>();

export const coverThumb = (url: string | null): ImageBitmap | null =>
  url ? (thumbs.get(url) ?? null) : null;

let restoring: { fronts: Promise<void>; thumbs: Promise<void> } | null = null;
let frontsRestored = false;
let restored = false;

/** Si las copias de delante guardadas ya están (o no había nada que leer). */
export const frontCoversRestored = (): boolean => frontsRestored;
/** Si las miniaturas guardadas ya están (o no había nada que leer). */
export const coverThumbsRestored = (): boolean => restored;

/**
 * Las copias reducidas de las carátulas de delante (url → copia), ya
 * decodificadas: un <img> con su `src` se pinta en el mismo fotograma en que
 * se monta. Se guardan también las imágenes decodificadas, para que el
 * navegador no las suelte.
 */
const fronts = new Map<string, StoredFront>();
const decoded: HTMLImageElement[] = [];

export const frontCover = (url: string | null): string | null =>
  url ? (fronts.get(url)?.src ?? null) : null;

const decodeFront = async (front: StoredFront): Promise<void> => {
  const image = new Image();
  image.decoding = 'async';
  image.src = front.src;
  await image.decode();
  decoded.push(image);
};

/**
 * Trae de una vez todo lo guardado (una sola lectura): las copias de delante,
 * decodificadas, y después las miniaturas de los lienzos. Una vez por sesión;
 * las siguientes llamadas esperan a la misma lectura. Nunca falla.
 */
const restore = (): { fronts: Promise<void>; thumbs: Promise<void> } => {
  if (restoring) return restoring;
  const stored = readStoredCovers(THUMB_W, THUMB_H);
  const frontsDone = stored.fronts
    .then(async (found) => {
      const ready = await Promise.allSettled(
        [...found].map(([url, front]) => decodeFront(front).then(() => url)),
      );
      for (const result of ready) {
        if (result.status !== 'fulfilled') continue;
        const front = found.get(result.value);
        if (front && !fronts.has(result.value)) fronts.set(result.value, front);
      }
    })
    .catch(() => {})
    .finally(() => {
      frontsRestored = true;
    });
  const thumbsDone = stored.thumbs
    .then((found) => {
      for (const [url, thumb] of found) if (!thumbs.has(url)) thumbs.set(url, thumb);
    })
    .catch(() => {})
    .finally(() => {
      restored = true;
    });
  restoring = { fronts: frontsDone, thumbs: thumbsDone };
  return restoring;
};

/** Las copias de delante guardadas, listas (ver `restore`). */
export const restoreFrontCovers = (): Promise<void> => restore().fronts;
/** Las miniaturas guardadas, listas (ver `restore`). */
export const restoreCoverThumbs = (): Promise<void> => restore().thumbs;
/** Borra lo guardado de carátulas que ya no están en la ciudad (o ya no delante). */
export const evictCoverThumbs = (
  urls: readonly string[],
  frontUrls: readonly string[],
): Promise<void> =>
  restoreCoverThumbs().then(() => evictStoredCovers(urls, frontUrls, THUMB_W, THUMB_H));

// ── Hacer las copias de delante ─────────────────────────────────────────────

/** El tamaño de cada copia guardada (o pedida en esta sesión), para no repetirla. */
const frontSizes = new Map<string, CitySize>();
const frontQueue = new Map<string, { image: HTMLImageElement; size: CitySize }>();
let frontTimer = 0;

const blobOf = async (image: HTMLImageElement, size: CitySize): Promise<Blob | null> => {
  try {
    const canvas = new OffscreenCanvas(size.width, size.height);
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, size.width, size.height);
    return await canvas.convertToBlob({ type: 'image/webp', quality: 0.86 });
  } catch {
    return null;
  }
};

const flushFronts = async (): Promise<void> => {
  frontTimer = 0;
  const batch = [...frontQueue];
  frontQueue.clear();
  const rows: { url: string; width: number; height: number; blob: Blob }[] = [];
  for (const [url, { image, size }] of batch) {
    const blob = await blobOf(image, size);
    if (blob) rows.push({ url, ...size, blob });
  }
  await storeFrontCovers(rows);
};

/**
 * La carátula entera de una pieza de delante ya se ha pintado: si la copia
 * guardada no basta para estas piezas (o no hay), se hace otra, a ratos
 * ociosos y en una sola escritura. La imagen tiene que venir limpia
 * (`crossOrigin`).
 */
export const rememberFrontCover = (
  url: string,
  image: HTMLImageElement,
  pieces: readonly CitySize[],
): void => {
  const needed = cityFrontCoverSize(
    { width: image.naturalWidth, height: image.naturalHeight },
    pieces,
    Math.min(2, window.devicePixelRatio || 1),
  );
  if (!needed) return;
  const known = frontSizes.get(url) ?? fronts.get(url);
  if (cityFrontCoverFits(known, needed)) return;
  frontSizes.set(url, needed);
  frontQueue.set(url, { image, size: needed });
  if (!frontTimer) {
    frontTimer = requestIdleCallback(() => void flushFronts(), { timeout: 3_000 });
  }
};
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
