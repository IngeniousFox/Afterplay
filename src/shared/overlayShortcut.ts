// EL ATAJO GLOBAL DEL OVERLAY (Ajustes › General). Puro: lo usan la pantalla
// de Ajustes, que lo explica al grabarlo, y el main, que no guarda uno malo.
//
// Es un atajo de TODO Windows mientras hay un juego en marcha: lo que se elija
// deja de llegar a cualquier otro programa. Por eso tiene que llevar un
// modificador de verdad (Ctrl, Alt o Win, con o sin Shift) o ser una tecla de
// función (F1…F24, sola o con modificadores). Shift solo no vale (AJU-H1):
// Shift + A es escribir una A mayúscula, y el overlay saltaría en mitad de un
// chat o de un documento.
//
// El formato es el accelerator de Electron: «CommandOrControl+Shift+Space».

const REAL_MODIFIERS = new Set(['CommandOrControl', 'Control', 'Ctrl', 'Alt', 'Super', 'Meta']);
const ALL_MODIFIERS = new Set([...REAL_MODIFIERS, 'Shift']);
const FUNCTION_KEY = /^F([1-9]|1[0-9]|2[0-4])$/;
const KEY = /^([A-Z0-9]|Space|F([1-9]|1[0-9]|2[0-4]))$/;

/**
 * Por qué no vale este atajo, en una frase para enseñar al lado del botón, o
 * null si vale.
 */
export const overlayShortcutProblem = (accelerator: string): string | null => {
  const parts = accelerator.split('+').filter((part) => part !== '');
  const key = parts.at(-1) ?? '';
  const modifiers = parts.slice(0, -1);
  if (!KEY.test(key) || modifiers.some((part) => !ALL_MODIFIERS.has(part))) {
    return 'That key cannot be a shortcut. Use a letter, a number, Space or F1 to F24.';
  }
  if (new Set(modifiers).size !== modifiers.length) {
    return 'That key cannot be a shortcut. Use a letter, a number, Space or F1 to F24.';
  }
  if (FUNCTION_KEY.test(key)) return null;
  if (modifiers.some((part) => REAL_MODIFIERS.has(part))) return null;
  if (modifiers.length === 0) {
    return 'A key on its own would stop working everywhere while you play. Add Ctrl, Alt or Win.';
  }
  return 'Shift alone is typing (a capital letter or a symbol), so the overlay would open while you write. Add Ctrl, Alt or Win.';
};

/** «Ctrl + Shift + Space», como se lee en pantalla. */
export const humanizeShortcut = (accelerator: string): string =>
  accelerator
    .replaceAll('CommandOrControl', 'Ctrl')
    .replaceAll('Super', 'Win')
    .replaceAll('+', ' + ');
