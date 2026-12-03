import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { applyLudusaviConfig } from './config';
import type { RestorePlanFile } from './contracts';
import {
  listVersions,
  MAPPING_FILE,
  readMapping,
  removeBackupsFromMapping,
  type BackupVersion,
} from './mapping';
import { hasSteamIdPattern, toSlashes } from './paths';
import { SavesUserError } from './userMessage';
import {
  ensureLudusaviReady,
  ensureSavesDirs,
  getBackupDir,
  getRestoreWorkspaceDir,
  runLudusavi,
} from './run';
import type {
  LudusaviCustomGame,
  LudusaviFindOutput,
  LudusaviGameEntry,
  LudusaviOperationOutput,
  LudusaviRedirect,
} from './types';

// Operaciones de alto nivel sobre ludusavi. Todo lo de aquí es local: subir
// y bajar de R2 vive en r2.ts, y quién decide cuándo hacer cada cosa, en
// ipc/saves.ts. La separación importa porque la mitad local funciona sin
// credenciales de nube (escanear, detectar, ver qué hay) y la nube sin
// binario no funciona en absoluto.

const ESCANEO_TIMEOUT_MS = 15 * 60 * 1000;

// Los archivos de un juego en la salida de un backup/preview, ya
// normalizados y sin los que ludusavi marcó como ignorados.
const entryFiles = (entry: LudusaviGameEntry): { path: string; bytes: number }[] =>
  Object.entries(entry.files ?? {})
    .filter(([, file]) => !file.ignored)
    .map(([path, file]) => ({ path: toSlashes(path), bytes: file.bytes ?? 0 }));

const entryRegistryKeys = (entry: LudusaviGameEntry): string[] =>
  Object.entries(entry.registry ?? {})
    .filter(([, value]) => !value.ignored)
    .map(([key]) => key);

// Files the engine could not read (PAR-H2): another program holding the file
// open, a permission refused. The engine still answers with exit code 0 and the
// game as "processed", and a backup without that file is not the backup the
// person thinks they have.
const entryFailedFiles = (entry: LudusaviGameEntry): FailedSaveFile[] =>
  Object.entries(entry.files ?? {})
    .filter(([, file]) => !file.ignored && (file.failed === true || Boolean(file.error)))
    .map(([path, file]) => ({ path: toSlashes(path), message: file.error?.message ?? '' }));

export type FailedSaveFile = { path: string; message: string };

export type ScannedGame = {
  // Nombre con el que ludusavi conoce el juego. Es la clave de todo lo
  // demás: se guarda en la BD para no re-emparejar por título en cada
  // operación (§7.1).
  ludusaviName: string;
  files: { path: string; bytes: number }[];
  registryKeys: string[];
  totalBytes: number;
  // Partida atada a la cuenta de Steam (§11.1): entre dos PCs con la misma
  // cuenta va; entre cuentas distintas, no. Solo se puede avisar.
  steamIdInPath: boolean;
  // Files that are part of the save but could not be read in this run.
  failedFiles: FailedSaveFile[];
};

const toScannedGame = (name: string, entry: LudusaviGameEntry): ScannedGame => {
  const files = entryFiles(entry);
  return {
    ludusaviName: name,
    failedFiles: entryFailedFiles(entry),
    files,
    registryKeys: entryRegistryKeys(entry),
    totalBytes: files.reduce((total, file) => total + file.bytes, 0),
    steamIdInPath: files.some((file) => hasSteamIdPattern(file.path)),
  };
};

