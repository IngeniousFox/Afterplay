import type { ExecutableCheck } from '../../shared/types';

// UN ACCESO DIRECTO NO ES UN EJECUTABLE (ALT-24).
//
// El vigilante reconoce un juego por la ruta del proceso que arranca, y un
// `.lnk` nunca es un proceso: es un fichero de Windows que apunta a otro. Un
// juego guardado con la ruta de su acceso directo no se detectaba jamás, y si
// el `.exe` de destino era el de otro juego de la biblioteca, el tiempo se
// apuntaba a ESE otro juego.
//
// Así que cuando la ruta escrita (o elegida) es un acceso directo se lee su
// destino y se usa ese: si es un `.exe`, sustituye a la ruta del `.lnk`; si no
// se puede leer, o apunta a otra cosa (una carpeta, una web, un .bat), la ruta
// no se acepta. Solo en Windows: en otro sistema un `.lnk` no es un acceso
// directo y la ruta pasa tal cual.

export type ShortcutReader = (path: string) => { target: string };

export const checkExecutablePath = (
  rawPath: string,
  { platform, readShortcutLink }: { platform: NodeJS.Platform; readShortcutLink: ShortcutReader },
): ExecutableCheck => {
  const path = rawPath.trim();
  if (platform !== 'win32' || !/\.lnk$/i.test(path)) return { kind: 'ok' };
  let target: string;
  try {
    target = readShortcutLink(path).target.trim();
  } catch {
    return { kind: 'shortcut-unreadable' };
  }
  if (target === '') return { kind: 'shortcut-unreadable' };
  if (!/\.exe$/i.test(target)) return { kind: 'shortcut-not-executable', target };
  return { kind: 'shortcut', target };
};
