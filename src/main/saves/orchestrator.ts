import { basename, join } from 'node:path';
import { existsSync } from 'node:fs';
import { parse, stringify } from 'yaml';
import { appCtx } from '../db/v2/appDb';
import {
  ensureSaveKey,
  getLastSyncedHash,
  getSaveRestoreTarget,
  listOwnDeletedBackupNames,
  listSaveBackups,
  listSaveLineage,
  parseSaveObjectKey,
  reconcileOwnSaveBackups,
  saveFolderPrefix,
  setLastSyncedHash,
  type NewOwnSaveBackup,
  type SaveGame,
} from '../db/v2/queries/saves';
import type { SaveBackupRow } from '../../shared/dto';
import { isGameRunning } from '../watcher/runningGames';
import { isLudusaviAvailable } from './binary';
import type {
  RestoreMode,
  RestoreRequestInput,
  RestoreResult,
  SavesBackupResult,
  SavesGameState,
} from './contracts';
import { computeContentHash, hashLocalSave } from './contentHash';
import { assertInstallIdentity, ensureIdentityBeforeUpload } from './identity';
import {
  backupTimestamp,
  listVersions,
  readMapping,
  MAPPING_FILE,
  type BackupVersion,
} from './mapping';
import { getMachineHome, getPruneFloor } from './machine';
import { deriveLocations, displayPath, toEnginePath, toSlashes } from './paths';
import { winePrefixForGame } from '../lib/linuxPrefix';
import {
  isWindowsPath,
  outsidePrefix,
  prefixOfBackup,
  prefixRedirects,
  prefixToPrefix,
  prefixToWindows,
  prefixUser,
  type BackupPrefix,
} from './winePaths';
import * as r2 from './r2';
import {
  backupGame,
  clearRestoreWorkspace,
  createRestoreWorkspace,
  deleteLocalBackups,
  findGameBackupDir,
  listLocalVersions,
  sanitizeLudusaviFolder,
  previewGame,
  restoreGame,
} from './service';
import { computeSaveSyncState, type LocalSave } from './syncState';
import type {
  BackupMapping,
  LudusaviCustomGame,
  LudusaviRedirect,
  MappingBackupNode,
} from './types';
import type { GameId } from '../../shared/entityIds';
import { describeError } from '../lib/safeLog';
import { hashIndex, unwrittenFiles } from './restoreCheck';
import { SavesUserError } from './userMessage';
import type { FailedSaveFile } from './service';

// Orquestación: ludusavi (local) + R2 (nube) + la tabla save_backups
// (índice). Aquí es donde se cumplen las reglas de PARTIDAS-GUARDADAS.md que
// no son de ninguna de las tres capas por separado.

// ── Modo manual: los juegos que el manifest no conoce ─────────────────────
// Se registran como customGames en cada invocación. Las rutas viven
// TOKENIZADAS en la BD (<winAppData>/...) y se expanden aquí, así que la
// misma fila vale en un PC donde el usuario se llame distinto.
//
// The restore destination remembered for this PC (local_save_state) is NOT a
// save location (PAR-H6). It used to be read here too ("one answer resolves
// both directions"), so restoring once into "another folder on this PC" made
// that folder part of every later backup, listed it under "Where it saves on
// this PC", and let a later exact restore delete files the person had put
// there. A folder becomes a save location only through "Add a folder".
export const buildCustomGames = (games: SaveGame[]): LudusaviCustomGame[] =>
  games
    .filter((game) => game.saveLudusaviName && (game.saveCustomPaths?.length ?? 0) > 0)
    .map((game) => ({
      name: game.saveLudusaviName as string,
      files: dedupePaths((game.saveCustomPaths ?? []).map(toEnginePath)),
      // Aquí está la diferencia entre añadir y pisar. Un juego que SÍ está en
      // el manifest (detección automática) se EXTIENDE: nuestra carpeta se
      // suma a las rutas y a las claves de registro que ludusavi ya conoce.
      // Sobrescribirlo dejaría el juego solo con la carpeta elegida y sin su
      // registro, que es justo lo que hace inservible la copia de los juegos
      // que guardan ajustes o partidas ahí.
      //
      // Uno que no está en el manifest se queda en 'override' (el defecto):
      // no hay nada que extender, y así un título que por casualidad coincida
      // con otro del manifest no arrastra rutas de un juego distinto.
      integration: game.saveDetectionSource === 'auto' ? 'extend' : 'override',
    }));

