import type { TvButton, TvInputAction } from './gamepad';
import type { TvHintAction } from './tvInput';

// EL TECLADO DEL MODO TV, en un solo sitio: qué tecla hace cada acción (el
// espejo de teclado de BigPictureLayout), qué tecla enseña la leyenda del pie
// (sale de la misma tabla) y cuándo una tecla es TEXTO y no un botón. Sin
// componentes, para probarlo sin DOM.
//
// V19-6: en la ventana normal se teclea (Ctrl K y una frase), y en TV cada
// letra y cada espacio hacían de botón del mando: con «Play» enfocado, tres
// espacios fueron tres arranques; con el selector de estado abierto, cuatro
// «Beaten». Las reglas desde entonces:
//
//  · Confirmar es Enter o Espacio; volver, Esc o Retroceso; moverse, las
//    flechas; el menú Start, Tab (y M). Ninguna LETRA confirma ni cambia datos:
//    las que quedan (Q/E secciones, F búsqueda, X abre el selector de estado,
//    M el menú) solo abren o mueven, y la leyenda las enseña.
//  · Con Ctrl, Alt o Meta no hay atajos (Ctrl K es la búsqueda de TV, abajo).
//    Una letra con Mayúsculas es texto, no un atajo.
//  · TECLEAR NO ES PULSAR: una tecla que escribe y no es atajo (una letra
//    cualquiera, un dígito, un signo) abre una RÁFAGA de escritura; mientras
//    dura (TYPING_PAUSE_MS desde la última tecla) el espacio, el retroceso,
//    Enter y las letras de atajo se tragan como parte del texto. Así una frase
//    tecleada no confirma nada; tras una pausa, todo vuelve a ser botón.
//  · Con un campo de texto enfocado, el espejo solo escucha Esc y Tab.

/**
 * Las teclas de cada botón del mando. La PRIMERA es la que enseña la leyenda.
 * Por código físico para las letras (KeyQ es la misma tecla en QWERTY y AZERTY)
 * y por `key` para el resto: el espejo busca primero event.code y luego
 * event.key (así NumpadEnter, cuyo key es «Enter», también confirma).
 */
export const BUTTON_KEYS: Readonly<Record<TvButton, readonly string[]>> = {
  // Espacio también: sin mapear, su activación nativa disparaba un click sobre
  // el botón con foco DOM (que puede no ser el enfocado del motor).
  a: ['Enter', 'Space'],
  b: ['Escape', 'Backspace'],
  x: ['KeyX'],
  y: ['KeyF'],
  lb: ['KeyQ'],
  rb: ['KeyE'],
  lt: ['PageUp'],
  rt: ['PageDown'],
  view: ['Home'],
  // TV-H1: Tab es la puerta al menú que NO es una letra; donde las letras
  // escriben (búsqueda de Library, teclado en pantalla) es la que se enseña.
  start: ['KeyM', 'Tab'],
};

const MOVE_KEYS: Readonly<Record<string, TvInputAction>> = {
  ArrowUp: { type: 'move', dir: 'up' },
  ArrowDown: { type: 'move', dir: 'down' },
  ArrowLeft: { type: 'move', dir: 'left' },
  ArrowRight: { type: 'move', dir: 'right' },
};

export const KEYBOARD_ACTIONS: Readonly<Record<string, TvInputAction>> = {
  ...MOVE_KEYS,
  ...Object.fromEntries(
    (Object.entries(BUTTON_KEYS) as [TvButton, readonly string[]][]).flatMap(([button, keys]) =>
      keys.map((key) => [key, { type: 'button', button } as TvInputAction]),
    ),
  ),
};

/** Cómo se escribe una tecla en la chapa de la leyenda. */
const keyLabel = (key: string): string => {
  if (key.startsWith('Key')) return key.slice(3);
  const names: Record<string, string> = { Escape: 'Esc', PageUp: 'PgUp', PageDown: 'PgDn' };
  return names[key] ?? key;
};

const legendKey = (button: TvButton): string => keyLabel(BUTTON_KEYS[button][0]);

// Una tecla que es (o lleva) una letra: mientras se teclea, se escribe.
const typesWhileTyping = (glyph: string): boolean => /(^|·)[A-Z](·|$)/.test(glyph);

/**
 * Los glifos de teclado de la leyenda, sacados de BUTTON_KEYS. Con `typing`
 * (una pantalla o panel que convierte las letras en texto), ninguna letra se
 * anuncia —una tecla que escribe no es un atajo— y el menú Start se enseña con
 * su tecla que no escribe (Tab). null = esa acción no tiene tecla que anunciar.
 */
