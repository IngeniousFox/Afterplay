// EL EFECTO DE ESCRITURA SIN RETRASO. Lo medido con los dos motores (Claude
// Code 2.1.322 y la API con Claude Opus 5.5): en un turno con herramientas el
// texto llega en trozos de ~15 caracteres, pero casi todos de golpe al final
// (80 trozos en ~20 ms). Para que se lea como escrito sin llegar más tarde,
// cada trozo se descubre poco a poco durante como mucho REVEAL_BOUND_MS desde
// que llegó: nunca se retiene texto más de ese tiempo y, al acabar el turno,
// se enseña todo al instante (eso lo hace quien llama). Sin retardo fijo por
// letra: si el modelo escribe despacio, el texto aparece según llega.

/** Lo máximo que una letra puede ir por detrás de cuando llegó. */
export const REVEAL_BOUND_MS = 150;

/** Un trozo que llegó: cuándo y hasta qué longitud del texto total. */
export type Arrival = { readonly at: number; readonly end: number };

/** Apunta que el texto mide ahora `length`. Si encogió (otro turno), empieza de nuevo. */
export function recordArrival(
  arrivals: readonly Arrival[],
  length: number,
  now: number,
): Arrival[] {
  const last = arrivals[arrivals.length - 1]?.end ?? 0;
  if (length < last) return length > 0 ? [{ at: now, end: length }] : [];
  if (length === last) return [...arrivals];
  return [...arrivals, { at: now, end: length }];
}

/**
 * Cuántas letras se ven en `now`. Cada trozo se descubre de forma lineal en
 * los `bound` ms siguientes a su llegada; los trozos se suman en orden, así
 * que lo que se ve es siempre un prefijo, y todo lo llegado antes de
 * `now - bound` ya está entero.
 */
export function revealedLength(
  arrivals: readonly Arrival[],
  now: number,
  bound: number = REVEAL_BOUND_MS,
): number {
  let shown = 0;
  let previous = 0;
  for (const arrival of arrivals) {
    const size = arrival.end - previous;
    const fraction = bound <= 0 ? 1 : Math.min(1, Math.max(0, (now - arrival.at) / bound));
    shown += size * fraction;
    previous = arrival.end;
  }
  return Math.min(previous, Math.floor(shown + 1e-9));
}
