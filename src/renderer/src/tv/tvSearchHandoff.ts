// CTRL K EN TV (V19-6): el gesto de buscar de la ventana normal abre la
// búsqueda de Library, y lo que se teclea justo después tiene que acabar DENTRO
// de ella. Entre la tecla y el montaje de Library hay un viaje de ruta; lo que
// llega en ese hueco se guarda aquí y Library lo recoge al montar. Si nadie lo
// recoge (la ruta no llegó a cambiar), caduca solo.

const HANDOFF_TTL_MS = 5000;

let pending: string | null = null;
let openedAt = 0;

const open = (now: number): boolean => pending !== null && now - openedAt < HANDOFF_TTL_MS;

/** Ctrl K: empieza una búsqueda nueva. */
export const beginTvSearchHandoff = (now: number = performance.now()): void => {
  pending = '';
  openedAt = now;
};

/**
 * Una tecla mientras la búsqueda va de camino: un carácter se añade y
 * Retroceso borra el último. Devuelve si se la quedó.
 */
export const feedTvSearchHandoff = (key: string, now: number = performance.now()): boolean => {
  if (!open(now)) return false;
  if (key === 'Backspace') pending = (pending ?? '').slice(0, -1);
  else if (key.length === 1) pending = (pending ?? '') + key;
  else return false;
  return true;
};

/** Lo que hay en el buzón, sin vaciarlo (para el render de Library). */
export const peekTvSearchHandoff = (now: number = performance.now()): string | null =>
  open(now) ? pending : null;

/** Library al montar: el texto de una búsqueda de Ctrl K, o null si no la hay. */
export const takeTvSearchHandoff = (now: number = performance.now()): string | null => {
  const text = open(now) ? pending : null;
  pending = null;
  return text;
};
