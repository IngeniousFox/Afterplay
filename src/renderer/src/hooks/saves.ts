import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type {
  AddSaveFolderResult,
  CloudInventory,
  DuplicateResolution,
  IdentityCheck,
  InstallIdentityStatus,
  LocalBackupsUsage,
  RecoveryResult,
  RestoreRequestInput,
  RestoreResult,
  SaveBackupsUsage,
  SavesActivityEvent,
  SavesBackupResult,
  SavesGameState,
  SavesScanEntry,
  SavesStatus,
} from '../../../shared/types';
import { queryKeys } from './queryKeys';
import { useInvalidatingMutation } from './useInvalidatingMutation';
import type { GameId, SaveBackupId } from '../../../shared/entityIds';

// Partidas guardadas (PARTIDAS-GUARDADAS.md). Regla de oro que se nota en la
// forma de estos hooks: NADA se restaura solo (§10bis.0) y nada se comprueba
// de fondo (§10bis.4) — no hay refetch por intervalo, ni al enfocar la
// ventana, ni al arrancar. El estado se pide cuando el usuario abre la
// sección Saves de un juego, y punto.

// Asked again every time a Saves screen mounts (PAR-H10): the engine can be
// quarantined while the app is open, and with an infinite cache the tab and
// "Scan my games" kept saying everything was fine until a restart. It is a
// file-exists check in the main, not a cloud call, so §10bis.4 still holds.
export const useSavesStatus = (): UseQueryResult<SavesStatus, Error> =>
  useQuery({
    queryKey: queryKeys.saves.status,
    queryFn: () => window.api.saves.getStatus(),
    staleTime: 0,
    refetchOnWindowFocus: false,
  });

// Espacio ocupado en R2 (Ajustes → API & Sync) — una SUM local, cero
// llamadas al bucket (ver getSaveBackupsUsage). Invalidada por cualquier
// mutation que toque saves.all (backup manual, borrado, restauración) y por
// el 'done' de una copia automática — PERO esa segunda vía solo dispara si
// useSaveBackupActivity(gameId) sigue montado cuando llega el evento
// (SavesSection de ESE juego abierta), y el disparador automático de verdad
// (cerrar sesión) tarda ~8s y normalmente te has ido de esa ficha para
// entonces. staleTime acotado y no Infinity: sin esto, la cifra de Ajustes
// se quedaba clavada para siempre tras la PRIMERA copia automática que
// ocurriera con la ficha cerrada — que es el caso normal, no la excepción.
export const useSavesUsage = (): UseQueryResult<SaveBackupsUsage, Error> =>
  useQuery({
    queryKey: queryKeys.saves.usage,
    queryFn: () => window.api.saves.getUsage(),
    staleTime: 5 * 60 * 1000,
  });

// Espacio ocupado en DISCO por save-backups/ (Ajustes) — no confundir con
// useSavesUsage, que es el mismo dato pero en R2. Se recalcula recorriendo la
// carpeta (un mapping.yaml por cada una), así que no es gratis como la de
// arriba.
//
// CICATRIZ: aquí ponía que, a diferencia de useSavesUsage, esta query "no se
// invalida con cada mutation de saves.all". Era MENTIRA: su key es
// ['saves','localUsage'] y TanStack invalida por prefijo, así que la alcanza
// cualquiera de la docena de mutations que invalidan queryKeys.saves.all
// (scan, backup, detect, restore, adopt, recover...). Con Ajustes abierto —
// que es cuando está montada— el recorrido se repite entero aunque en disco
// no haya cambiado un byte.
//
// Se queda DENTRO del árbol de saves a sabiendas, y no fuera como
// savesLibraryScan (queryKeys.ts): invalidar de más cuesta un recorrido local
// sin red, invalidar de menos cuesta una cifra falsa, y el censo de "quién
// escribe save-backups/" no lo puede cerrar el renderer — el que más escribe
// ahí no es ninguna mutation, es la copia automática al cerrar sesión (con la
// poda de retención de ludusavi dentro), que ocurre entera en el main.
//
// Y por ESE escritor el staleTime es acotado y no Infinity, igual que en
// useSavesUsage y por el mismo motivo: juegas, la copia se sube sola, no
// tocas nada de Saves en toda la sesión y la cifra de disco se quedaba
// clavada en la de la última vez hasta reiniciar. Ninguna invalidación por
// prefijo llega si nadie dispara una mutation de saves.
export const useLocalBackupsUsage = (): UseQueryResult<LocalBackupsUsage, Error> =>
  useQuery({
    queryKey: queryKeys.saves.localUsage,
    queryFn: () => window.api.saves.getLocalUsage(),
    staleTime: 5 * 60 * 1000,
  });

