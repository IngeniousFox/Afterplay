import type { TvInputAction } from './gamepad';
import type { TvHintAction } from './tvInput';

// EL TECLADO DEL MODO TV: qué tecla hace cada acción (el espejo de teclado de
// BigPictureLayout) y qué tecla enseña la leyenda del pie. Juntos en un módulo
// sin componentes para que no puedan divergir —si la leyenda dice una tecla y
// el espejo escucha otra, la leyenda miente— y para probarlo sin DOM.

// Por código físico para las letras (KeyQ funciona igual en QWERTY y AZERTY)
// y por key para el resto: el espejo busca primero event.code y luego event.key.
export const KEYBOARD_ACTIONS: Readonly<Record<string, TvInputAction>> = {
  ArrowUp: { type: 'move', dir: 'up' },
  ArrowDown: { type: 'move', dir: 'down' },
  ArrowLeft: { type: 'move', dir: 'left' },
  ArrowRight: { type: 'move', dir: 'right' },
  Enter: { type: 'button', button: 'a' },
  // Espacio = A también: sin mapear, su activación nativa disparaba un click
  // sobre el botón con foco DOM (el último clicado — que puede no ser el
  // enfocado del motor) con confirmar fantasma incluido. El preventDefault
  // del espejo suprime ese click nativo, como con Enter.
  Space: { type: 'button', button: 'a' },
  Escape: { type: 'button', button: 'b' },
  KeyQ: { type: 'button', button: 'lb' },
  KeyE: { type: 'button', button: 'rb' },
  PageUp: { type: 'button', button: 'lt' },
  PageDown: { type: 'button', button: 'rt' },
  KeyF: { type: 'button', button: 'y' },
  KeyX: { type: 'button', button: 'x' },
  KeyM: { type: 'button', button: 'start' },
  // TV-H1: la puerta al menú que NO es una letra. Donde las letras escriben
  // (la búsqueda de Library, el teclado en pantalla) la M se escribe; el
  // Tabulador funciona en todas partes, y es lo que la leyenda enseña allí.
  Tab: { type: 'button', button: 'start' },
  Home: { type: 'button', button: 'view' },
};

const KEY_GLYPHS: Readonly<Record<TvHintAction, string>> = {
  a: 'Enter',
  b: 'Esc',
  x: 'X',
  y: 'F',
  lb: 'Q',
  rb: 'E',
  lt: 'PgUp',
  rt: 'PgDn',
  view: 'Home',
  start: 'M',
  lbrb: 'Q·E',
  ltrt: 'PgUp·PgDn',
};

// Una tecla que es (o lleva) una letra: mientras se teclea, se escribe.
const typesWhileTyping = (glyph: string): boolean => /(^|·)[A-Z](·|$)/.test(glyph);

/**
 * Los glifos de teclado de la leyenda. Con `typing` (una pantalla o panel que
 * convierte las letras en texto), ninguna letra se anuncia —una tecla que
 * escribe no es un atajo— y el menú Start se enseña con su tecla que no
 * escribe (Tab). null = esa acción no tiene tecla que anunciar ahí.
 */
export function keyboardGlyphs(typing: boolean): Record<TvHintAction, string | null> {
  const glyphs = { ...KEY_GLYPHS } as Record<TvHintAction, string | null>;
  if (!typing) return glyphs;
  for (const action of Object.keys(glyphs) as TvHintAction[]) {
    const glyph = glyphs[action];
    if (glyph !== null && typesWhileTyping(glyph)) glyphs[action] = null;
  }
  glyphs.start = 'Tab';
  return glyphs;
}

/** La acción de una tecla del espejo: primero por código físico, luego por key. */
export const keyboardActionFor = (code: string, key: string): TvInputAction | undefined =>
  KEYBOARD_ACTIONS[code] ?? KEYBOARD_ACTIONS[key];
