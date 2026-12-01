import type { FolderRef } from './folders';
import type { ScannedFolder } from './contracts';

// LO QUE LA PANTALLA DE ESCANEO NO PUEDE CALLARSE. Puro: entra la caché y el
// último listado de las raíces (scan/watcher.ts), sale lo que falta por decir.

/**
 * Las carpetas que están en disco pero aún no se han mirado por dentro ni se
 * han buscado en el catálogo (ESC-H2). Antes no salían en ningún sitio hasta
 * que el vigilante llegaba a ellas, y con más de 300 no llegaba nunca. Salen
 * como «pendientes»: el nombre y la ruta se saben ya, el resto todavía no.
 */
export const pendingFolders = (
  listed: readonly FolderRef[],
  isCached: (path: string) => boolean,
): ScannedFolder[] =>
  listed
    .filter((ref) => !isCached(ref.path))
    .map((ref) => ({ ...ref, sizeBytes: 0, executablePath: null, executableCandidates: [] }));

/**
 * De cuándo es lo que se enseña: la carpeta mirada más recientemente o, si es
 * más nuevo, el último listado de las raíces que se pudo leer. Sin lo segundo,
 * una raíz SIN subcarpetas no tenía fecha nunca y la pantalla seguía con la
 * bienvenida en vez de decir «No subfolders found there…» (ESC-H1). Un listado
 * en el que no se pudo leer ninguna raíz no cuenta: no se miró nada.
 */
export const reportScannedAt = (
  lastFolderScanAt: string | null,
  listing: { at: string; roots: readonly string[]; unreadableRoots: readonly string[] } | null,
): string | null => {
  const listedAt =
    listing && listing.roots.length > listing.unreadableRoots.length ? listing.at : null;
  if (lastFolderScanAt === null) return listedAt;
  if (listedAt === null) return lastFolderScanAt;
  return listedAt > lastFolderScanAt ? listedAt : lastFolderScanAt;
};