// Borra lo prescindible de save-backups/ (ya sincronizado, o huérfano). La
// respuesta trae los conteos, no el estado nuevo — a diferencia de la caché
// de imágenes (que puede recalcular su uso barato, un stat por fichero), esto
// recorre mapping.yaml de cada carpeta: más barato refetchear una vez que
// arrastrar ese cálculo dentro de cada mutation.
export const useCleanLocalBackups = (): UseMutationResult<
  { files: number; bytes: number; folders: number },
  Error,
  void,
  unknown
> => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => window.api.saves.cleanLocalBackups(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.saves.localUsage }),
  });
};

// ¿Hace falta contrastar la identidad de esta máquina con el bucket? Es una
// comparación de cadenas en el main, sin una sola llamada a R2 — por eso se
// puede preguntar al abrir Ajustes sin gastar operaciones ni romper la regla
// de "nada se comprueba de fondo". Mirar la nube de verdad (useCheckIdentity)
// solo pasa si el usuario pulsa.
export const useNeedsIdentityCheck = (): UseQueryResult<boolean, Error> =>
  useQuery({
    queryKey: queryKeys.saves.identityNeeded,
    queryFn: () => window.api.saves.needsIdentityCheck(),
    staleTime: Infinity,
  });

export const useCheckIdentity = (): UseMutationResult<IdentityCheck | null, Error, void, unknown> =>
  useInvalidatingMutation(() => window.api.saves.checkIdentity(), []);

// Reclamar la carpeta de una instalación anterior de este mismo PC: cambia
// el machineId, así que TODO lo de partidas cambia de sentido (qué prefijo
// es el nuestro, qué backups son "de esta máquina").
export const useAdoptMachine = (): UseMutationResult<void, Error, string, unknown> =>
  useInvalidatingMutation(
    (machineId: string) => window.api.saves.adoptMachine(machineId),
    [queryKeys.saves.all],
  );

export const useKeepIdentity = (): UseMutationResult<void, Error, void, unknown> =>
  useInvalidatingMutation(() => window.api.saves.keepIdentity(), [queryKeys.saves.all]);

// ¿Otra instalación usa el id de este PC (F-24)? Comprobación local y barata.
export const useInstallIdentity = (): UseQueryResult<InstallIdentityStatus, Error> =>
  useQuery({
    queryKey: queryKeys.saves.installIdentity,
    queryFn: () => window.api.saves.getInstallIdentity(),
    staleTime: 60_000,
  });

// 'new-identity' relanza la app; 'keep-this-pc' solo cambia qué instalación
// queda pausada. En ambos casos el estado de partidas entero puede cambiar.
export const useResolveDuplicate = (): UseMutationResult<
  void,
  Error,
  DuplicateResolution,
  unknown
> =>
  useInvalidatingMutation(
    (resolution: DuplicateResolution) => window.api.saves.resolveDuplicate(resolution),
    [queryKeys.saves.all],
  );

// Borra las copias de un juego que ya no está en la biblioteca, de TODOS los
// PCs. Irreversible.
export const usePurgeCloudFolder = (): UseMutationResult<number, Error, string, unknown> =>
  useInvalidatingMutation(
    (saveKey: string) => window.api.saves.purgeFolder(saveKey),
    [queryKeys.saves.all],
  );

