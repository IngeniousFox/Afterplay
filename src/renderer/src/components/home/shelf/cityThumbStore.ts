import {
  cityFrontKey,
  cityThumbKey,
  staleCityCovers,
} from '../../../../../shared/domain/home/cityModel';

// DÓNDE SE GUARDAN LAS MINIATURAS DE LA CIUDAD (cityCovers.ts): en IndexedDB
// del renderer, ya reducidas (los píxeles RGBA de 32×45), con clave por
// tamaño y URL de la carátula (`cityThumbKey`): una carátula cambiada es otra
// clave. Al arrancar se leen todas de una vez (una sola lectura) y se vuelven
// ImageBitmap juntas; las que faltan se cargan como siempre y se guardan
// después, en una sola escritura. Lo que ya no está en la ciudad se borra.
//
// En la misma tabla, y en la misma lectura, van las copias reducidas de las
// carátulas de delante (las del DOM), comprimidas (WebP), con clave
// `cityFrontKey`: salen como `data:` (el CSP no deja pintar `blob:`), ya
// decodificadas, para que cada edificio salga con su carátula puesta.
//
// La base es la que usaba la instantánea de la ciudad (ya retirada): al
// abrirla en su versión 2 se borra aquella tabla con lo que quedara dentro,
// una vez y sin avisar. Todo es caché desechable: si algo falla, la ciudad
// carga sus carátulas como antes.

const DB_NAME = 'afterplay-city';
const DB_VERSION = 2;
const STORE = 'thumbs';
/** La tabla de la instantánea retirada. */
const OLD_STORE = 'snapshots';

type Row = { key: string; url: string; width: number; height: number; pixels: ArrayBuffer };
type FrontRow = { key: string; url: string; width: number; height: number; blob: Blob };

/** Una copia de delante, lista para un <img>. */
export type StoredFront = { src: string; width: number; height: number };

let opening: Promise<IDBDatabase | null> | null = null;

/** La base, abierta una vez por sesión; o null si no se puede. Nunca falla. */
const openDb = (): Promise<IDBDatabase | null> =>
  (opening ??= new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (db.objectStoreNames.contains(OLD_STORE)) db.deleteObjectStore(OLD_STORE);
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'key' });
      };
      request.onsuccess = () => {
        const db = request.result;
        // Si alguien pide borrarla o subirla de versión, se suelta (y se reabrirá).
        db.onversionchange = () => {
          db.close();
          opening = null;
        };
        resolve(db);
      };
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  }));

const isRow = (value: unknown): value is Row => {
  const row = value as Partial<Row> | null;
  return (
    typeof row?.key === 'string' &&
    typeof row.url === 'string' &&
    typeof row.width === 'number' &&
    typeof row.height === 'number' &&
    row.pixels instanceof ArrayBuffer &&
    row.pixels.byteLength === row.width * row.height * 4
  );
};

const isFrontRow = (value: unknown): value is FrontRow => {
  const row = value as Partial<FrontRow> | null;
  return (
    typeof row?.key === 'string' &&
    row.key === cityFrontKey(row.url ?? '') &&
    typeof row.url === 'string' &&
    typeof row.width === 'number' &&
    typeof row.height === 'number' &&
    row.blob instanceof Blob
  );
};

const dataUrlOf = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

export type StoredCovers = {
  /** Las copias de delante, por URL de la carátula. */
  fronts: Promise<Map<string, StoredFront>>;
  /** Las miniaturas de los lienzos, ya listas para pintar (después de las copias). */
  thumbs: Promise<Map<string, ImageBitmap>>;
};

