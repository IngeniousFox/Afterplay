import { closeSync, openSync, realpathSync, statSync } from 'node:fs';
import { posix, win32 } from 'node:path';
import type { WatchTarget } from '../db/v2/queries/sessions';
import type { ExecutablePaths } from './processPaths';

// LA DECISIÓN de la Fase 2 del barrido (watcher.ts, scan): ¿cuál de los
// procesos candidatos —los que se llaman como el .exe de un objetivo— es de
// verdad ese objetivo? Separada del watcher y de la lectura de procesos para
// poder probarla sin lanzar nada.

// Un objetivo vigilado (juego o emulador) que está corriendo AHORA, con el pid
// que lo demuestra. Es la "foto actual" que el watcher compara con `active`.
// `startedAtMs` es cuándo nació el proceso más antiguo de los que lo
// demuestran (el .exe vinculado o lo que lanzó, processFollow.ts), o null si no
// se sabe: con ella se fecha el inicio de una sesión nueva (H-008).
// `processCreatedAtMs` es cuándo nació el propio `pid` (null = no se sabe): la
// pareja pid + nacimiento identifica una ejecución concreta del juego
// (sessionHandoff.ts).
export type RunningTarget = {
  pid: number;
  target: WatchTarget;
  startedAtMs?: number | null;
  processCreatedAtMs?: number | null;
};

/**
 * One process, one thing (EMU-H3). If the same pid is claimed by a game and by
 * an emulator (the same .exe registered as both), only the game keeps it: the
 * time is already the game's, and a second, pending emulator session for the
 * same minutes would count them twice. Between two of the same kind, the first
 * in the targets' order (the oldest registered) wins, as before.
 */
export const onePerProcess = (
  running: ReadonlyMap<string, RunningTarget>,
): Map<string, RunningTarget> => {
  const owner = new Map<number, string>();
  for (const [key, info] of running) {
    const current = owner.get(info.pid);
    if (current === undefined) {
      owner.set(info.pid, key);
      continue;
    }
    const held = running.get(current);
    if (held?.target.kind === 'emulator' && info.target.kind === 'game') owner.set(info.pid, key);
  }
  const kept = new Map<string, RunningTarget>();
  for (const [key, info] of running) {
    if (owner.get(info.pid) === key) kept.set(key, info);
  }
  return kept;
};

export type Candidate = { pid: number; target: WatchTarget };

// HOW PATHS ARE COMPARED ON THIS PC. 'windows' (Windows, and every system but
// Linux, as it always was): no case, either slash. 'posix' (Linux): exactly as
// written, because a Linux disk tells "Game" from "game", with forward
// slashes. Every rule below that compares or splits paths takes the style, so
// the Linux one is tested on any machine.
export type PathStyle = 'windows' | 'posix';
export const HOST_PATH_STYLE: PathStyle = process.platform === 'linux' ? 'posix' : 'windows';