// Inventario REAL del bucket. Mutation y no query a propósito: va a la red y
// solo debe salir de un clic — una query se refrescaría sola al invalidarse
// cualquier cosa de saves, gastando operaciones sin que nadie lo pida.
export const useScanBucket = (): UseMutationResult<CloudInventory, Error, void, unknown> =>
  useInvalidatingMutation(() => window.api.saves.scanBucket(), []);

// Reconstruye el índice desde el bucket: cambia qué backups existen para toda
// la app, así que invalida saves entero (y usage, que cuelga del mismo
// prefijo).
export const useRecoverFromCloud = (): UseMutationResult<RecoveryResult, Error, void, unknown> =>
  useInvalidatingMutation(() => window.api.saves.recoverFromCloud(), [queryKeys.saves.all]);

export const useDeleteCloudMachine = (): UseMutationResult<number, Error, string, unknown> =>
  useInvalidatingMutation(
    (machineId: string) => window.api.saves.deleteMachine(machineId),
    [queryKeys.saves.all],
  );

// El estado de un juego mezcla nube (índice ya sincronizado, cero red) y
// local (un --preview que no escribe nada). `enabled` deja no pedirlo hasta
// que la sección se abre de verdad.
export const useGameSaves = (
  gameId: GameId,
  enabled: boolean,
): UseQueryResult<SavesGameState | null, Error> =>
  useQuery({
    queryKey: queryKeys.saves.game(gameId),
    queryFn: () => window.api.saves.getGameState(gameId),
    enabled,
    // Corto y no Infinity: el estado local cambia por debajo (el watcher
    // sube un backup al cerrar sesión) y lo que se enseña aquí es una foto.
    staleTime: 30_000,
  });

// Detrás de qué operación ajena queda esperando el --preview de useGameSaves
// (§4.1: puede caer detrás de un escaneo global de 8-15s) — sin esto, esa
// espera se veía como un spinner mudo sin decir por qué tardaba tanto. El
// aviso lo empuja saves:getGameState (ver ipc/saves.ts) en el instante en
// que pide el estado, ANTES de que su promesa resuelva — por construcción
// nunca puede ser la propia petición la que se reporte aquí (ver el
// comentario de SavesQueuedEvent). Mismo patrón que useSaveBackupActivity:
// estado local con reset al cambiar de juego.
export const useSavesQueuedBehind = (gameId: GameId): string | null => {
  const [label, setLabel] = useState<string | null>(null);
  const [seenGameId, setSeenGameId] = useState(gameId);
  if (seenGameId !== gameId) {
    setSeenGameId(gameId);
    setLabel(null);
  }

  useEffect(
    () =>
      window.api.saves.onQueued((event) => {
        if (event.gameId === gameId) setLabel(event.label);
      }),
    [gameId],
  );

  return label;
};

// Escaneo completo: caro (segundos) y bajo demanda. Sin caché entre
// aperturas — enseñar resultados de hace una semana como si fueran de ahora
// sería peor que no enseñar nada.
//
// Sí invalida al terminar: el escaneo GUARDA el emparejamiento de los juegos
// que casan (ver el handler), así que las fichas abiertas dejarían de decir
// la verdad.
export const useScanSaves = (): UseMutationResult<SavesScanEntry[], Error, void, unknown> =>
  useInvalidatingMutation(
    () => window.api.saves.scanLibrary(),
    [queryKeys.games.all, queryKeys.saves.all],
  );

