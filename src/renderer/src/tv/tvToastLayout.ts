import { useSyncExternalStore } from 'react';

// DÓNDE Y A QUÉ TAMAÑO SALEN LOS AVISOS EN EL MODO TV (TV-H12).
//
// El <Toaster> es uno para toda la app (Afterplay.tsx) y sus avisos se pintan
// en px de escritorio (el título a 13 px). En TV salían abajo a la derecha con
// un scale fijo de 1.35 —unos 17 px, cuando el resto de la tele va de 28 a 90
// px en una pantalla de 1080— y TAPABAN el botón «Start menu» del pie. Ahora:
// arriba al centro, justo debajo de la cabecera (donde no hay nada que se
// pulse), y escalados a la letra base del modo TV, que es
// clamp(18px, 2.2vh, 30px) (BigPictureLayout). Puro para probarlo sin DOM.

/** El tamaño del título de un aviso básico, en px (toastClassNames.title). */
export const TOAST_TITLE_PX = 13;
/** Cuánto mayor que la letra base de TV sale el título de un aviso. */
const TITLE_OVER_BASE = 1.05;
/** El alto de la cabecera de TV en em (TvHeader: h-[3.4em]) más un respiro. */
const HEADER_EM = 3.4;
const GAP_EM = 0.4;

/** La letra base del modo TV para un alto de ventana: clamp(18px, 2.2vh, 30px). */
export const tvBaseFontPx = (viewportHeight: number): number =>
  Math.max(18, Math.min(30, viewportHeight * 0.022));

/** El escalado de los avisos y su distancia al borde de arriba, en px. */
export function tvToastLayout(viewportHeight: number): { scale: number; top: number } {
  const base = tvBaseFontPx(viewportHeight);
  return {
    scale: Math.round(((base * TITLE_OVER_BASE) / TOAST_TITLE_PX) * 100) / 100,
    top: Math.round(base * (HEADER_EM + GAP_EM)),
  };
}

const subscribe = (onChange: () => void): (() => void) => {
  window.addEventListener('resize', onChange);
  return () => window.removeEventListener('resize', onChange);
};
const getHeight = (): number => window.innerHeight;

/** El alto de la ventana, al día con cada cambio de tamaño (fullscreen incluido). */
export const useViewportHeight = (): number => useSyncExternalStore(subscribe, getHeight);
