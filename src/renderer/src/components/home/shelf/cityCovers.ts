import { resolveImageSrc } from '../../../hooks/useImageSrc';

// LAS CARÁTULAS PEQUEÑAS DE LA CIUDAD (City.tsx, cityCanvas.ts): los lienzos
// del reflejo y de las filas de fondo pintan cada edificio con su carátula,
// pero allí un edificio mide 5-20 px de ancho: basta una miniatura. Se
// resuelven por la misma vía que las <img> (`resolveImageSrc`, la caché de
// imágenes del main), se decodifican fuera del hilo (`img.decode`) y se
// reducen a un ImageBitmap de 32×45. Se cargan pocas a la vez, en el orden
// pedido (de delante atrás), y se guardan para toda la sesión: al volver a
// Home, la ciudad las tiene ya.

const THUMB_W = 32;
const THUMB_H = 45;
/** Cuántas a la vez: sin saturar el IPC ni el decodificador. */
const PARALLEL = 4;

/** url de la carátula → miniatura (null: no hay o no se pudo). */
const thumbs = new Map<string, ImageBitmap | null>();
const pending = new Set<string>();

export const coverThumb = (url: string | null): ImageBitmap | null =>
  url ? (thumbs.get(url) ?? null) : null;

const loadThumb = async (url: string): Promise<void> => {
  try {
    const src = await resolveImageSrc(url, 'covers');
    if (!src) {
      thumbs.set(url, null);
      return;
    }
    const image = new Image();
    image.decoding = 'async';
    image.src = src;
    await image.decode();
    thumbs.set(
      url,
      await createImageBitmap(image, {
        resizeWidth: THUMB_W,
        resizeHeight: THUMB_H,
        resizeQuality: 'medium',
      }),
    );
  } catch {
    thumbs.set(url, null);
  }
};

/**
 * Carga las miniaturas que falten, en este orden, y avisa (como mucho una vez
 * cada `every` ms) para que los lienzos se repinten. Devuelve con qué parar.
 */
export const loadCoverThumbs = (
  urls: readonly (string | null)[],
  onReady: () => void,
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
      await loadThumb(url);
      pending.delete(url);
      notify();
    }
  };
  for (let index = 0; index < PARALLEL; index++) void worker();
  return () => {
    stopped = true;
    if (timer !== null) clearTimeout(timer);
  };
};