const readRows = async (): Promise<unknown[]> => {
  const db = await openDb();
  if (!db) return [];
  try {
    return await new Promise<unknown[]>((resolve) => {
      const request = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
      request.onsuccess = () => resolve(request.result as unknown[]);
      request.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
};

/**
 * Todo lo guardado, en una sola lectura: primero las copias de delante (las
 * que esperan los edificios) y luego las miniaturas de este tamaño (las de
 * los lienzos, que pueden llegar un poco después). Vacío si no hay o no se
 * puede; nunca falla.
 */
export const readStoredCovers = (width: number, height: number): StoredCovers => {
  const rows = readRows();
  const fronts = rows.then(async (all) => {
    const found = new Map<string, StoredFront>();
    const list = all.filter(isFrontRow);
    const sources = await Promise.allSettled(list.map((row) => dataUrlOf(row.blob)));
    sources.forEach((result, index) => {
      const row = list[index] as FrontRow;
      if (result.status === 'fulfilled') {
        found.set(row.url, { src: result.value, width: row.width, height: row.height });
      }
    });
    return found;
  });
  const thumbs = fronts.then(async () => {
    const found = new Map<string, ImageBitmap>();
    const usable = (await rows)
      .filter(isRow)
      .filter((row) => row.width === width && row.height === height);
    const bitmaps = await Promise.allSettled(
      usable.map((row) =>
        createImageBitmap(new ImageData(new Uint8ClampedArray(row.pixels), width, height)),
      ),
    );
    bitmaps.forEach((result, index) => {
      if (result.status === 'fulfilled') found.set((usable[index] as Row).url, result.value);
    });
    return found;
  });
  return { fronts: fronts.catch(() => new Map()), thumbs: thumbs.catch(() => new Map()) };
};
/** Un rato ocioso del renderer (con tope), para no competir con lo que se pinta. */
const idle = (): Promise<IdleDeadline | null> =>
  new Promise((resolve) => {
    if (typeof requestIdleCallback === 'function') {
      requestIdleCallback(resolve, { timeout: 2_000 });
    } else {
      setTimeout(() => resolve(null), 0);
    }
  });

/**
 * Los píxeles de cada miniatura, para guardarlos: con un solo lienzo, a ratos
 * ociosos. Las que no se pueden leer se quedan fuera.
 */
const rowsOf = async (thumbs: readonly [string, ImageBitmap][]): Promise<Row[]> => {
  const rows: Row[] = [];
  let canvas: OffscreenCanvas | null = null;
  let context: OffscreenCanvasRenderingContext2D | null = null;
  let deadline = await idle();
  for (const [url, thumb] of thumbs) {
    if (deadline && deadline.timeRemaining() < 1) deadline = await idle();
    try {
      if (!canvas || canvas.width !== thumb.width || canvas.height !== thumb.height) {
        canvas = new OffscreenCanvas(thumb.width, thumb.height);
        context = canvas.getContext('2d', { willReadFrequently: true });
      }
      if (!context) continue;
      context.clearRect(0, 0, thumb.width, thumb.height);
      context.drawImage(thumb, 0, 0);
      const pixels = context.getImageData(0, 0, thumb.width, thumb.height).data
        .buffer as ArrayBuffer;
      rows.push({
        key: cityThumbKey(url, thumb.width, thumb.height),
        url,
        width: thumb.width,
        height: thumb.height,
        pixels,
      });
    } catch {
      // Esta no se guarda; la próxima vez se vuelve a cargar.
    }
  }
  return rows;
};

/** Guarda estas miniaturas, en una sola escritura. */
export const storeThumbs = async (thumbs: readonly [string, ImageBitmap][]): Promise<void> => {
  if (thumbs.length === 0) return;
  const db = await openDb();
  if (!db) return;
  const rows = await rowsOf(thumbs);
  if (rows.length === 0) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      for (const row of rows) store.put(row);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // Es una caché: la próxima vez se vuelven a cargar.
  }
};

/** Guarda estas copias de delante, en una sola escritura. */
export const storeFrontCovers = async (
  fronts: readonly { url: string; width: number; height: number; blob: Blob }[],
): Promise<void> => {
  if (fronts.length === 0) return;
  const db = await openDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      for (const front of fronts) {
        store.put({ key: cityFrontKey(front.url), ...front } satisfies FrontRow);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // Es una caché: la próxima vez se vuelven a hacer.
  }
};

/**
 * Borra lo guardado que no sea de estas carátulas: miniaturas a este tamaño y
 * copias de las que van delante.
 */
export const evictStoredCovers = async (
  urls: readonly string[],
  frontUrls: readonly string[],
  width: number,
  height: number,
): Promise<void> => {
  const db = await openDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      const keys = store.getAllKeys();
      keys.onsuccess = () => {
        const stored = (keys.result as IDBValidKey[]).filter(
          (key): key is string => typeof key === 'string',
        );
        for (const key of staleCityCovers(stored, urls, frontUrls, width, height))
          store.delete(key);
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // Se intentará la próxima vez.
  }
};