// Elegir dos veces la misma carpeta (o que el override coincida con una ya
// añadida) no debe respaldarla dos veces.
const dedupePaths = (paths: string[]): string[] => {
  const seen = new Set<string>();
  return paths.filter((path) => {
    const key = toSlashes(path).toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

// La nube de partidas indexa por saveKey (saves/<saveKey>/<deviceId>/), que
// es lo que hace que la misma partida se reconozca desde otro PC. Lo fija el
// alta (el igdbId en decimal si existe, si no el id del juego) y NO cambia
// nunca, aunque el juego gane igdbId después: sus copias siguen bajo el prefijo
// de siempre (AFTERPLAY-2.0.md §12.7). ensureSaveKey es la red por si un juego
// se saltó el alta; solo falla si el juego ya no existe.
const requireSaveKey = (game: SaveGame): string => {
  const saveKey = game.saveKey ?? ensureSaveKey(appCtx(), game.id);
  if (saveKey === null) {
    throw new SavesUserError(
      `"${game.title}" is no longer in your library, so there is nowhere to keep its saves. Nothing was uploaded.`,
    );
  }
  return saveKey;
};

// El mapping.yaml de la carpeta local, o lanza si está pero no se deja leer.
// readMapping devuelve null tanto si no existe como si revienta la lectura
// (EBUSY del antivirus, archivo truncado a mitad de escritura de ludusavi), y
// tratar lo segundo como "no hay versiones" es lo peor que puede pasar aquí:
// el espejo daría por caducadas todas las copias de este PC y las borraría
// del bucket, y subiría el archivo roto encima del bueno. Lo mismo que hace
// deleteLocalBackups: ante un índice ilegible, no tocar nada y avisar.
const readLocalMappingStrict = (dir: string, ludusaviName: string): BackupMapping | null => {
  const mapping = readMapping(dir);
  if (mapping === null && existsSync(join(dir, MAPPING_FILE))) {
    throw new SavesUserError(
      `The local backup index for "${ludusaviName}" couldn't be read, so nothing was uploaded or deleted. Close whatever is holding it (an antivirus, the game) and try again.`,
    );
  }
  return mapping;
};

// The mirror below deletes from the bucket every version of this PC that the
// local index no longer lists: that is how the engine's retention reaches the
// cloud. So the local index the mirror reads has to be the continuation of the
// one that existed before the engine ran (PAR-H3).
//
// The sequence that deleted six versions: the local mapping.yaml was broken;
// the engine ran FIRST (the strict read was only inside the mirror, after it),
// could not parse the old index, and — because the save had changed — wrote a
// new full backup with a brand-new mapping.yaml that listed only that one. The
// strict read then saw a perfectly valid index, every older version looked
// "dropped by retention", and step 3 of the mirror deleted them from the bucket
// and tombstoned their rows. With an unchanged save the engine wrote nothing,
// the strict read still saw the broken file and refused — which is why the
// same gesture only lost data one time in four.
//
// The guard therefore runs twice: a strict read BEFORE the engine (so a broken
// index stops everything before anything can run), and a continuity check
// AFTER it (so an index that broke between our read and the engine's — an
// antivirus holding the file — cannot be rewritten into a shorter history).
// Retention keeps three full backups and never drops the newest version, so if
// the newest version known before the run is missing afterwards, the index was
// reset, not pruned.
export const assertIndexContinuity = (
  before: readonly BackupVersion[],
  after: ReadonlySet<string>,
  ludusaviName: string,
): void => {
  const newest = before[0];
  if (!newest || after.has(newest.name)) return;
  throw new SavesUserError(
    `The local backup index for "${ludusaviName}" changed unexpectedly while backing up, so nothing was uploaded or deleted. Close whatever might be holding it (an antivirus, the game) and try again.`,
  );
};

// The sentence for a save file the engine could not read (PAR-H2).
export const unreadableFilesMessage = (failed: readonly FailedSaveFile[]): string => {
  const [first] = failed;
  const name = basename(first.path) || first.path;
  const reason = /os error 32|being used by another process|sharing violation/i.test(first.message)
    ? 'another program is using it'
    : /os error 5\b|access is denied|permission denied/i.test(first.message)
      ? "Windows didn't let Afterplay open it"
      : "it couldn't be opened";
  const others =
    failed.length > 1
      ? ` (and ${failed.length - 1} other file${failed.length > 2 ? 's' : ''})`
      : '';
  return `Couldn't read ${name}${others}: ${reason}. Nothing was backed up. Try again after closing the game.`;
};

// A run that could not read every file leaves nothing behind: a partial
// version would be uploaded by the next backup and look like a good one.
const discardNewLocalVersions = (ludusaviName: string, before: readonly BackupVersion[]): void => {
  try {
    const known = new Set(before.map((version) => version.name));
    const fresh = listVersions(readMapping(findGameBackupDir(ludusaviName)))
      .map((version) => version.name)
      .filter((name) => !known.has(name));
    if (fresh.length > 0) deleteLocalBackups(ludusaviName, fresh);
  } catch (error) {
    console.warn(
      `[saves] no se pudo descartar la copia incompleta de "${ludusaviName}":`,
      describeError(error),
    );
  }
};

// ── Espejo local -> R2 ────────────────────────────────────────────────────
// El bucket refleja la carpeta local del juego. Es idempotente por diseño:
// si una subida falló a medias, la siguiente la completa sin duplicar nada,
// y si la retención de ludusavi se llevó una versión en local, aquí se
// retira también de la nube y del índice.
const syncGameToR2 = async (
  game: SaveGame,
  ludusaviName: string,
  // The versions the local index listed right before the engine ran (see
  // assertIndexContinuity). Checked before the first network call.
  before: readonly BackupVersion[],
): Promise<SaveBackupRow[]> => {
  // findGameBackupDir y no una join a pelo: la carpeta real lleva los
  // caracteres ilegales sustituidos por "_" (bug real con "Motor Town:
  // Behind The Wheel" — el zip se creaba y el espejo no lo encontraba).
  const dir = findGameBackupDir(ludusaviName);
  const localMapping = readLocalMappingStrict(dir, ludusaviName);
  const versions = listVersions(localMapping);
  const localNames = new Set(versions.map((version) => version.name));
  assertIndexContinuity(before, localNames, ludusaviName);

  // Solo se toca la carpeta de ESTA máquina. Lo que hayan subido otros PCs
  // vive en su propio prefijo y aquí no se lee, ni se sube, ni se borra.
  // El dispositivo de la puerta (el machineId de machine-saves.json, fijo
  // durante el proceso): es el que firma las filas del índice.
  const saveKey = requireSaveKey(game);
  const prefix = saveFolderPrefix(saveKey, appCtx().deviceId);
  const remote = await r2.listKeys(prefix);

  // Qué versiones caducaron. Se decide UNA vez y lo consultan tanto el
  // mapping.yaml que se sube como la poda del bucket: si los dos no cuentan la
  // misma historia, arriba quedan zips que ningún nodo describe (o nodos que
  // apuntan a zips borrados). El paso 4 aplica el mismo suelo a las filas del
  // índice, con su propio respaldo para las que no se pueden fechar por el
  // nombre.
  //
  // El suelo de poda (pruneFloor) protege lo anterior a esta instalación: al
  // reclamar la carpeta de una reinstalación previa, la carpeta LOCAL está
  // vacía, así que sin este filtro el primer backup daría por caducadas todas
  // las versiones que había en la nube y las borraría — justo lo que la
  // adopción existe para salvar. Un nombre que no sepamos fechar tampoco se
  // toca: ante la duda, no borrar.
  const floor = getPruneFloor();
  // Versiones propias con lápida (§12.5, F-23): las borró el usuario, desde
  // aquí o desde otro PC. backupGameToCloud ya quitó su zip de la carpeta
  // local; aquí se tratan como caducadas pase lo que pase con el suelo de poda
  // (si alguien la volvió a subir antes de ver la lápida, se borra del bucket)
  // y nunca se suben ni se indexan.
  const deletedNames = new Set(listOwnDeletedBackupNames(appCtx(), game.id));
  const isStale = (name: string): boolean => {
    if (name === MAPPING_FILE) return false;
    if (deletedNames.has(name)) return true;
    if (localNames.has(name)) return false;
    if (!floor) return true;
    const when = backupTimestamp(name);
    return when !== null && when.getTime() >= floor.getTime();
  };

  // 1. Subir los zips que falten, anotando el tamaño REAL de todo lo que hay
  // arriba: el del listado si ya estaba, el de la subida si es nuevo. Esta es
  // la única lista de "qué está de verdad en el bucket" y de ella dependen
  // tanto el mapping.yaml fusionado como las filas del índice — una versión
  // cuyo zip no llegó a subirse (Defender lo puso en cuarentena, un borrado a
  // medias) no puede aparecer en ninguno de los dos.
  const bytesInBucket = new Map<string, number>(
    remote.map((object) => [basename(object.key), object.size]),
  );
  for (const version of versions) {
    if (bytesInBucket.has(version.name) || deletedNames.has(version.name)) continue;
    const filePath = join(dir, version.name);
    if (!existsSync(filePath)) continue;
    bytesInBucket.set(version.name, await r2.uploadFile(`${prefix}${version.name}`, filePath));
  }
  const survives = (name: string): boolean => bytesInBucket.has(name) && !isStale(name);

  // 2. El mapping.yaml: el índice sin el cual la carpeta materializada en otro
  // PC es un montón de zips que ludusavi no sabe interpretar. Cambia en cada
  // backup, así que se reescribe en cada uno — pero NO a pelo cuando arriba
  // quedan versiones que la carpeta local ya no tiene (ver mergeRemoteMapping),
  // y hay un camino en el que directamente no se sube: si esa fusión no se
  // puede hacer, arriba se queda el mapping viejo. Eso último se anota, porque
  // decide si el paso 4 puede indexar (una versión sin su nodo allí arriba no
  // se puede restaurar).
  const rescuable = [...bytesInBucket.keys()].some(
    (name) => name !== MAPPING_FILE && !localNames.has(name) && !isStale(name),
  );
  let mappingDescribesLocal = true;
  const mappingPath = join(dir, MAPPING_FILE);
  if (!rescuable) {
    // El fichero local ya describe todo lo que va a quedar en el bucket, así
    // que se sube tal cual. Es el caso normal —un PC con su historia local
    // continua— y así el índice de allí arriba es byte a byte el que mantiene
    // ludusavi, sin pasar por una reserialización.
    if (existsSync(mappingPath)) await r2.uploadFile(`${prefix}${MAPPING_FILE}`, mappingPath);
  } else {
    const remoteMapping = parseMapping(await r2.readText(`${prefix}${MAPPING_FILE}`));
    if (!localMapping || !remoteMapping) {
      // Falta un lado que fusionar y arriba hay versiones que dependen de ese
      // fichero: subirlo a pelo las dejaría ilegibles para siempre. Un "no"
      // —de la red, o de un mapping.yaml que no se deja leer— no borra lo que
      // ya había; el siguiente backup del juego lo reintenta y hasta entonces
      // el índice remoto sigue siendo el bueno (le faltará, como mucho, la
      // versión recién subida).
      mappingDescribesLocal = false;
      console.warn(
        `[saves] no se pudo fusionar el mapping.yaml de ${prefix}: se deja el remoto para no dejar ilegibles las versiones antiguas`,
      );
    } else {
      await r2.uploadText(
        `${prefix}${MAPPING_FILE}`,
        stringify(mergeRemoteMapping(localMapping, remoteMapping, survives)),
      );
    }
  }

  // 3. Retirar de la nube lo que la retención local ya no conserva. Al estar
  // dentro del prefijo de esta máquina, "lo que ya no está en local" es una
  // afirmación cierta: nadie más escribe aquí.
  const staleKeys = remote.map((object) => object.key).filter((key) => isStale(basename(key)));
  await r2.deleteKeys(staleKeys);

  // 4. Reconciliar el índice con lo que ha quedado en el bucket. Se hace
  // DESPUÉS de tocar el bucket, y en ese orden a propósito: si algo falla a
  // medias, como mucho queda una fila apuntando a un objeto que ya no está
  // (visible y arreglable en la siguiente pasada) y nunca un objeto huérfano
  // ocupando espacio sin que nada lo liste.
  // Ojo con el filtro por machineId: la tabla SÍ sincroniza entre PCs, así
  // que aquí dentro hay también las versiones que subió el otro ordenador.
  // Sin ese filtro, el primer backup hecho en este PC daría por "caducadas"
  // todas las suyas —no están en nuestra carpeta local— y las borraría del
  // índice de los dos.
  // Y el mismo suelo de poda que arriba: si el objeto sigue en el bucket por
  // ser anterior a esta instalación, borrar su fila lo dejaría invisible
  // —imposible de restaurar y de borrar— que es el otro modo de perderlo.
  //
  // Y no se indexa NADA si el mapping.yaml de allí arriba no describe estas
  // versiones (la fusión imposible del paso 2): materializeBackup bajaría el
  // mapping viejo y ludusavi no conocería ese --backup. Se cura sola en el
  // primer backup que consiga fusionar.
  //
  // Una fila SOLO si su objeto está de verdad en el bucket (bytesInBucket),
  // la misma regla que recoverIndexFromCloud: el paso 1 se salta los zips que
  // no están en disco, y su fila sería una versión fantasma de "0 B". Esto solo
  // impide CREARLAS; una fila antigua sin zip arriba no se limpia desde aquí a
  // propósito (un listado vacío por apuntar a otro bucket borraría el índice
  // entero de esta máquina).
  //
  // Todo en UNA transacción que relee las filas propias (queries/saves): dos
  // copias del mismo juego a la vez no pueden duplicar una versión, porque el
  // id sale de la clave.
  // La huella de cada versión (§12.2) se calcula con la carpeta de usuario de
  // ESTE PC, que es donde viven las rutas de su mapping.yaml.
  const home = getMachineHome();
  const newVersions: NewOwnSaveBackup[] | null = mappingDescribesLocal
    ? versions
        .filter((version) => bytesInBucket.has(version.name) && !deletedNames.has(version.name))
        .map((version) => ({
          backupName: version.name,
          createdAt: version.when ? new Date(version.when) : null,
          // El tamaño del OBJETO, no el del fichero local: es lo que se está
          // pagando, y una versión que ya solo existe arriba no tiene fichero.
          sizeBytes: bytesInBucket.get(version.name) ?? 0,
          ludusaviName,
          differential: version.differential,
          parentBackupName: version.differential ? version.chain[0] : null,
          locations: deriveLocations(version.files),
          hasRegistry: version.hasRegistry,
          contentHash: computeContentHash({
            files: version.entries,
            registryHash: version.registryHash,
            home,
          }),
        }))
    : null;
  const reconciled = reconcileOwnSaveBackups(appCtx(), {
    gameId: game.id,
    saveKey,
    isStale: (row) => {
      if (deletedNames.has(row.backupName)) return true;
      if (localNames.has(row.backupName)) return false;
      if (!floor) return true;
      const when = backupTimestamp(row.backupName) ?? row.createdAt;
      return when.getTime() >= floor.getTime();
    },
    versions: newVersions,
  });
  return reconciled.created;
};

const parseMapping = (raw: string | null): BackupMapping | null => {
  if (!raw) return null;
  try {
    return (parse(raw) as BackupMapping | null) ?? null;
  } catch {
    return null;
  }
};

// Orden cronológico, que es como ludusavi mantiene la lista: el completo más
// antiguo primero. Un nodo sin fecha se va al principio — es lo más viejo que
// puede ser, y así nunca desplaza a uno que sí sabemos fechar.
const sortByWhen = <T extends { when?: string }>(nodes: T[]): T[] =>
  [...nodes].sort((a, b) => (a.when ?? '').localeCompare(b.when ?? ''));

// El mapping.yaml remoto no se puede PISAR con el local: hay que fusionarlo.
//
// Cada prefijo de máquina tiene UN solo mapping.yaml y el espejo lo reescribe
// en cada backup, pero el suelo de poda decide sobre los zips y sobre las
// filas del índice, no sobre este fichero. Con el suelo puesto (una adopción
// tras reinstalar, o una recuperación del índice desde la nube) el bucket
// conserva versiones que la carpeta local ya no tiene: sus zips siguen arriba
// y sus filas siguen en save_backups, pero el primer backup nuevo las dejaba
// sin nodo aquí dentro y con eso ilegibles — materializeBackup baja este
// fichero y, sin el nodo, ludusavi no reconoce ese --backup. Se salvaban los
// bytes y se destruía el índice que los hace restaurables: justo los backups
// que la adopción existe para salvar.
//
// Así que manda el mapping local (es el que mantiene ludusavi y el que
// describe la carpeta real) y del remoto se rescatan los nodos de las
// versiones que sigan en el bucket. Un completo que ya no está se lleva sus
// diferenciales por delante, misma regla que removeBackupsFromMapping: sin él
// no se pueden restaurar de todas formas.
// `remote` es no-nulo a propósito (y no `BackupMapping | null`, que es lo que
// devuelve parseMapping): con null esta función devolvería `local` tal cual y
// el llamante subiría un mapping que borra los nodos remotos — el bug que
// existe para arreglar. Que lo impida el compilador y no la disciplina.
export const mergeRemoteMapping = (
  local: BackupMapping,
  remote: BackupMapping,
  survives: (backupName: string) => boolean,
): BackupMapping => {
  const remoteFulls = remote.backups ?? [];
  if (remoteFulls.length === 0) return local;

  const localFulls = new Set((local.backups ?? []).map((full) => full.name));

  // Diferenciales que el completo local ya no lista pero el bucket conserva:
  // la retención de ludusavi puede llevarse un hijo dejando vivo a su padre.
  const merged: MappingBackupNode[] = (local.backups ?? []).map((full) => {
    const twin = remoteFulls.find((candidate) => candidate.name === full.name);
    if (!twin) return full;
    const known = new Set((full.children ?? []).map((child) => child.name));
    const rescued = (twin.children ?? []).filter(
      (child) => !known.has(child.name) && survives(child.name),
    );
    if (rescued.length === 0) return full;
    return { ...full, children: sortByWhen([...(full.children ?? []), ...rescued]) };
  });

  // Y los completos que ya solo existen en el bucket.
  for (const full of remoteFulls) {
    if (localFulls.has(full.name) || !survives(full.name)) continue;
    merged.push({
      ...full,
      children: sortByWhen((full.children ?? []).filter((child) => survives(child.name))),
    });
  }

  // Se reescribe el objeto entero del mapping LOCAL cambiando solo lo justo:
  // así las claves que no conocemos (lo que añadan futuras versiones de
  // ludusavi) sobreviven, igual que en removeBackupsFromMapping.
  //
  // `drives` es la excepción que sí hay que fusionar: dentro del zip las rutas
  // van por clave de unidad y es esa tabla la que las devuelve a su letra al
  // restaurar, así que rescatar un nodo sin la unidad que usa lo dejaría igual
  // de ilegible. Si la misma clave está en los dos manda la local, que es la
  // del fichero vivo.
  const drives = remote.drives ? { ...remote.drives, ...(local.drives ?? {}) } : local.drives;
  return { ...local, drives, backups: sortByWhen(merged) };
};

// Serializa las copias a la nube POR JUEGO. syncGameToR2 hace un
// lee-modifica-escribe sobre save_backups (getSaveBackups -> createSaveBackup)
// fuera de la cola de ludusavi de run.ts, y withDbAccess es un contador, no un
// mutex: dos copias del MISMO juego a la vez (el backup automático del cierre
// de sesión y un "Backup now" a mano) leían el mismo snapshot, ninguna veía la
// fila de la otra, y las dos insertaban el mismo backupName -> filas
// duplicadas en la lista de versiones y una colgando tras la siguiente poda.
// Juegos DISTINTOS siguen en paralelo: no comparten prefijo de R2 ni filas.
const gameBackupChains = new Map<GameId, Promise<unknown>>();

const serializeGameBackup = <T>(gameId: GameId, task: () => Promise<T>): Promise<T> => {
  const prev = gameBackupChains.get(gameId) ?? Promise.resolve();
  const result = prev.then(task, task);
  // La cadena nunca se rompe por un fallo (mismo callback en los dos brazos).
  const settled = result.catch(() => undefined);
  gameBackupChains.set(gameId, settled);
  // Limpia la entrada cuando esta era la última de su juego: si no, el Map
  // acumularía una entrada por cada juego respaldado en toda la sesión.
  void settled.then(() => {
    if (gameBackupChains.get(gameId) === settled) gameBackupChains.delete(gameId);
  });
  return result;
};

// Lo que el usuario borró (desde aquí o desde otro PC, §12.5) sale de la
// carpeta local ANTES del backup: si no, ludusavi podría colgar un diferencial
// nuevo de un completo borrado y el espejo volvería a subirlo. Si no se puede
// borrar (un antivirus con el zip agarrado), no hay backup: mejor reintentarlo
// en el siguiente cierre que resucitar algo que el usuario quiso quitar.
const removeDeletedLocalVersions = (gameId: GameId, ludusaviName: string): void => {
  const deleted = new Set(listOwnDeletedBackupNames(appCtx(), gameId));
  if (deleted.size === 0) return;
  const local = listVersions(readLocalMappingStrict(findGameBackupDir(ludusaviName), ludusaviName))
    .map((version) => version.name)
    .filter((name) => deleted.has(name));
  if (local.length === 0) return;
  try {
    deleteLocalBackups(ludusaviName, local);
    console.log(
      `[saves] ${local.length} version(es) borrada(s) desde la nube quitada(s) de la carpeta local de "${ludusaviName}"`,
    );
  } catch (error) {
    if (error instanceof SavesUserError) throw error;
    throw new SavesUserError(
      `Some versions of "${ludusaviName}" were deleted, but their copies on this PC couldn't be removed, so no new backup was made (it would bring them back). Close whatever might be holding them (an antivirus, the game) and try again.`,
      { cause: error },
    );
  }
};

// Lo mismo que backupGameToCloud, más la lista de archivos que ludusavi vio:
// la restauración exacta (§12.7) solo borra archivos de esa lista, que son los
// que la copia previa acaba de guardar.
export const backupGameToCloudDetailed = async (
  game: SaveGame,
  allGames: SaveGame[],
): Promise<{ result: SavesBackupResult; files: string[] } | null> => {
  const ludusaviName = game.saveLudusaviName;
  if (!ludusaviName) return null;

  return serializeGameBackup(game.id, async () => {
    // Id duplicado (§12.6): ni backup ni poda hasta que el usuario lo resuelva.
    // Va lo primero: un backup local bajo un id ajeno ya sería un problema.
    await assertInstallIdentity();
    // PAR-H3: the strict read of the local index goes BEFORE the engine, in
    // every path that ends up here (session hook, "Back up now", the safety
    // copy of a restore). Before, it only ran inside the mirror, after the
    // engine had had the chance to replace a broken index with a new one.
    readLocalMappingStrict(findGameBackupDir(ludusaviName), ludusaviName);
    removeDeletedLocalVersions(game.id, ludusaviName);
    const before = listVersions(
      readLocalMappingStrict(findGameBackupDir(ludusaviName), ludusaviName),
    );

    const scanned = await backupGame(
      ludusaviName,
      buildCustomGames(allGames),
      winePrefixForGame(game.id),
    );
    // PAR-H2: a save file the engine could not read means there is no
    // complete backup of this save. Nothing is uploaded, and any partial
    // version the engine wrote locally is dropped so a later run doesn't
    // upload it as if it were good.
    if (scanned && scanned.failedFiles.length > 0) {
      discardNewLocalVersions(ludusaviName, before);
      throw new SavesUserError(unreadableFilesMessage(scanned.failedFiles));
    }
    // Sin archivos no hay nada que subir. Pasa en dos situaciones MUY
    // distintas que hay que devolver distinguidas (ver foundFiles): un juego
    // detectado que todavía no ha generado partida, y una ruta que ya no
    // existe porque el juego se movió o se desinstaló.
    if (!scanned || (scanned.files.length === 0 && scanned.registryKeys.length === 0)) {
      return {
        result: { uploaded: 0, ludusaviName, foundFiles: false, lastBackupAt: null },
        files: [],
      };
    }

    // ANTES de escribir nada en el bucket: si esta instalación nunca lo ha
    // mirado, esta es la última ventana en la que reclamar la carpeta de una
    // instalación anterior sale gratis — en cuanto subamos un objeto bajo el
    // id actual, cambiarlo dejaría ese objeto huérfano (ver identity.ts).
    await ensureIdentityBeforeUpload();

    const created = await syncGameToR2(game, ludusaviName, before);
    return {
      result: {
        uploaded: created.length,
        ludusaviName,
        foundFiles: true,
        lastBackupAt: created.length > 0 ? null : lastOwnBackupAt(game.id),
      },
      files: scanned.files.map((file) => file.path),
    };
  });
};

// When this PC last backed up the game, for "nothing changed since …".
const lastOwnBackupAt = (gameId: GameId): string | null => {
  const deviceId = appCtx().deviceId;
  const own = listSaveBackups(appCtx(), gameId).filter((row) => row.machineId === deviceId);
  if (own.length === 0) return null;
  const latest = Math.max(...own.map((row) => new Date(row.createdAt).getTime()));
  return Number.isFinite(latest) ? new Date(latest).toISOString() : null;
};

export const backupGameToCloud = async (
  game: SaveGame,
  allGames: SaveGame[],
): Promise<SavesBackupResult | null> =>
  (await backupGameToCloudDetailed(game, allGames))?.result ?? null;

// ── Estado de la sección Saves de la ficha ────────────────────────────────
// Se calcula al ABRIR la sección y de dos fuentes baratas: la nube sale del
// índice ya sincronizado (cero red) y lo local de un --preview que no
// escribe nada. No hay comprobación de fondo ni al arrancar la app (§10bis.4).
export const getGameSavesState = async (
  game: SaveGame,
  allGames: SaveGame[],
): Promise<SavesGameState> => {
  const cloud = listSaveBackups(appCtx(), game.id);
  const override = getSaveRestoreTarget(appCtx(), game.id);

  let local: SavesGameState['local'] = null;
  // La huella del disco (`L`, §12.4). Se calcula aquí, al abrir la sección, y
  // no en cada pintado: exige que ludusavi mire el disco y leer los archivos.
  let localSave: LocalSave = { kind: 'unknown' };
  if (game.saveLudusaviName && isLudusaviAvailable()) {
    try {
      const preview = await previewGame(
        game.saveLudusaviName,
        buildCustomGames(allGames),
        winePrefixForGame(game.id),
      );
      if (preview.game) {
        local = {
          files: preview.game.files.length,
          bytes: preview.game.totalBytes,
          registryKeys: preview.game.registryKeys,
          locations: deriveLocations(preview.game.files.map((file) => file.path)),
          steamIdInPath: preview.game.steamIdInPath,
          change: preview.change,
        };
        localSave = await localSaveOf(preview.game);
      } else {
        // ludusavi miró donde guarda el juego y no hay nada.
        localSave = { kind: 'empty' };
      }
    } catch (error) {
      // Que no se pueda leer el estado local no debe romper la sección: la
      // parte de nube sigue siendo válida y accionable.
      console.warn('[saves] no se pudo leer el estado local del juego:', describeError(error));
    }
  }

  const sync = computeSaveSyncState({
    rows: listSaveLineage(appCtx(), game.id),
    local: localSave,
    lastSynced: getLastSyncedHash(appCtx(), game.id),
    selfDeviceId: appCtx().deviceId,
  });

  return {
    ludusaviName: game.saveLudusaviName,
    detectionSource: game.saveDetectionSource,
    enabled: game.saveBackupEnabled,
    customPaths: (game.saveCustomPaths ?? []).map((path) =>
      displayPath(path, winePrefixForGame(game.id)),
    ),
    local,
    cloud,
    restoreTarget: override?.target ?? null,
    running: isGameRunning(game.id),
    sync,
  };
};

// La huella de lo que ludusavi ve en el disco. Una partida que también vive en
// el registro no se puede comparar: el hash del registro lo calcula ludusavi al
// copiarlo y aquí no hay forma de reproducirlo sin hacer un backup.
const localSaveOf = async (scanned: {
  files: { path: string }[];
  registryKeys: string[];
}): Promise<LocalSave> => {
  if (scanned.registryKeys.length > 0) return { kind: 'unknown' };
  if (scanned.files.length === 0) return { kind: 'empty' };
  const hash = await hashLocalSave(
    scanned.files.map((file) => file.path),
    getMachineHome(),
  );
  return hash === null ? { kind: 'unknown' } : { kind: 'hash', hash };
};

// ── Restauración ──────────────────────────────────────────────────────────
// NADA se restaura automáticamente, nunca (§10bis.0): todo lo de aquí abajo
// sale de un clic explícito en la ficha del juego.

// Nombre de carpeta legible para una ubicación dentro de la carpeta de
// exportación. Varias ubicaciones no pueden aterrizar todas en la raíz
// elegida o se mezclarían entre ellas.
const exportSubfolder = (location: string, used: Set<string>): string => {
  const base = basename(location) || 'saves';
  let name = base;
  let index = 2;
  while (used.has(name.toLowerCase())) name = `${base}-${index++}`;
  used.add(name.toLowerCase());
  return name;
};

// Cada ubicación bajo su propio nombre dentro de la carpeta elegida. Con
// varias, "una carpeta" no basta: se mezclarían entre ellas, y redirigir solo
// una dejaría la partida a medias (§4.9-3).
//
// Vive aquí y no repetido en las dos ramas que lo usan: eran el mismo bucle
// escrito dos veces, y el día que el esquema de subcarpetas cambiara en una
// —y no en la otra— la misma versión aterrizaría en sitios distintos según se
// exportase o se restaurase a otra carpeta.
const spreadIntoSubfolders = (locations: string[], target: string): LudusaviRedirect[] => {
  const used = new Set<string>();
  return locations.map((location) => ({
    kind: 'restore',
    source: location,
    target: `${target}/${exportSubfolder(location, used)}`,
  }));
};

export const buildRedirects = (
  row: SaveBackupRow,
  mode: RestoreMode,
  target: string | null,
  locations: string[],
  // On Linux: the game's Wine or Proton prefix and its Windows user, when it
  // has one (lib/linuxPrefix.ts).
  wine: { prefix: string; user: string } | null = null,
  // The prefix the copy's own files were in, when a Linux PC made it from a
  // Windows game (winePaths.ts).
  origin: BackupPrefix | null = null,
): LudusaviRedirect[] => {
  const redirects: LudusaviRedirect[] = [];

  if (mode !== 'in-place' && target) {
    const normalizedTarget = toSlashes(target);
    // La única que aterriza tal cual en la carpeta elegida: una sola ubicación
    // yendo a "otra carpeta de este PC", que es literalmente decir "el juego
    // vive aquí". Exportar reparte SIEMPRE, también con una sola, para que la
    // copia guardada diga de qué carpeta salió.
    if (mode === 'custom-path' && locations.length === 1) {
      redirects.push({ kind: 'restore', source: locations[0], target: normalizedTarget });
    } else {
      redirects.push(...spreadIntoSubfolders(locations, normalizedTarget));
    }
  }

  // El redirect de nombre de usuario va SIEMPRE al final: cubre lo que no
  // haya redirigido una ubicación concreta. Se genera solo comparando el
  // home de la máquina que hizo el backup con el de esta (§8.2), sin que el
  // usuario configure nada.
  //
  // A copy made on Windows, restored on Linux: its paths ("C:/Users/ana/…")
  // mean nothing here except inside the game's prefix, which is where the
  // game will look for them. Sent to this PC's home they would land in
  // "/home/me/AppData/…", where nothing reads them.
  if (process.platform !== 'win32' && row.machineHome && isWindowsPath(row.machineHome)) {
    if (wine) {
      for (const redirect of prefixRedirects(row.machineHome, wine.prefix, wine.user)) {
        redirects.push({ kind: 'restore', ...redirect });
      }
    }
    return redirects;
  }
  const currentHome = getMachineHome();
  // The reverse: a copy a Linux PC made of a Windows game has its files under
  // that PC's prefix ("/home/me/…/drive_c/users/steamuser/AppData/…"). On
  // Windows they belong in this user's folder and on C:; on another Linux PC,
  // in this PC's prefix for the game. Before the plain home redirect, which
  // would otherwise carry the whole prefix path into this PC's home.
  if (origin) {
    const moves =
      process.platform === 'win32'
        ? prefixToWindows(origin, currentHome)
        : wine
          ? prefixToPrefix(origin, wine.prefix, wine.user)
          : [];
    for (const redirect of moves) redirects.push({ kind: 'restore', ...redirect });
  }
  if (row.machineHome && toSlashes(row.machineHome).toLowerCase() !== currentHome.toLowerCase()) {
    redirects.push({ kind: 'restore', source: toSlashes(row.machineHome), target: currentHome });
  }

  return redirects;
};

// Materializa desde R2 SOLO lo que hace falta para esa versión: su zip, el
// completo del que cuelga si es diferencial, y el mapping.yaml. Nada de
// descargar la biblioteca entera ni el histórico completo del juego.
const materializeBackup = async (
  // La carpeta del bucket de la máquina que HIZO el backup, que no tiene por
  // qué ser esta: cada una tiene su propio prefijo con su propio mapping.yaml,
  // y el de la nuestra no sabría nada de sus zips.
  prefix: string,
  ludusaviName: string,
  version: { name: string; chain: string[] },
): Promise<string> => {
  const workspace = createRestoreWorkspace(ludusaviName);
  try {
    // Mismo saneado que la carpeta que creó el workspace: con ":" en el nombre
    // la join literal apuntaba a una ruta imposible en Windows.
    const gameDir = join(workspace, sanitizeLudusaviFolder(ludusaviName));
    await r2.downloadFile(`${prefix}${MAPPING_FILE}`, join(gameDir, MAPPING_FILE));
    for (const name of version.chain) {
      await r2.downloadFile(`${prefix}${name}`, join(gameDir, name));
    }
    return workspace;
  } catch (error) {
    // Una descarga fallida no deja el workspace a medias registrado como
    // activo hasta el siguiente arranque.
    clearRestoreWorkspace(workspace);
    throw error;
  }
};

// La carpeta de una copia sale de SU clave, no del juego: así una copia
// importada de la 1.x (saves/<igdbId>/...) o subida con otro saveKey se baja
// de donde está de verdad.
const backupFolderOf = (row: SaveBackupRow): string => {
  const parts = parseSaveObjectKey(row.r2Key);
  if (!parts) {
    throw new SavesUserError(
      "Afterplay can't tell where this version is stored in the cloud, so it can't restore it. Pick another version.",
    );
  }
  return saveFolderPrefix(parts.saveKey, parts.deviceId);
};

export const runRestore = async (
  row: SaveBackupRow,
  request: RestoreRequestInput,
): Promise<Omit<RestoreResult, 'warnings'>> => {
  const ludusaviName = row.ludusaviName;
  const workspace = await materializeBackup(backupFolderOf(row), ludusaviName, {
    name: row.backupName,
    chain: row.parentBackupName ? [row.parentBackupName, row.backupName] : [row.backupName],
  });

  try {
    // Las ubicaciones del índice pueden faltar en filas antiguas: el
    // mapping.yaml recién bajado es la fuente definitiva.
    const version = listLocalVersions(ludusaviName, workspace).find(
      (candidate) => candidate.name === row.backupName,
    );
    const locations = version ? deriveLocations(version.files) : (row.locations ?? []);

    const winePrefix = winePrefixForGame(row.gameId);
    const wineUser = winePrefix ? prefixUser(winePrefix) : null;
    const wine = winePrefix && wineUser ? { prefix: winePrefix, user: wineUser } : null;
    // A Windows-made copy going back "where it belongs" on Linux needs the
    // game's prefix, and has no place for files of a drive other than C:.
    // Said before anything is written, not found out afterwards.
    const origin = prefixOfBackup(version?.files ?? []);
    // The same goes for a copy another Linux PC made of a Windows game.
    if (process.platform !== 'win32' && request.mode === 'in-place' && origin && !wine) {
      throw new SavesUserError(
        'This backup is of a Windows game, and this game has no Windows folder on this PC yet. Start the game once from Afterplay and restore again, or restore into another folder on this PC.',
      );
    }
    if (
      process.platform !== 'win32' &&
      request.mode === 'in-place' &&
      row.machineHome &&
      isWindowsPath(row.machineHome)
    ) {
      if (!wine) {
        throw new SavesUserError(
          'This backup was made on Windows, and this game has no Windows folder on this PC yet. Start the game once from Afterplay and restore again, or restore into another folder on this PC.',
        );
      }
      const stray = outsidePrefix(version?.files ?? []);
      if (stray.length > 0) {
        throw new SavesUserError(
          `This backup keeps files on drive ${stray[0].slice(0, 2).toUpperCase()} of the Windows PC that made it, which this game doesn't have here. Restore it into another folder on this PC instead.`,
        );
      }
    }
    const redirects = buildRedirects(
      row,
      request.mode,
      request.target ?? null,
      locations,
      wine,
      origin,
    );
    // El registro no se puede redirigir a ninguna parte (§11.6): al exportar
    // se excluye —volcar una copia en una carpeta no es tocar HKCU— y en los
    // otros modos se escribe en su sitio real, que es lo correcto para que
    // la partida restaurada funcione.
    const skipRegistryKeys = request.mode === 'export' ? registryKeysOf(version) : [];

    const plan = await restoreGame({
      ludusaviName,
      restoreRoot: workspace,
      backupName: row.backupName,
      redirects,
      skipRegistryKeys,
      preview: request.preview,
    });

    // PAR-H4: what the engine says it wrote is checked on disk before anyone
    // is told it was restored.
    const notWritten = request.preview
      ? []
      : await unwrittenFiles(plan.files, hashIndex(version?.entries ?? []));

    // El disco de este PC parte ahora de ESTA partida (§12.3): el siguiente
    // backup dirá que desciende de ella. Solo cuando la partida del juego
    // queda donde el juego la lee (en su sitio, o en la carpeta que este PC
    // usa para él); exportar es una copia suelta y no cambia nada. And only
    // when every file really landed: a half-written save is not this version.
    if (!request.preview && request.mode !== 'export' && notWritten.length === 0) {
      setLastSyncedHash(appCtx(), row.gameId, row.contentHash);
    }

    return {
      ...plan,
      mode: request.mode,
      locations,
      registrySkipped: skipRegistryKeys.length > 0,
      removedFiles: [],
      notWritten,
      notRemoved: [],
    };
  } finally {
    // Material de un solo uso: se limpia SU workspace pase lo que pase,
    // también si el restore falló a mitad. Solo el suyo — otra restauración
    // en paralelo tiene el propio y no debe tocarse.
    clearRestoreWorkspace(workspace);
  }
};

// Qué claves silenciar para que un export no escriba en el registro. El
// mapping.yaml solo guarda el HASH del registro, no la lista de claves, así
// que en vez de adivinarlas se apagan las dos ramas enteras: los toggles de
// ludusavi heredan de padre a hijo ("settings on child paths override
// settings on parent paths"), y está VERIFICADO — con
// `toggledRegistry: { juego: { HKEY_CURRENT_USER: false } }` la clave salió
// marcada `ignored: true` y su valor, modificado a mano antes del restore,
// seguía intacto después.
const registryKeysOf = (version: BackupVersion | undefined): string[] =>
  version?.hasRegistry ? ['HKEY_CURRENT_USER', 'HKEY_LOCAL_MACHINE'] : [];
