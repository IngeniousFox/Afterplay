// EL TOPE DEL TÍTULO DE UN JUEGO (DAT-H2). Un título de 5000 caracteres se
// guardaba entero, y la ficha y la tarjeta de Library se estiraban más de una
// pantalla. Generoso a propósito: ningún título de verdad llega (los más
// largos del catálogo rondan los 150). Lo usan el campo de Edit game (con su
// cuenta a la vista) y la validación del IPC de `games:update`.
export const GAME_TITLE_MAX = 300;

/** Lo que dice el campo de título cerca del tope; null lejos de él. */
export function titleLengthLine(length: number, max: number = GAME_TITLE_MAX): string | null {
  const left = max - length;
  if (left > 40) return null;
  if (left === 0) return 'No characters left.';
  if (left < 0) return null;
  return `${left} ${left === 1 ? 'character' : 'characters'} left.`;
}