// La ruta de un ejecutable en la forma en que se comparan: sin el prefijo de
// ruta larga (\\?\), con barras invertidas, sin "." ni ".." ni separadores
// repetidos, y en minúsculas — el sistema de archivos de Windows no distingue
// mayúsculas, y WatchTarget.exePath ya viene en minúsculas.
// Linux ('posix'): without "." or ".." or repeated or trailing slashes, and
// with its case untouched.
export const normalizeExePathFor = (path: string, style: PathStyle): string => {
  if (style === 'posix') {
    const text = posix.normalize(path.trim());
    return text.length > 1 ? text.replace(/\/+$/, '') : text;
  }
  let text = path.trim().replace(/\//g, '\\');
  if (/^\\\\\?\\unc\\/i.test(text)) text = `\\\\${text.slice('\\\\?\\UNC\\'.length)}`;
  else if (/^\\(\\\?|\?\?)\\/.test(text)) text = text.slice(4);
  return win32.normalize(text).toLowerCase();
};

export const normalizeExePath = (path: string): string =>
  normalizeExePathFor(path, HOST_PATH_STYLE);

// ¿Parece un nombre corto 8.3 ("LANTER~1.EXE")? Un programa lanzado por su
// ruta corta sale en la lista del sistema con ese nombre, no con el largo
// (H-012), y la Fase 1 por nombre no lo vería nunca.
export const isShortExeName = (name: string): boolean => /~\d+(\.[^.\\]*)?$/.test(name);

// La ruta larga de una que lleva algún tramo 8.3 ("C:\Juegos\LANTER~1\...");
// cualquier otra, tal cual. Hace falta para decidir si un proceso corre DESDE
// una carpeta, que se compara por texto con la ruta larga configurada. Windows
// la da con GetFinalPathNameByHandle (fs.realpathSync.native); si no se puede
// (no existe, sin permiso), se queda la que había.
export const expandShortPath = (path: string): string => {
  if (!path.includes('~')) return path;
  try {
    return realpathSync.native(path);
  } catch {
    return path;
  }
};

// QUÉ FICHERO es una ruta, sin mirar cómo se escribe: volumen + índice de
// fichero (en Windows, `dev` es el número de serie del volumen e `ino` el
// índice del fichero en él; bigint porque ese índice no cabe en un number).
// Es lo que hace casar una unidad `subst`, un nombre corto 8.3 o una ruta que
// pasa por una unión (junction) con la ruta configurada. null si no se puede
// saber (no existe, sin permiso) o si el sistema no da índice (ino 0).
export type FileIdentity = (path: string) => string | null;

export const readFileIdentity: FileIdentity = (path) => {
  try {
    const stats = statSync(path, { bigint: true });
    if (stats.ino === 0n) return null;
    return `${stats.dev}:${stats.ino}`;
  } catch {
    return null;
  }
};

// Con memoria, para UN barrido: el mismo fichero (la ruta configurada de un
// objetivo, la de un proceso) no se consulta dos veces en el mismo ciclo. Un
// barrido nuevo trae memoria nueva: un .exe reinstalado cambia de índice.
export const makeFileIdentity = (
  read: FileIdentity = readFileIdentity,
  style: PathStyle = HOST_PATH_STYLE,
): FileIdentity => {
  const seen = new Map<string, string | null>();
  return (path) => {
    const key = normalizeExePathFor(path, style);
    if (!seen.has(key)) seen.set(key, read(path));
    return seen.get(key) ?? null;
  };
};

// ¿Es este fichero el ejecutable de un proceso vivo AHORA? Windows bloquea
// contra escritura el archivo de imagen de todo proceso vivo, así que abrirlo
// en lectura+escritura falla con EBUSY mientras corre y funciona en cuanto
// muere. Solo EBUSY cuenta como "corriendo": un EACCES/EPERM es un problema
// de permisos de la carpeta (ej. Program Files sin elevar), no una señal de
// ejecución, y tratarlo como tal daría falsos positivos permanentes.
//
// Linux says the same of a native program with ETXTBSY ("text file busy"):
// some process of any user is running that very file. Windows never answers
// ETXTBSY, so nothing changes there. (A Windows game under Wine is read, not
// executed, by the kernel: it never looks busy.)
export const isExecutableBusy = (exePath: string): boolean => {
  try {
    closeSync(openSync(exePath, 'r+'));
    return false;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    return code === 'EBUSY' || code === 'ETXTBSY';
  }
};

export type MatchDeps = {
  fileIdentity: FileIdentity;
  isExecutableBusy: (exePath: string) => boolean;
  /** How paths compare (default: this PC's). */
  style?: PathStyle;
};

// ¿Es `processPath` (la ruta del ejecutable de un proceso) el fichero que el
// objetivo tiene configurado? Primero por texto normalizado, que resuelve casi
// todo sin tocar el disco; si el texto difiere, por identidad del fichero. Un
// .exe con el mismo nombre en otra carpeta es otro fichero: no casa nunca.
export const isSameExecutable = (
  processPath: string,
  targetPath: string,
  fileIdentity: FileIdentity,
  style: PathStyle = HOST_PATH_STYLE,
): boolean => {
  if (normalizeExePathFor(processPath, style) === normalizeExePathFor(targetPath, style)) {
    return true;
  }
  const targetId = fileIdentity(targetPath);
  return targetId !== null && fileIdentity(processPath) === targetId;
};

// La Fase 2 entera. `paths` es la ruta del ejecutable de cada pid candidato
// (null = no se pudo leer). Devuelve qué objetivos están corriendo, por clave.
export const matchCandidates = (
  candidates: readonly Candidate[],
  paths: ExecutablePaths,
  deps: MatchDeps,
): Map<string, RunningTarget> => {
  const running = new Map<string, RunningTarget>();
  for (const { pid, target } of candidates) {
    // Ya confirmado por otro proceso con el mismo nombre.
    if (running.has(target.key)) continue;

    const processPath = paths.get(pid) ?? null;

    // Camino NORMAL: la ruta se pudo leer — ella decide, en exclusiva. Si no es
    // el fichero configurado, es otro programa con el mismo nombre de exe y se
    // descarta; la Fase 2b de abajo ni se consulta en este caso.
    if (processPath !== null) {
      if (isSameExecutable(processPath, target.exePath, deps.fileIdentity, deps.style)) {
        running.set(target.key, { pid, target });
      }
      continue;
    }

    // Fase 2b — comprobación EXCEPCIONAL, solo al no poder leer la ruta (juegos
    // con anti-cheat que bloquean la introspección vía WMI —caso real:
    // Neverness to Everness—, un proceso elevado, un pid que murió entre la
    // Fase 1 y la 2): si EL ARCHIVO CONCRETO configurado está bloqueado ahora
    // mismo (habiendo además un proceso vivo con su mismo nombre), es este
    // juego. Un "game.exe" ajeno corriendo desde otra carpeta no bloquea
    // nuestro archivo — la protección contra nombres duplicados se mantiene.
    if (deps.isExecutableBusy(target.exePath)) {
      running.set(target.key, { pid, target });
    }
  }
  return running;
};
