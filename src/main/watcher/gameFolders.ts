import { readdir } from 'node:fs/promises';
import { win32 } from 'node:path';
import { normalizeExePath } from './processMatch';

// LA CARPETA DE UN JUEGO y los .exe que hay dentro (H-003). Cuando el .exe
// vinculado es un lanzador que arranca el juego de verdad desde una subcarpeta
// y se cierra, lo que se sigue son los procesos de esa carpeta que él lanzó
// (processFollow.ts). Para que la Fase 1 siga siendo un barrido barato por
// nombre, hace falta saber de antemano CÓMO se llaman esos procesos: eso es
// este índice, nombre de .exe -> rutas, por carpeta.

// ── Qué carpeta es "la del juego" ─────────────────────────────────────────

// Cuántos niveles por encima del .exe vinculado puede quedar la carpeta de
// instalación para usarla en vez de la del propio .exe. El caso que la pide:
// "Juego\launcher\Launcher.exe" lanza "Juego\bin\Juego.exe". Más arriba ya no
// es la carpeta de UN juego, es una biblioteca.
const MAX_INSTALL_LEVELS_ABOVE_EXE = 2;

const segmentsBelowRoot = (folder: string): number => {
  const root = win32.parse(folder).root;
  return folder
    .slice(root.length)
    .split('\\')
    .filter((part) => part !== '').length;
};

const isInside = (path: string, folder: string): boolean =>
  path.startsWith(folder.endsWith('\\') ? folder : `${folder}\\`);

/**
 * La carpeta cuyos procesos pueden contar como el juego, normalizada
 * (minúsculas, barras invertidas, sin barra final), o null si no hay ninguna
 * segura.
 *
 * Por defecto, la del .exe vinculado. La de instalación (`game_installs`) solo
 * si CONTIENE al .exe, queda como mucho dos niveles por encima y no es una
 * raíz de unidad. Ninguna de las dos vale si dentro está el .exe vinculado de
 * OTRO juego fuera de la carpeta del propio .exe (una carpeta de instalación
 * puesta a "C:\Juegos" metería a todos los vecinos). La del .exe tampoco vale
 * si es la raíz de una unidad ("C:\Launcher.exe"): seguiría a todo el disco.
 */
export const gameFolderOf = (
  exePath: string,
  installDirectory: string | null | undefined,
  otherExePaths: readonly string[] = [],
): string | null => {
  const exeDir = win32.dirname(normalizeExePath(exePath));
  if (segmentsBelowRoot(exeDir) === 0) return null;
  const others = otherExePaths.map(normalizeExePath).filter((other) => !isInside(other, exeDir));

  if (installDirectory && installDirectory.trim() !== '') {
    const install = normalizeExePath(installDirectory).replace(/\\+$/, '');
    const installDepth = segmentsBelowRoot(install);
    if (
      installDepth > 0 &&
      (install === exeDir || isInside(exeDir, install)) &&
      segmentsBelowRoot(exeDir) - installDepth <= MAX_INSTALL_LEVELS_ABOVE_EXE &&
      !others.some((other) => isInside(other, install))
    ) {
      return install;
    }
  }
  return exeDir;
};

export const isInsideFolder = (path: string, folder: string): boolean =>
  isInside(normalizeExePath(path), folder);

// ── Nombres que nunca se siguen ───────────────────────────────────────────

// Ayudantes que viven en la carpeta de muchísimos juegos y no son el juego:
// informes de fallos, desinstaladores, instaladores de requisitos. Fuera por
// dos razones: un gestor de fallos que sobrevive al juego alargaría la sesión,
// y un nombre tan común (crashpad_handler.exe lo llevan los navegadores) haría
// que la Fase 2 consultara procesos ajenos.
const HELPER_NAME_PATTERNS: readonly RegExp[] = [
  /crash/,
  /^unins\d*\.exe$/,
  /^uninstall/,
  /^(vc_?redist|vcredist)/,
  /^dx(web)?setup\.exe$/,
  /^dotnet/,
  /^physx/,
  /^oalinst\.exe$/,
  /^ue\d?prereqsetup/,
  /^ueprereqsetup/,
  /^easyanticheat_(eos_)?setup\.exe$/,
];

export const isHelperExeName = (name: string): boolean =>
  HELPER_NAME_PATTERNS.some((pattern) => pattern.test(name));

// ── El índice ─────────────────────────────────────────────────────────────

/** Nombre del .exe en minúsculas -> rutas normalizadas donde aparece. */
export type FolderExes = ReadonlyMap<string, readonly string[]>;

export type ScanLimits = {
  /** Niveles de subcarpetas bajo la del juego que se miran (0 = solo ella). */
  readonly maxDepth: number;
  /** Carpetas leídas como mucho, en total. */
  readonly maxDirectories: number;
  /** .exe apuntados como mucho. */
  readonly maxExecutables: number;
};