// El resultado de la última pasada de "Scan my games", respaldado por query
// en vez de vivir como useState en SavesScanSection: Ajustes es un Dialog de
// Radix, que DESMONTA su contenido al cerrarse — un useState se perdía sin
// más al cerrar y reabrir la ventana, tirando a la basura una pasada de ~9s
// aunque nada en la biblioteca hubiera cambiado. Sin queryFn de verdad (no
// hay "dame el último escaneo" en el main: escanear es bajo demanda, nunca
// de fondo, PARTIDAS-GUARDADAS.md §10.1) — el único que escribe aquí es
// SavesScanSection, con setQueryData tras cada scanLibrary() y tras cada
// toggle de una fila.
export const useSavesScanResults = (): UseQueryResult<SavesScanEntry[] | null, Error> =>
  useQuery({
    queryKey: queryKeys.savesLibraryScan.results,
    queryFn: () => Promise.resolve(null),
    // Nunca se dispara sola — con enabled:true, un remount con datos ya
    // frescos igual disparaba este queryFn vacío y los pisaba con nada.
    enabled: false,
    staleTime: Infinity,
    initialData: null,
  });

// The last bucket inventory read in this session, with when it was read
// (AJU-H11). Settings unmounts its sections when you leave; a useState lost a
// read that costs network operations, so it lives in the query cache for as
// long as the app is open. Written only by CloudInventorySection.
export type BucketInventoryRead = { inventory: CloudInventory; readAt: number };

export const useBucketInventory = (): UseQueryResult<BucketInventoryRead | null, Error> =>
  useQuery({
    queryKey: queryKeys.savesBucketInventory.latest,
    queryFn: () => Promise.resolve(null),
    enabled: false,
    staleTime: Infinity,
    gcTime: Infinity,
    initialData: null,
  });

export const useSetSaveBackupEnabled = (): UseMutationResult<
  boolean,
  Error,
  { gameId: GameId; enabled: boolean; ludusaviName?: string },
  unknown
> =>
  useInvalidatingMutation(
    ({
      gameId,
      enabled,
      ludusaviName,
    }: {
      gameId: GameId;
      enabled: boolean;
      ludusaviName?: string;
    }) => window.api.saves.setEnabled(gameId, enabled, ludusaviName),
    // games.all porque la columna vive en `games`; saves.all porque la
    // sección enseña el estado combinado.
    [queryKeys.games.all, queryKeys.saves.all],
  );

export const useDetectSaves = (): UseMutationResult<string | null, Error, GameId, unknown> =>
  useInvalidatingMutation(
    (gameId: GameId) => window.api.saves.detect(gameId),
    [queryKeys.games.all, queryKeys.saves.all],
  );

// Deshacer un emparejado automático — la vía de escape que faltaba cuando
// ludusavi casa con el juego equivocado, o con uno sin partidas locales que
// enseñar (ver SavesSection: el botón "Not the right game?").
export const useClearSaveDetection = (): UseMutationResult<boolean, Error, GameId, unknown> =>
  useInvalidatingMutation(
    (gameId: GameId) => window.api.saves.clearDetection(gameId),
    [queryKeys.games.all, queryKeys.saves.all],
  );

// Añadir/quitar carpetas propias. En un juego ya detectado se SUMAN a lo que
// ludusavi sabe (incluido su registro), no lo sustituyen.
export const useAddSaveFolder = (): UseMutationResult<
  AddSaveFolderResult,
  Error,
  { gameId: GameId; folder: string },
  unknown
> =>
  useInvalidatingMutation(
    ({ gameId, folder }: { gameId: GameId; folder: string }) =>
      window.api.saves.addFolder(gameId, folder),
    [queryKeys.games.all, queryKeys.saves.all],
  );

export const useRemoveSaveFolder = (): UseMutationResult<
  boolean,
  Error,
  { gameId: GameId; folder: string },
  unknown
> =>
  useInvalidatingMutation(
    ({ gameId, folder }: { gameId: GameId; folder: string }) =>
      window.api.saves.removeFolder(gameId, folder),
    [queryKeys.games.all, queryKeys.saves.all],
  );

export const useBackupNow = (): UseMutationResult<
  SavesBackupResult | null,
  Error,
  GameId,
  unknown
> =>
  useInvalidatingMutation(
    (gameId: GameId) => window.api.saves.backupNow(gameId),
    [queryKeys.saves.all],
  );

