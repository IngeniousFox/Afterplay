import { useSyncExternalStore } from 'react';

// EL DÍA DE ARRIBA DEL DIARIO Y DÓNDE SE QUEDÓ (pestaña Sessions).
//
// · El piso marcado en el edificio (el día de arriba del diario) vivía en el
//   estado de la pantalla: cada día que pasaba al bajar repintaba Sessions
//   entera, el edificio y todos los días del diario (V19-M2-B: 37–39 ms por
//   fotograma en p95 con la biblioteca de varios años). Ahora es un almacén
//   suelto: solo los dos pisos que cambian de marca se repintan.
// · Volver con «atrás» devolvía el diario a un scrollTop en píxeles, y los
//   días de encima tienen altos estimados (`content-visibility`): se quedaba
//   unos seis días más abajo (V19-M2-5). Ahora se recuerda el DÍA de arriba y
//   cuánto de él se había bajado (`diaryAnchor`), y se vuelve a él.

type Listener = () => void;

let topDay: string | null = null;
const listeners = new Set<Listener>();

/** Fija el día de arriba del diario (null: ninguno con piso). Avisa solo si cambia. */
export const setDiaryTop = (key: string | null): void => {
  if (key === topDay) return;
  topDay = key;
  for (const listener of listeners) listener();
};

const subscribe = (listener: Listener): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** El día de arriba del diario ahora mismo (para seguirlo fuera de React). */
export const diaryTop = (): string | null => topDay;

/** Avisa cada vez que cambia el día de arriba del diario. Devuelve cómo dejar de oír. */
export const subscribeDiaryTop = (listener: Listener): (() => void) => subscribe(listener);

/** El mes («2026-11») del día de arriba del diario: repinta solo al cambiar de mes. */
export const useDiaryTopMonth = (): string | null =>
  useSyncExternalStore(
    subscribe,
    () => topDay?.slice(0, 7) ?? null,
    () => null,
  );

/** ¿Es este piso el día de arriba del diario? Solo repinta cuando la respuesta cambia. */
export const useIsDiaryTop = (key: string): boolean =>
  useSyncExternalStore(
    subscribe,
    () => topDay === key,
    () => false,
  );

/** Dónde se quedó el diario: su día de arriba y cuántos píxeles de él quedaban por encima. */
export type DiaryAnchor = { key: string; offset: number };

let anchor: DiaryAnchor | null = null;

export const rememberDiaryAnchor = (next: DiaryAnchor | null): void => {
  anchor = next;
};

export const diaryAnchor = (): DiaryAnchor | null => anchor;

/**
 * El primer día cuyo final queda por debajo de `top` (+4 px), con una búsqueda
 * binaria: los días van en orden, así que bastan unas pocas lecturas de
 * posición por fotograma en vez de recorrerlos todos.
 */
export const topDayIndex = (
  count: number,
  bottomOf: (index: number) => number,
  top: number,
): number => {
  let low = 0;
  let high = count - 1;
  let found = -1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (bottomOf(middle) > top + 4) {
      found = middle;
      high = middle - 1;
    } else {
      low = middle + 1;
    }
  }
  return found;
};