// Escaneo completo de la biblioteca: UNA sola invocación que compara todo lo
// instalado contra el manifest (§4.1 — 8,8s en la biblioteca real). No
// escribe nada: es un --preview.
export const scanLibrary = async (
  customGames: LudusaviCustomGame[] = [],
  winePrefix?: string,
): Promise<ScannedGame[]> => {
  await ensureLudusaviReady();

  const output = await runLudusavi<LudusaviOperationOutput>(
    ['backup', '--preview', '--api', '--force', '--no-cloud-sync', ...winePrefixArgs(winePrefix)],
    {
      timeoutMs: ESCANEO_TIMEOUT_MS,
      configure: () => applyLudusaviConfig({ customGames }),
      label: 'scanning your library',
    },
  );

  return (
    Object.entries(output.games ?? {})
      .filter(([, entry]) => entry.decision !== 'Ignored')
      .map(([name, entry]) => toScannedGame(name, entry))
      // Un juego "detectado" sin un solo archivo ni clave no aporta nada: es
      // ruido en la pantalla de resultados.
      .filter((game) => game.files.length > 0 || game.registryKeys.length > 0)
  );
};

/**
 * The library scan on Linux. The engine looks inside one prefix per run, and
 * every Windows game Afterplay starts has its own: one run without a prefix
 * (native games, Steam's own libraries) plus one per prefix, put together. A
 * game seen in several runs is kept as the run that found the most of it.
 */
export const scanLibraryAcross = async (
  customGames: LudusaviCustomGame[],
  winePrefixes: readonly string[],
  scan: typeof scanLibrary = scanLibrary,
): Promise<ScannedGame[]> => {
  const runs = [await scan(customGames)];
  for (const prefix of new Set(winePrefixes)) runs.push(await scan(customGames, prefix));
  return mergeScans(runs);
};

export const mergeScans = (runs: readonly ScannedGame[][]): ScannedGame[] => {
  const best = new Map<string, ScannedGame>();
  for (const game of runs.flat()) {
    const known = best.get(game.ludusaviName);
    const size = (entry: ScannedGame): number => entry.files.length + entry.registryKeys.length;
    if (!known || size(game) > size(known)) best.set(game.ludusaviName, game);
  }
  return [...best.values()];
};

// Empareja un título de Afterplay con el nombre que usa ludusavi. Se prueba
// primero exacto y luego --normalized (ignora mayúsculas, sufijos de edición
// y de año), que es lo que hizo que el emparejamiento fuera 11/11 en la
// prueba real (§4.2).
export const findLudusaviName = async (title: string): Promise<string | null> => {
  await ensureLudusaviReady();

  for (const args of [
    ['find', '--api', '--backup', title],
    ['find', '--api', '--backup', '--normalized', title],
  ]) {
    const output = await runLudusavi<LudusaviFindOutput>(args, {
      configure: () => applyLudusaviConfig(),
      label: `detecting ${title}`,
    }).catch(() => null);
    const [match] = Object.keys(output?.games ?? {});
    if (match) return match;
  }
  return null;
};

// On Linux a Windows game saves inside its Wine or Proton prefix, and the
// engine only looks there when told which one (lib/linuxPrefix.ts). Measured
// with the fake game: without it, 0 games found; with it, the save.
const winePrefixArgs = (winePrefix?: string): string[] =>
  winePrefix ? ['--wine-prefix', winePrefix] : [];

// Estado local de un juego concreto sin escribir nada: qué archivos tiene
// ahora mismo y si difieren del último backup. Es lo que alimenta el
// indicador de la ficha (§10.4) — barato y sin red.
export const previewGame = async (
  ludusaviName: string,
  customGames: LudusaviCustomGame[] = [],
  winePrefix?: string,
): Promise<{ game: ScannedGame | null; change: 'new' | 'different' | 'same' | 'none' }> => {
  await ensureLudusaviReady();

  const output = await runLudusavi<LudusaviOperationOutput>(
    [
      'backup',
      '--preview',
      '--api',
      '--force',
      '--no-cloud-sync',
      ...winePrefixArgs(winePrefix),
      ludusaviName,
    ],
    { configure: () => applyLudusaviConfig({ customGames }), label: `checking ${ludusaviName}` },
  );

  const entry = output.games?.[ludusaviName];
  if (!entry) return { game: null, change: 'none' };

  const changed = output.overall?.changedGames;
  const change = changed?.new
    ? 'new'
    : changed?.different
      ? 'different'
      : changed?.same
        ? 'same'
        : 'none';
  return { game: toScannedGame(ludusaviName, entry), change };
};

