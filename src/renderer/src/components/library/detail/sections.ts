import { prefersReducedMotion } from '../../fx/motion';

// LAS PARTES DE LA FICHA (maqueta C): la ficha es una sola página y la franja
// de arriba, las cifras y los enlaces «See…» saltan a cada parte por su id.

/** El id de la sección `key` de la ficha (la franja salta a él). */
export const sectionId = (key: string): string => `game-section-${key}`;

/**
 * Lleva la página a una de sus partes y pone el foco en su título (sin
 * desplazar otra vez): el lector de pantalla dice dónde se ha llegado y el
 * siguiente Tab sigue desde ahí. Con reduced motion, sin deslizar.
 */
export const goToSection = (key: string, focus = true): void => {
  const section = document.getElementById(sectionId(key));
  if (!section) return;
  section.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  if (focus)
    section.querySelector<HTMLElement>('[data-section-heading]')?.focus({ preventScroll: true });
};
