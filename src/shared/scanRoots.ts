// LAS RAÍCES DEL ESCANEO DE CARPETAS que no son «mi carpeta de juegos» (ESC-H5).
// Puro: lo usan el main (qué subcarpetas se proponen) y el renderer (el aviso al
// añadir la raíz de un disco).
//
// Señalar `C:\` (o `D:\`) como carpeta de juegos proponía `Windows`, `Program
// Files`, `Users`… como juegos, con `explorer.exe` de ejecutable. En la raíz de
// un disco esas carpetas son del sistema, nunca un juego: se saltan.

/** «C:\», «d:/», «E:»: la raíz de una unidad de Windows. */
export const isDriveRoot = (path: string): boolean => /^[a-z]:[\\/]?$/i.test(path.trim());

// Las carpetas de primer nivel que Windows (y sus instaladores) crea en la raíz
// de un disco. En minúsculas. Las que empiezan por `$` ($Recycle.Bin,
// $WinREAgent…) ya se saltan en cualquier raíz.
const DRIVE_ROOT_SYSTEM_FOLDERS = new Set([
  'windows',
  'windows.old',
  'program files',
  'program files (x86)',
  'programdata',
  'users',
  'documents and settings',
  'system volume information',
  'recovery',
  'perflogs',
  'inetpub',
  'msocache',
  'intel',
  'amd',
  'nvidia',
  'onedrivetemp',
  'config.msi',
  'boot',
  'efi',
  'drivers',
  'xboxgames',
]);

/** ¿Es `name`, colgando directamente de `root`, una carpeta del sistema? */
export const isSystemFolderAt = (root: string, name: string): boolean =>
  isDriveRoot(root) && DRIVE_ROOT_SYSTEM_FOLDERS.has(name.trim().toLowerCase());
