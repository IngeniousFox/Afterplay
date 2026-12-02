import { dirname } from 'node:path';

// DÓNDE ABRE «BROWSE» (REC-H9). El selector de Windows abría en Descargas, sin
// recordar nada: había que navegar hasta la carpeta del juego cada vez. Ahora
// abre, por este orden, en:
//   1. la carpeta del juego, si se sabe (su instalación o su ejecutable);
//   2. la última carpeta de la que se eligió esa clase de fichero en este PC;
//   3. una carpeta de juegos con sentido: la primera de «Game folders» y, si
//      no hay, la de Steam o Program Files que exista.
// Pura: lo que existe en el disco lo dice quien llama.

export type PickerKind = 'executable' | 'directory';

export type PickerStartInput = {
  /** Lo que se sabe del juego: su carpeta de instalación o su ejecutable. */
  hint: string | null;
  /** La última carpeta de esta clase en este PC (config.json). */
  last: string | null;
  /** «Game folders» de Ajustes (las del escaneo). */
  scanFolders: readonly string[];
  /** Las de juegos de siempre, en orden de preferencia. */
  fallbacks: readonly string[];
  exists: (path: string) => boolean;
  isFile: (path: string) => boolean;
};

/** La carpeta en la que abre el selector, o undefined (la de Windows). */
export const pickerStartFolder = (input: PickerStartInput): string | undefined => {
  const candidates: string[] = [];
  if (input.hint) {
    candidates.push(input.isFile(input.hint) ? dirname(input.hint) : input.hint);
  }
  if (input.last) candidates.push(input.last);
  candidates.push(...input.scanFolders, ...input.fallbacks);
  return candidates.find((path) => path.trim() !== '' && input.exists(path));
};

/**
 * La carpeta que se recuerda tras elegir algo: la que lo contiene (la del
 * .exe; para una carpeta de instalación, la de juegos donde estaba).
 */
export const rememberedFolder = (picked: string): string => dirname(picked);

/** Las carpetas de juegos de siempre en Windows, si existen. */
export const windowsGameFallbacks = (env: NodeJS.ProcessEnv): string[] => {
  const x86 = env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)';
  const programFiles = env.ProgramFiles ?? 'C:\\Program Files';
  return [
    `${x86}\\Steam\\steamapps\\common`,
    `${programFiles}\\Steam\\steamapps\\common`,
    `${programFiles}\\Epic Games`,
    `${x86}\\GOG Galaxy\\Games`,
    programFiles,
  ];
};
