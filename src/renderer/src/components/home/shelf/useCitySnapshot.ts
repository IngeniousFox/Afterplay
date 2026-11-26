import { useEffect, useState } from 'react';
import { readCitySnapshot } from './citySnapshot';

// LEER LA INSTANTÁNEA (CitySnapshotView, WindowSky): la de este tamaño o una
// cercana, ya decodificada (ImageBitmap, fuera del hilo) antes de enseñarla,
// para que aparezca entera. No pasa por una URL `blob:`: el CSP de la app solo
// deja pintar imágenes propias, `data:` y `afterplay-image:`.

export type SnapshotStatus = 'reading' | 'none' | 'shown';

export type CitySnapshotLoaded = {
  city: ImageBitmap;
  bloom: ImageBitmap;
  width: number;
  height: number;
};

type State = { status: SnapshotStatus; loaded: CitySnapshotLoaded | null };

/**
 * Lee la instantánea de este tamaño (o una cercana) y la deja decodificada.
 * `active` en falso (la ciudad de verdad ya está completa) deja de buscarla.
 */
export const useCitySnapshot = (width: number, height: number, active: boolean): State => {
  const [state, setState] = useState<State>({ status: 'reading', loaded: null });
  const shown = state.status === 'shown';

  // Al abrir, y mientras no haya una: el primer tamaño medido puede no ser
  // aún el bueno (la escena se asienta en sus primeros fotogramas).
  useEffect(() => {
    if (shown || !active) return;
    let cancelled = false;
    void (async () => {
      const snapshot = await readCitySnapshot(width, height);
      let loaded: CitySnapshotLoaded | null = null;
      if (snapshot && !cancelled) {
        try {
          const [city, bloom] = await Promise.all([
            createImageBitmap(snapshot.city),
            createImageBitmap(snapshot.bloom),
          ]);
          loaded = { city, bloom, width: snapshot.width, height: snapshot.height };
        } catch {
          loaded = null;
        }
      }
      if (cancelled) {
        loaded?.city.close();
        loaded?.bloom.close();
        return;
      }
      setState((previous) =>
        loaded
          ? { status: 'shown', loaded }
          : previous.status === 'none'
            ? previous
            : { status: 'none', loaded: null },
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [shown, active, width, height]);
  return state;
};
