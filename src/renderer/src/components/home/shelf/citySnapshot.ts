// LA INSTANTÁNEA DE LA CIUDAD: para que al abrir la app la ciudad esté ahí
// del tirón. Tras pintar la ciudad completa (con sus carátulas), City.tsx
// guarda lo último pintado como dos imágenes WebP (la ciudad, cada pieza
// entera, y sus ventanas para el resplandor) en IndexedDB, con clave por el
// tamaño de la ventana. Al abrir Home, WindowSky.tsx la lee y la pinta (el
// agua es la misma imagen del revés) mientras llega la ciudad de verdad, que
// la releva en cuanto está completa.
//
// Es caché local del renderer y desechable: imágenes hechas de carátulas que
// ya estaban en la caché de imágenes; no sale del equipo. Se guardan las
// `KEEP` últimas resoluciones y se borra lo de otra versión del formato.

const DB_NAME = 'afterplay-city';
const STORE = 'snapshots';
/** Sube si cambia lo que se guarda o cómo se pinta: las viejas se ignoran y se borran. */
export const CITY_SNAPSHOT_VERSION = 1;
const KEEP = 3;
/** Cuánto puede diferir el tamaño de una instantánea para usarla escalada. */
const NEAR = 0.2;

export type CitySnapshot = {
  key: string;
  version: number;
  /** La firma de los datos y del sitio: si no cambia, no se vuelve a guardar. */
  signature: string;
  /** Ancho de la ventana y alto del cielo (px de CSS) con los que se pintó. */
  width: number;
  height: number;
  savedAt: number;
  city: Blob;
  bloom: Blob;
};

export const citySnapshotKey = (width: number, height: number): string => `${width}x${height}`;

const openDb = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const all = (db: IDBDatabase): Promise<CitySnapshot[]> =>
  new Promise((resolve, reject) => {
    const request = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result as CitySnapshot[]);
    request.onerror = () => reject(request.error);
  });

/**
 * La instantánea para este tamaño, o la más cercana (hasta un 20 % de
 * diferencia), o null. Nunca falla: sin IndexedDB, simplemente no hay.
 */
export const readCitySnapshot = async (
  width: number,
  height: number,
): Promise<CitySnapshot | null> => {
  try {
    const db = await openDb();
    const snapshots = (await all(db)).filter((item) => item.version === CITY_SNAPSHOT_VERSION);
    db.close();
    const exact = snapshots.find((item) => item.width === width && item.height === height);
    if (exact) return exact;
    const near = snapshots
      .filter(
        (item) =>
          Math.abs(item.width - width) <= width * NEAR &&
          Math.abs(item.height - height) <= height * NEAR,
      )
      .sort(
        (a, b) =>
          Math.abs(a.width - width) +
          Math.abs(a.height - height) -
          (Math.abs(b.width - width) + Math.abs(b.height - height)),
      );
    return near[0] ?? null;
  } catch {
    return null;
  }
};

/** La firma guardada para este tamaño (para no repetir una instantánea igual). */
export const citySnapshotSignature = async (key: string): Promise<string | null> => {
  try {
    const db = await openDb();
    const found = (await all(db)).find(
      (item) => item.key === key && item.version === CITY_SNAPSHOT_VERSION,
    );
    db.close();
    return found?.signature ?? null;
  } catch {
    return null;
  }
};

/** Guarda una instantánea y poda: solo las `KEEP` más recientes de esta versión. */
export const saveCitySnapshot = async (snapshot: CitySnapshot): Promise<void> => {
  try {
    const db = await openDb();
    const existing = await all(db);
    const keep = new Set(
      [snapshot, ...existing.filter((item) => item.key !== snapshot.key)]
        .filter((item) => item.version === CITY_SNAPSHOT_VERSION)
        .sort((a, b) => b.savedAt - a.savedAt)
        .slice(0, KEEP)
        .map((item) => item.key),
    );
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      store.put(snapshot);
      for (const item of existing) if (!keep.has(item.key)) store.delete(item.key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Es una caché: si no se puede guardar, la próxima vez la ciudad sube como siempre.
  }
};
