// HOME 2.0: EL CIELO DE LA VENTANA. Lo que Home pinta antes de que llegue la
// ciudad (city.ts, que se carga aparte): la luna de esta noche y el azar con
// semilla de las estrellas (y de los edificios). Puro: sin React ni DOM, con
// `now` inyectado.

import type { Ms } from './homeCommon';

/** Un generador pequeño y determinista (mulberry32): de 0 a 1, sin el 1. */
export const mulberry32 = (seed: number): (() => number) => {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// ── La luna de esta noche ───────────────────────────────────────────────────

/** El mes sinódico medio, en días. */
export const SYNODIC_DAYS = 29.530588853;
/** Una luna nueva de referencia: 6 de enero de 2000, 18:14 UTC. */
export const NEW_MOON_EPOCH = Date.UTC(2000, 0, 6, 18, 14);

export type MoonPhase = {
  /** De 0 a 1: 0 nueva, 0,5 llena. */
  phase: number;
  /** Creciente (de nueva a llena). */
  waxing: boolean;
  /** Fracción iluminada del disco, de 0 a 1. */
  lit: number;
};

export const moonPhase = (now: Ms): MoonPhase => {
  const days = (now - NEW_MOON_EPOCH) / 86_400_000;
  const phase = (((days % SYNODIC_DAYS) + SYNODIC_DAYS) % SYNODIC_DAYS) / SYNODIC_DAYS;
  const turn = phase * 2 * Math.PI;
  return { phase, waxing: phase < 0.5, lit: (1 - Math.cos(turn)) / 2 };
};

/**
 * La parte iluminada de la luna como trazado SVG, en una caja de 34×34 con el
 * disco de radio 14 centrado (el de la maqueta): media circunferencia del lado
 * que da al sol y la elipse del terminador.
 */
export const moonLitPath = ({ phase, waxing, lit }: MoonPhase): string => {
  const rx = (Math.abs(Math.cos(phase * 2 * Math.PI)) * 14).toFixed(2);
  return `M17 3A14 14 0 0 ${waxing ? 1 : 0} 17 31A${rx} 14 0 0 ${lit > 0.5 === waxing ? 1 : 0} 17 3Z`;
};