export function keyboardGlyphs(typing: boolean): Record<TvHintAction, string | null> {
  const glyphs: Record<TvHintAction, string | null> = {
    a: legendKey('a'),
    b: legendKey('b'),
    x: legendKey('x'),
    y: legendKey('y'),
    lb: legendKey('lb'),
    rb: legendKey('rb'),
    lt: legendKey('lt'),
    rt: legendKey('rt'),
    view: legendKey('view'),
    start: legendKey('start'),
    lbrb: `${legendKey('lb')}·${legendKey('rb')}`,
    ltrt: `${legendKey('lt')}·${legendKey('rt')}`,
  };
  if (!typing) return glyphs;
  for (const action of Object.keys(glyphs) as TvHintAction[]) {
    const glyph = glyphs[action];
    if (glyph !== null && typesWhileTyping(glyph)) glyphs[action] = null;
  }
  glyphs.start = keyLabel(BUTTON_KEYS.start.find((key) => !key.startsWith('Key')) ?? 'Tab');
  return glyphs;
}

/** La acción de una tecla del espejo: primero por código físico, luego por key. */
export const keyboardActionFor = (code: string, key: string): TvInputAction | undefined =>
  KEYBOARD_ACTIONS[code] ?? KEYBOARD_ACTIONS[key];

// ── Teclear frente a pulsar ────────────────────────────────────────────────

/** Lo que dura una ráfaga de escritura sin teclas nuevas. */
export const TYPING_PAUSE_MS = 1500;

/** Lo que el espejo necesita de un KeyboardEvent. */
export type TvKeyLike = {
  code: string;
  key: string;
  repeat: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  /** El foco DOM está en un campo de texto (input, textarea, contenteditable). */
  editable?: boolean;
};

export type TvKeyDecision =
  /** Un botón o una dirección del mando. */
  | { kind: 'action'; action: TvInputAction }
  /** Ctrl K: la búsqueda de TV (Library), con lo que se teclee después dentro. */
  | { kind: 'search' }
  /** Parte de un texto, o el eco de un botón mantenido: se come sin hacer nada. */
  | { kind: 'swallow' }
  /** No es del modo TV: que siga su camino. */
  | { kind: 'ignore' };

/**
 * El lector de teclas del espejo, con su memoria de ráfaga. `now` es un reloj
 * monótono (performance.now): la hora de pared puede saltar.
 */
export function createTvKeyReader(
  now: () => number = () => performance.now(),
): (event: TvKeyLike) => TvKeyDecision {
  let typedAt = Number.NEGATIVE_INFINITY;
  const typing = (): boolean => {
    const elapsed = now() - typedAt;
    return elapsed >= 0 && elapsed < TYPING_PAUSE_MS;
  };
  const text = (): TvKeyDecision => {
    typedAt = now();
    return { kind: 'swallow' };
  };

  return (event) => {
    const command = event.ctrlKey || event.metaKey;
    if (command && !event.altKey && (event.code === 'KeyK' || event.key.toLowerCase() === 'k')) {
      // Lo que se teclee justo después es texto de la búsqueda.
      typedAt = now();
      return { kind: 'search' };
    }
    if (command || event.altKey) return { kind: 'ignore' };
    if (event.editable) {
      const action = keyboardActionFor(event.code, event.key);
      const exits = event.key === 'Escape' || event.key === 'Tab';
      return exits && action ? { kind: 'action', action } : { kind: 'ignore' };
    }

    const printable = event.key.length === 1;
    const action = keyboardActionFor(event.code, event.key);
    // Retroceso y Enter, dentro de una ráfaga, también son del texto.
    const textual = printable || event.key === 'Backspace' || event.key === 'Enter';
    if (textual && typing()) return text();

    if (printable && event.key !== ' ') {
      // Una letra de atajo, sola y sin Mayúsculas, es su botón; cualquier otra
      // tecla que escribe empieza un texto.
      const shortcut = action && !event.shiftKey && /^Key[A-Z]$/.test(event.code) ? action : null;
      if (!shortcut) return text();
      if (event.repeat) return { kind: 'swallow' };
      return { kind: 'action', action: shortcut };
    }

    if (!action) return { kind: 'ignore' };
    // Los BOTONES son de flanco también en teclado (el mando lo es por
    // construcción): mantener Enter no es una cadena de select(). Las
    // direcciones sí repiten, marcadas como eco (scroll instantáneo).
    if (event.repeat) {
      return action.type === 'button'
        ? { kind: 'swallow' }
        : { kind: 'action', action: { ...action, repeat: true } };
    }
    return { kind: 'action', action };
  };
}
