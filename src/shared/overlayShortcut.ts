// EL ATAJO GLOBAL DEL OVERLAY (Ajustes › General). Puro: lo usan la pantalla
// de Ajustes, que lo explica al grabarlo, y el main, que no guarda uno malo.
//
// Es un atajo de TODO Windows mientras hay un juego en marcha: lo que se elija
// deja de llegar a cualquier otro programa. Por eso tiene que llevar Ctrl, Alt
// o Win (con o sin Shift):
//   · Shift solo no vale (AJU-H1, AJU-H8): Shift + A es una A mayúscula y
//     Shift + Space un espacio; el overlay saltaría en mitad de un chat.
//   · Una tecla sola tampoco, F1…F24 incluidas: F1 es la ayuda, F5 recargar,
//     F11 pantalla completa, y dejarían de llegar a cualquier programa.
//   · Ni los atajos de Windows (AJU-H8): Alt + F4 cierra la ventana, Alt +
//     Space abre su menú, y Win con una sola tecla es de Windows (Win + L
//     bloquea el PC, Win + G abre la Game Bar, Win + D el escritorio…).
//     Ctrl + Alt + Del, Alt + Tab y Ctrl + Esc no se pueden ni escribir aquí:
//     Supr, Tab y Esc no son teclas de atajo.
//
// El formato es el accelerator de Electron: «CommandOrControl+Shift+Space».

const REAL_MODIFIERS = new Set(['CommandOrControl', 'Control', 'Ctrl', 'Alt', 'Super', 'Meta']);
const ALL_MODIFIERS = new Set([...REAL_MODIFIERS, 'Shift']);
const KEY = /^([A-Z0-9]|Space|F([1-9]|1[0-9]|2[0-4]))$/;

const NEEDED = 'Use Ctrl, Alt or Win with a letter, a number, Space or F1 to F24.';

// Windows' own combos that must keep working while a game runs, with what
// they do, for the sentence that refuses them.
const WINDOWS_COMBOS: Record<string, string> = {
  'Alt+F4': 'closes the window in front',
  'Alt+Space': 'opens the window menu',
  'Alt+Shift+F4': 'closes the window in front',
};

const WIN_KEY_ACTIONS: Record<string, string> = {
  L: 'locks the PC',
  D: 'shows the desktop',
  G: 'opens the Xbox Game Bar',
  E: 'opens File Explorer',
  R: 'opens Run',
  I: 'opens Windows Settings',
  S: 'opens search',
  V: 'opens the clipboard history',
  Space: 'switches the keyboard language',
};

const canonical = (modifiers: readonly string[], key: string): string => {
  const order = ['Ctrl', 'Alt', 'Win', 'Shift'];
  const names = modifiers.map((part) =>
    part === 'CommandOrControl' || part === 'Control'
      ? 'Ctrl'
      : part === 'Super' || part === 'Meta'
        ? 'Win'
        : part,
  );
  return [...names.sort((a, b) => order.indexOf(a) - order.indexOf(b)), key].join('+');
};

/**
 * Por qué no vale este atajo, en una frase para enseñar al lado del botón (qué
 * pasa y qué hace falta, AJU-H7), o null si vale.
 */
export const overlayShortcutProblem = (accelerator: string): string | null => {
  const parts = accelerator.split('+').filter((part) => part !== '');
  const key = parts.at(-1) ?? '';
  const modifiers = parts.slice(0, -1);
  if (!KEY.test(key) || modifiers.some((part) => !ALL_MODIFIERS.has(part))) {
    return `That key can't be part of a shortcut. ${NEEDED}`;
  }
  if (new Set(modifiers).size !== modifiers.length) {
    return `That key can't be part of a shortcut. ${NEEDED}`;
  }
  const combo = canonical(modifiers, key);
  const names = combo.split('+').slice(0, -1);
  if (WINDOWS_COMBOS[combo]) {
    return `That's a Windows shortcut (it ${WINDOWS_COMBOS[combo]}), so it has to keep working. ${NEEDED}`;
  }
  if (names.includes('Win') && !names.includes('Ctrl') && !names.includes('Alt')) {
    const action = WIN_KEY_ACTIONS[key];
    return `Windows keeps Win with a single key for itself${action ? ` (this one ${action})` : ''}. Add Ctrl or Alt to it.`;
  }
  if (modifiers.some((part) => REAL_MODIFIERS.has(part))) return null;
  if (modifiers.length === 0) {
    return 'A key on its own would stop working everywhere while you play. Add Ctrl, Alt or Win.';
  }
  return 'Shift alone is typing (a capital letter, a space or a symbol), so the overlay would open while you write. Add Ctrl, Alt or Win.';
};

/** What the recorder says while it waits, so a key that did nothing is explained. */
export const SHORTCUT_RECORDING_HINT = `${NEEDED} Esc cancels.`;

/** «Ctrl + Shift + Space», como se lee en pantalla. */
export const humanizeShortcut = (accelerator: string): string =>
  accelerator
    .replaceAll('CommandOrControl', 'Ctrl')
    .replaceAll('Super', 'Win')
    .replaceAll('+', ' + ');
