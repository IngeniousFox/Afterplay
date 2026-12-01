import type { ExecutableCheck } from '../../../shared/types';

// Las palabras de la comprobación de la ruta del ejecutable (ALT-24), puras.
// El hook que pregunta al main vive en hooks/executableCheck.ts.

/** Una ruta que puede ser un acceso directo de Windows. */
export const looksLikeShortcut = (path: string): boolean => /\.lnk$/i.test(path.trim());

/** Lo que se dice junto al campo cuando la ruta no vale; null si vale o no se sabe aún. */
export const executableCheckProblem = (check: ExecutableCheck | undefined): string | null => {
  if (check === undefined) return null;
  if (check.kind === 'shortcut-unreadable') {
    return 'This is a Windows shortcut and Afterplay can’t read where it points. Choose the game’s .exe instead.';
  }
  if (check.kind === 'shortcut-not-executable') {
    return `This shortcut opens ${check.target}, which isn’t an .exe. Choose the game’s .exe instead.`;
  }
  if (check.kind === 'shortcut-target-missing') {
    return `This shortcut opens ${check.target}, which isn’t on this PC any more. Choose the game’s .exe instead.`;
  }
  return null;
};

/**
 * Lo que se dice (sin bloquear) de una ruta que ahora mismo no existe: el juego
 * puede estar en un disco desenchufado y se tiene que poder guardar igual.
 */
export const executableCheckWarning = (check: ExecutableCheck | undefined): string | null =>
  check?.kind === 'missing'
    ? 'Afterplay can’t find this file right now. If the game is on a drive that isn’t connected, you can still save it — Play works once the drive is back.'
    : null;

/** Lo que se dice tras cambiar un acceso directo por su destino. */
export const shortcutReplacedNote = (shortcut: string): string => {
  const name = shortcut.slice(Math.max(shortcut.lastIndexOf('\\'), shortcut.lastIndexOf('/')) + 1);
  return `${name} is a shortcut, so the game it opens is used instead — Afterplay can only recognize the .exe.`;
};