// Un preview NO cambia nada, así que invalidar tras él solo provocaría un
// refetch inútil justo cuando el usuario está mirando el diálogo. La
// invalidación la hace quien confirma (ver SavesSection).
export const useRestoreSave = (): UseMutationResult<
  RestoreResult,
  Error,
  RestoreRequestInput,
  unknown
> =>
  useInvalidatingMutation((request: RestoreRequestInput) => window.api.saves.restore(request), []);

export const useSetRestoreTarget = (): UseMutationResult<
  void,
  Error,
  { gameId: GameId; target: string | null },
  unknown
> =>
  useInvalidatingMutation(
    ({ gameId, target }: { gameId: GameId; target: string | null }) =>
      window.api.saves.setRestoreTarget(gameId, target),
    [queryKeys.saves.all],
  );

// Copia automática en marcha, para el juego que se esté mirando. Dos cosas a
// la vez y por eso vive en un solo hook: enseña la fase en la card y, cuando
// termina, invalida su estado — así la lista de versiones se actualiza sola
// sin cambiar de pantalla ni recargar nada.
//
// Es la ÚNICA suscripción viva de todo el módulo, y solo mientras hay una
// ficha abierta: sigue sin haber comprobaciones de fondo (§10bis.4). Aquí no
// se sondea nada, es el main quien avisa cuando de verdad pasa algo.
const DONE_FLASH_MS = 5000;

export const useSaveBackupActivity = (gameId: GameId): SavesActivityEvent | null => {
  const queryClient = useQueryClient();
  // El evento ENTERO, no solo la fase: un "no se pudo hacer la copia" sin
  // decir por qué no sirve para nada — ni al usuario ni para diagnosticarlo
  // después.
  const [activity, setActivity] = useState<SavesActivityEvent | null>(null);
  // Saltar de un juego a otro no puede heredar el aviso del anterior. Se
  // limpia AJUSTANDO ESTADO DURANTE EL RENDER (el patrón de react.dev que
  // usa el resto de la app), no dentro del efecto: hacerlo en el efecto
  // pinta primero un fotograma con el aviso del juego equivocado.
  const [seenGameId, setSeenGameId] = useState(gameId);
  if (seenGameId !== gameId) {
    setSeenGameId(gameId);
    setActivity(null);
  }

  useEffect(() => {
    let flashTimer: ReturnType<typeof setTimeout> | undefined;

    const unsubscribe = window.api.saves.onActivity((event) => {
      if (event.gameId !== gameId) return;
      // Cancela un flash de "hecho" pendiente antes de pintar nada: si empieza
      // una segunda copia antes de que dispare el flash de la primera, ese
      // timer heredado borraría el progreso de la segunda a media subida.
      clearTimeout(flashTimer);
      setActivity(event);

      if (event.phase === 'done') {
        queryClient.invalidateQueries({ queryKey: queryKeys.saves.game(gameId) });
        queryClient.invalidateQueries({ queryKey: queryKeys.saves.usage });
      }
      // A failure can be the engine gone missing while the app is open
      // (PAR-H10): the status that greys out the tab is asked for again.
      if (event.phase === 'failed') {
        queryClient.invalidateQueries({ queryKey: queryKeys.saves.status });
      }
      if (event.phase === 'done' || event.phase === 'skipped') {
        // El "hecho" se retira solo: es un acuse de recibo, no un estado.
        // Dejarlo fijo obligaría a cerrar la ficha para quitarlo de en medio.
        flashTimer = setTimeout(() => setActivity(null), DONE_FLASH_MS);
      }
    });

    return () => {
      clearTimeout(flashTimer);
      unsubscribe();
    };
  }, [gameId, queryClient]);

  return activity;
};

export const useDeleteSaveBackup = (): UseMutationResult<
  boolean,
  Error,
  { backupId: SaveBackupId; gameId: GameId },
  unknown
> =>
  useInvalidatingMutation(
    ({ backupId, gameId }: { backupId: SaveBackupId; gameId: GameId }) =>
      window.api.saves.deleteBackup(backupId, gameId),
    [queryKeys.saves.all],
  );
