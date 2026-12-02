import { dayMonthShort, listAnd } from './words';

// LA CABECERA EN FRASES: dónde está un juego del Plan («On your Plan, since 3
// Oct») y qué es un juego («Racing and Simulator, by Some Studio, 2026.»): una
// frase, no una fila de chips. Puras.

/**
 * Dónde está un juego del Plan, para la cabecera de una línea: «On your Plan,
 * since 3 Oct» (el único sitio fijo que dice desde cuándo), o «On your Plan,
 * not out yet» si no ha salido.
 */
export const planStanding = (input: {
  now: number;
  plannedAt: number | null;
  unreleased: boolean;
  /**
   * Días de calendario hasta la salida (`releaseDaysAway`): el día de la
   * salida, 0, dice «out today» como la fila del Plan, no «not out yet» (P3-H11).
   */
  daysAway?: number | null;
}): string => {
  if (input.unreleased && input.daysAway === 0) return 'On your Plan, out today';
  if (input.unreleased) return 'On your Plan, not out yet';
  return input.plannedAt === null
    ? 'On your Plan'
    : `On your Plan, since ${dayMonthShort(input.plannedAt, input.now)}`;
};

export type AboutInput = {
  genres: readonly string[] | null;
  developer: string | null;
  releaseYear: number | null;
};

/** «Racing and Simulator, by Some Studio, 2026.»; null si no se sabe nada. */
export const aboutLine = ({ genres, developer, releaseYear }: AboutInput): string | null => {
  const kinds = (genres ?? []).slice(0, 2);
  if (kinds.length === 0 && !developer && !releaseYear) return null;
  const parts = [kinds.length ? listAnd(kinds) : 'A game'];
  if (developer) parts.push(`by ${developer}`);
  if (releaseYear) parts.push(String(releaseYear));
  return `${parts.join(', ')}.`;
};
