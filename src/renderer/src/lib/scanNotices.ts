import { isDriveRoot } from '../../../shared/scanRoots';

// LO QUE EL ESCANEO DE CARPETAS DICE EN VOZ ALTA (Add game › Scan your folders).
// Puro: el texto; quien lo usa decide dónde sale.

const listAnd = (items: readonly string[]): string =>
  items.length < 2
    ? (items[0] ?? '')
    : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

/**
 * ESC-H3: el escaneo vincula a su carpeta un juego de la biblioteca que no
 * tenía instalación en este PC. Es a propósito (§11.2), pero se dice cuáles.
 */
export const linkedNotice = (titles: readonly string[]): string | null => {
  if (titles.length === 0) return null;
  const shown = titles.slice(0, 3);
  const rest = titles.length - shown.length;
  const names = rest > 0 ? `${shown.join(', ')} and ${rest} more` : listAnd(shown);
  return titles.length === 1
    ? `Linked ${names} to its folder on this PC. Play now launches it from there.`
    : `Linked ${names} to their folders on this PC. Play now launches them from there.`;
};

/** ESC-H6: una raíz que no se pudo leer en el último vistazo. */
export const unreadableRootsProblem = (roots: readonly string[]): string | null => {
  if (roots.length === 0) return null;
  const them = listAnd(roots);
  return roots.length === 1
    ? `${them} couldn’t be read (is the drive connected?). What was found there before is kept.`
    : `${them} couldn’t be read (are the drives connected?). What was found there before is kept.`;
};

/**
 * ESC-H2: carpetas que están en disco pero que el vigilante aún no ha mirado
 * por dentro ni buscado en el catálogo. No son «sin match»: todavía no se sabe.
 */
export const pendingNotice = (count: number): string | null =>
  count === 0
    ? null
    : count === 1
      ? 'Still looking at 1 folder. It shows up above once it’s been checked.'
      : `Still looking at ${count} folders. They show up above once they’ve been checked.`;

/** ESC-H5: se acaba de añadir la raíz de un disco. */
export const driveRootWarning = (added: readonly string[]): string | null => {
  const roots = added.filter(isDriveRoot);
  if (roots.length === 0) return null;
  return `${listAnd(roots)} ${roots.length === 1 ? 'is a whole drive' : 'are whole drives'}. Windows, Program Files, Users and other system folders are skipped; for a cleaner list, choose the folder that holds your games.`;
};