// Backup real de un juego. Escribe en la carpeta local; subirlo a R2 es otro
// paso (ipc/saves.ts), a propósito: si la nube falla, la copia local ya
// existe y el siguiente intento la sube.
export const backupGame = async (
  ludusaviName: string,
  customGames: LudusaviCustomGame[] = [],
  winePrefix?: string,
): Promise<ScannedGame | null> => {
  await ensureLudusaviReady();

  const output = await runLudusavi<LudusaviOperationOutput>(
    ['backup', '--api', '--force', '--no-cloud-sync', ...winePrefixArgs(winePrefix), ludusaviName],
    { configure: () => applyLudusaviConfig({ customGames }), label: `backing up ${ludusaviName}` },
  );

  const entry = output.games?.[ludusaviName];
  return entry ? toScannedGame(ludusaviName, entry) : null;
};

// La carpeta de un juego NO se llama como el juego: ludusavi sustituye por
// "_" cada carácter ilegal en rutas de Windows. Verificado con el binario:
// "Motor Town: Behind The Wheel" -> "Motor Town_ Behind The Wheel", y
// 'What? A "Game" <Test>' -> "What_ A _Game_ _Test_".
//
// Asumir nombre==carpeta fue un bug REAL y de los silenciosos: en juegos con
// dos puntos en el título, el backup se creaba perfectamente pero el espejo
// buscaba una carpeta inexistente, concluía "no hay versiones" y contestaba
// "nothing changed" con el bucket vacío — sin un solo error a la vista.
export const sanitizeLudusaviFolder = (ludusaviName: string): string =>
  ludusaviName.replace(/[<>:"/\\|?*]/g, '_');

// Carpeta local de un juego dentro del directorio de backups.
export const getGameBackupDir = (ludusaviName: string, baseDir = getBackupDir()): string =>
  join(baseDir, sanitizeLudusaviFolder(ludusaviName));

// Como getGameBackupDir, pero a prueba de que ludusavi cambie su esquema de
// sustitución en el futuro: si la carpeta calculada no existe, se buscan
// TODAS las carpetas de backups y se casa por el `name` real que cada
// mapping.yaml lleva dentro — que es la fuente de verdad, no el nombre del
// directorio.
export const findGameBackupDir = (ludusaviName: string): string => {
  const literal = getGameBackupDir(ludusaviName);
  if (existsSync(join(literal, MAPPING_FILE))) return literal;

  try {
    for (const entry of readdirSync(getBackupDir(), { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const dir = join(getBackupDir(), entry.name);
      if (readMapping(dir)?.name === ludusaviName) return dir;
    }
  } catch {
    // Carpeta base ilegible o inexistente: se cae al literal, que para un
    // juego sin backups todavía es la respuesta correcta.
  }
  return literal;
};

export const listLocalVersions = (
  ludusaviName: string,
  baseDir = getBackupDir(),
): BackupVersion[] => listVersions(readMapping(getGameBackupDir(ludusaviName, baseDir)));

// Borra versiones de la carpeta LOCAL, no solo de la nube.
//
// Sin esto, borrar una copia desde la app no servía de nada: el zip seguía en
// disco, y el siguiente backup (a) lo usaba como base para un diferencial y
// (b) lo volvía a subir al reconciliar el espejo con R2. Es decir, la versión
// que acababas de borrar reaparecía sola, y encima con un incremental colgado
// de ella. Caso real, visto en la primera prueba de verdad.
export const deleteLocalBackups = (ludusaviName: string, names: string[]): void => {
  const dir = findGameBackupDir(ludusaviName);
  if (!existsSync(dir)) return;

  // El índice se lee ANTES de tocar un solo zip, y si está ahí pero no se deja
  // leer no se borra NADA. Aquí abajo se tiraba la carpeta entera con un
  // rmSync recursivo cuando removeBackupsFromMapping devolvía false, y ese
  // false significa dos cosas que no se parecen en nada: "tras la poda no
  // queda ninguna versión" y "no pude leer el mapping.yaml" (readMapping
  // devuelve null también cuando el fichero existe y revienta el parse o el
  // readFileSync — un EBUSY/EPERM del antivirus, o el fichero truncado a
  // mitad de escritura de ludusavi, que no escribe atómicamente). Con eso,
  // borrar UNA versión de un juego con tres se llevaba las otras dos y su
  // mapping; y como este camino no sella el suelo de poda, el siguiente
  // backup daba por caducado en R2 todo el historial del juego. Ante un
  // índice ilegible la única respuesta segura es la que repite el resto del
  // módulo: no borrar y avisar. El precio de fallar cerrado es que la versión
  // pedida siga en disco y el espejo la vuelva a subir — recuperable con otro
  // clic; el de fallar abierto son partidas que ya no están en ningún sitio.
  const hasMapping = existsSync(join(dir, MAPPING_FILE));
  const mapping = hasMapping ? readMapping(dir) : null;
  if (hasMapping && !mapping) {
    throw new SavesUserError(
      `The local backup index for "${ludusaviName}" couldn't be read, so nothing was deleted from this PC's copy folder. Close whatever is holding it (an antivirus, the game) and try again.`,
    );
  }

  for (const name of names) rmSync(join(dir, name), { force: true });

  // Si no queda ninguna versión, la carpeta entera sobra: un mapping.yaml sin
  // backups solo sirve para confundir a la siguiente lectura. Que no quede
  // ninguna se decide con el índice leído ARRIBA (mismo criterio que
  // removeBackupsFromMapping: un completo se lleva sus diferenciales por
  // delante) y se exige que su propio false lo confirme: así ni un fallo de
  // lectura en medio puede volver a significar "bórralo todo", ni una versión
  // recién creada entre las dos lecturas se va con la carpeta.
  const doomed = new Set(names);
  const survivors = (mapping?.backups ?? []).filter((full) => !doomed.has(full.name));
  if (!removeBackupsFromMapping(dir, names) && survivors.length === 0) {
    rmSync(dir, { recursive: true, force: true });
  }
};

// Nota: la lista de versiones sale del mapping.yaml (listLocalVersions) y no
// del subcomando `backups --api`. Los dos dicen lo mismo, pero el
// mapping.yaml además trae las rutas de cada versión —de donde salen las
// ubicaciones redirigibles— y leerlo no cuesta una invocación del binario.

export type RestoreOptions = {
  ludusaviName: string;
  // Carpeta que contiene la carpeta del juego (la local, o una temporal
  // materializada desde R2).
  restoreRoot: string;
  // Versión concreta a restaurar. Sin ella, ludusavi coge la más reciente.
  backupName?: string;
  redirects?: LudusaviRedirect[];
  // Excluir el registro del restore — es lo que permite "exportar a una
  // carpeta" sin escribir en HKCU (§4.9-4). Se le pasan las claves que trae
  // esa versión del backup.
  skipRegistryKeys?: string[];
  preview: boolean;
};

export type RestorePlan = {
  files: RestorePlanFile[];
  registryKeys: string[];
  totalBytes: number;
};

// Restaura (o previsualiza) un juego. El preview devuelve exactamente el
// mismo plan que ejecutaría el restore real, así que el diálogo de
// confirmación enseña la verdad y no una aproximación.
export const restoreGame = async (options: RestoreOptions): Promise<RestorePlan> => {
  const { ludusaviName, restoreRoot, backupName, redirects, skipRegistryKeys, preview } = options;

  await ensureLudusaviReady();

  const output = await runLudusavi<LudusaviOperationOutput>(
    [
      'restore',
      '--api',
      '--force',
      '--no-cloud-sync',
      ...(preview ? ['--preview'] : []),
      ...(backupName ? ['--backup', backupName] : []),
      ludusaviName,
    ],
    {
      configure: () =>
        applyLudusaviConfig({
          restorePath: restoreRoot,
          redirects: redirects ?? [],
          toggledRegistry: skipRegistryKeys?.length
            ? { [ludusaviName]: Object.fromEntries(skipRegistryKeys.map((key) => [key, false])) }
            : {},
        }),
      label: `restoring ${ludusaviName}`,
    },
  );

  const entry = output.games?.[ludusaviName];
  const files = Object.entries(entry?.files ?? {})
    .filter(([, file]) => !file.ignored)
    .map(([target, file]) => ({
      target: toSlashes(target),
      source: file.originalPath ? toSlashes(file.originalPath) : null,
      bytes: file.bytes ?? 0,
    }));

  return {
    files,
    registryKeys: entryRegistryKeys(entry ?? {}),
    totalBytes: files.reduce((total, file) => total + file.bytes, 0),
  };
};

// Carpeta temporal donde se materializa lo bajado de R2 antes de restaurar.
// Cada restauración vive en su propio subdirectorio con nombre único.
// Material de un solo uso que se borra al terminar (clearRestoreWorkspace,
// con SU ruta). FUERA de la carpeta de backups a propósito: ahí dentro, cada
// subcarpeta es un juego para ludusavi, y un directorio temporal se colaría
// como uno más en cualquier operación que mire la carpeta entera. El nombre
// del juego va saneado: un ":" en el título ni siquiera dejaba CREAR la
// carpeta (mkdir con dos puntos falla en Windows), y ludusavi busca dentro
// del root la carpeta con SU esquema de nombres — tiene que coincidir o el
// restore no encuentra el backup recién descargado.
const activeWorkspaces = new Set<string>();

export const createRestoreWorkspace = (ludusaviName: string): string => {
  ensureSavesDirs();
  const root = getRestoreWorkspaceDir();
  // Antes esto era UN solo directorio compartido que se borraba y recreaba en
  // cada restauración: dos a la vez (la automática de un cierre de sesión y
  // un clic manual, o dos clics) compartían la carpeta, y el finally de una
  // borraba los zips que la otra acababa de bajar — restauración silenciosa
  // vacía o cruzada de una operación destructiva. Ahora cada una tiene su
  // UUID. Al crear una nueva se barren SOLO los restos que ya no están vivos
  // (un cierre brusco a mitad), nunca el directorio de una en curso.
  if (existsSync(root)) {
    for (const child of readdirSync(root)) {
      const childPath = join(root, child);
      if (!activeWorkspaces.has(childPath)) rmSync(childPath, { recursive: true, force: true });
    }
  }
  const workspace = join(root, randomUUID());
  activeWorkspaces.add(workspace);
  mkdirSync(join(workspace, sanitizeLudusaviFolder(ludusaviName)), { recursive: true });
  return workspace;
};

export const clearRestoreWorkspace = (workspace: string): void => {
  activeWorkspaces.delete(workspace);
  rmSync(workspace, { recursive: true, force: true });
};

// Barrido de arranque: la app murió a mitad de una restauración y quedó su
// carpeta temporal (el finally que la borra nunca corrió). Al arrancar no hay
// ninguna restauración viva, así que se puede tirar el root entero — no como
// el borrado por-workspace de en medio de una sesión, que solo toca el suyo.
export const clearAllRestoreWorkspaces = (): void => {
  activeWorkspaces.clear();
  rmSync(getRestoreWorkspaceDir(), { recursive: true, force: true });
};

// ¿Hay algo dentro de la carpeta de destino? Restaurar ahí sobrescribe lo que
// coincida de nombre (verificado en §4.9-5), así que hay que avisar. Lo que
// no esté en el backup sobrevive: un restore no borra lo ajeno.
export const isDirectoryNonEmpty = (path: string): boolean => {
  try {
    return existsSync(path) && statSync(path).isDirectory() && readdirSync(path).length > 0;
  } catch {
    return false;
  }
};