// Los topes del barrido de una carpeta. Un juego de verdad pone su .exe a uno
// o dos niveles ("bin\Win64\Juego.exe", "Engine\Binaries\Win64\..."), y los
// juegos grandes tienen miles de carpetas de datos más abajo que no llevan
// ningún .exe: con cuatro niveles, 2000 carpetas y 300 .exe se cubre lo
// primero sin recorrer lo segundo. Se lee en anchura, así que al tocar un
// tope lo que se pierde es lo más profundo.
export const DEFAULT_SCAN_LIMITS: ScanLimits = {
  maxDepth: 4,
  maxDirectories: 2000,
  maxExecutables: 300,
};

/**
 * Los .exe de una carpeta, en anchura y con topes. No sigue enlaces
 * simbólicos ni uniones (un bucle, o salir de la carpeta), ignora lo que no
 * puede leer y nunca lanza: una carpeta que no existe da un índice vacío.
 */
export const scanFolderExes = async (
  folder: string,
  limits: ScanLimits = DEFAULT_SCAN_LIMITS,
): Promise<FolderExes> => {
  const found = new Map<string, string[]>();
  let executables = 0;
  let directories = 0;
  let level: string[] = [folder];
  for (let depth = 0; depth <= limits.maxDepth && level.length > 0; depth += 1) {
    const next: string[] = [];
    for (const dir of level) {
      if (directories >= limits.maxDirectories || executables >= limits.maxExecutables) {
        return found;
      }
      directories += 1;
      let entries;
      try {
        entries = await readdir(dir, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const entry of entries) {
        if (entry.isSymbolicLink()) continue;
        const full = win32.join(dir, entry.name);
        if (entry.isDirectory()) {
          next.push(full);
          continue;
        }
        if (!entry.isFile()) continue;
        const name = entry.name.toLowerCase();
        if (!name.endsWith('.exe') || isHelperExeName(name)) continue;
        const list = found.get(name) ?? [];
        list.push(normalizeExePath(full));
        found.set(name, list);
        executables += 1;
        if (executables >= limits.maxExecutables) return found;
      }
    }
    level = next;
  }
  return found;
};

export interface FolderIndex {
  /**
   * Los .exe de la carpeta tal y como se conocen AHORA, sin esperar a nada:
   * null si todavía no se ha leído nunca. Pedirla programa su lectura (o la
   * relectura, si la que hay ha caducado) en segundo plano.
   */
  get(folder: string): FolderExes | null;
  /** Que se relea pronto: el .exe vinculado acaba de aparecer en marcha. */
  touch(folder: string): void;
}

// Cuánto vale una lectura. Una actualización del juego puede traer un .exe
// nuevo, pero eso no pasa a mitad de una tarde; y en cuanto el .exe vinculado
// se ve arrancar, la carpeta se relee si su lectura tiene más de un minuto
// (touch): es justo el momento en que el lanzador va a abrir otra cosa.
const FOLDER_TTL_MS = 30 * 60_000;
const TOUCH_REFRESH_AFTER_MS = 60_000;

type Entry = { exes: FolderExes | null; readAt: number; reading: boolean };

/**
 * El índice de verdad: lee en segundo plano, una carpeta cada vez (con cien
 * juegos vigilados, el primer ciclo no lanza cien barridos de disco a la vez),
 * y nunca bloquea el ciclo del watcher.
 */
export class BackgroundFolderIndex implements FolderIndex {
  private readonly entries = new Map<string, Entry>();
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly scan: (folder: string) => Promise<FolderExes> = scanFolderExes,
    private readonly now: () => number = Date.now,
  ) {}

  get(folder: string): FolderExes | null {
    const entry = this.entries.get(folder);
    if (!entry || this.now() - entry.readAt > FOLDER_TTL_MS) this.refresh(folder);
    return entry?.exes ?? null;
  }

  touch(folder: string): void {
    const entry = this.entries.get(folder);
    if (!entry || this.now() - entry.readAt > TOUCH_REFRESH_AFTER_MS) this.refresh(folder);
  }

  /** Para los tests: espera a que acaben las lecturas pendientes. */
  idle(): Promise<void> {
    return this.queue;
  }

  private refresh(folder: string): void {
    const entry = this.entries.get(folder) ?? { exes: null, readAt: 0, reading: false };
    if (entry.reading) return;
    entry.reading = true;
    this.entries.set(folder, entry);
    this.queue = this.queue.then(async () => {
      try {
        entry.exes = await this.scan(folder);
      } catch {
        entry.exes ??= new Map();
      } finally {
        entry.readAt = this.now();
        entry.reading = false;
      }
    });
  }
}
