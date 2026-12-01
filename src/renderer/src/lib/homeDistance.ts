// LAS TRES DISTANCIAS DE HOME: esta noche (la escena), el mueble en sus baldas
// y el mueble en torres. El mando de «Step back» (components/home/StepDial) las
// enseña siempre; Escape vuelve una parada; la paleta de Ctrl K lleva a
// cualquiera desde cualquier pantalla con `navigate('/home', { state:
// { distance } })`.

import type { ShelfYear } from '../../../shared/domain/home/shelf';

export type HomeDistance = 'tonight' | 'shelves' | 'towers';

/** Todas las partidas terminadas, de todos los años: el «all N» del mando. */
export const finishedTotal = (years: readonly ShelfYear[]): number =>
  years.reduce((sum, year) => sum + year.finished, 0);

/** De cerca a lejos. */
export const HOME_DISTANCES: readonly HomeDistance[] = ['tonight', 'shelves', 'towers'];

/** Cuánto se aleja (0, 1, 2): para saber si un cambio es alejarse o acercarse. */
export const distanceRank = (distance: HomeDistance): number => HOME_DISTANCES.indexOf(distance);

/** La parada de antes (lo que hace Escape); esta noche no tiene. */
export const nearerDistance = (distance: HomeDistance): HomeDistance | null =>
  HOME_DISTANCES[distanceRank(distance) - 1] ?? null;

/** Hacia dónde se mueve la cámara: «back» se aleja, «in» se acerca, null no se mueve. */
export const zoomWay = (from: HomeDistance, to: HomeDistance): 'back' | 'in' | null => {
  const delta = distanceRank(to) - distanceRank(from);
  return delta > 0 ? 'back' : delta < 0 ? 'in' : null;
};

// La distancia que pide quien navega hasta /home con `state: { distance }`.
// Cualquier otra cosa en el estado se ignora.
export const distanceFromNavigationState = (state: unknown): HomeDistance | null => {
  if (typeof state !== 'object' || state === null || !('distance' in state)) return null;
  const { distance } = state;
  return HOME_DISTANCES.some((one) => one === distance) ? (distance as HomeDistance) : null;
};
