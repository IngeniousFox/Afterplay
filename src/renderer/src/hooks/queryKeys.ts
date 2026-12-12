import type { GetSgdbImagesInput, SessionsFilter } from '../../../shared/types';
import type { GameId } from '../../../shared/entityIds';

// Un filtro del diario como trozo de clave serializable (fechas en ms).
const sessionsFilterKey = (filter: SessionsFilter) =>
  [
    filter.gameId,
    filter.deviceId,
    filter.from?.getTime() ?? null,
    filter.to?.getTime() ?? null,
  ] as const;

// TanStack Query invalida por PREFIJO: invalidar ['games'] invalida también
// ['games', 'detail', 5], ['games', 'planned']... cualquier key que empiece igual.
// Por eso casi ninguna mutation necesita saber la key exacta de lo que
// afecta — con invalidar games.all (['games']) ya cascada a todo lo demás.
//
// EL PRECIO DE ESA COMODIDAD, medido sobre la biblioteca real (994 juegos):
// invalidar ['games'] con la app abierta cuesta getGames (8,8 ms y 186 KB de
// 333 filas cruzando el IPC) + getPlannedGames (14 ms, 893 KB) + la ficha
// abierta. La lista de la biblioteca está montada en TODAS las pantallas (la
// tarjeta de Now playing vive en el shell de MiddleColumn), así que ese refetch
// no se lo ahorra nadie por estar en otra sección. Merece la pena para lo que
// de verdad toca varias tablas; para un cambio de UNA columna que solo lee UNA
// consulta, no — ver invalidatePlanPinned en hooks/games.ts, que es el caso
// donde ya se notaba.
export const queryKeys = {
  games: {
    all: ['games'] as const,
    // La ficha lleva su propio segmento ('detail') delante del id: con el id
    // pegado al prefijo, ['games', id] compartía posición con 'planned' y
    // 'plannedExtras', y lo único que las distinguía era que el id fuese un
    // número — algo que deja de ser cierto con los ids de texto de la 2.0
    // (AFTERPLAY-2.0.md §15.5). Sigue colgando del prefijo ['games'].
    detail: (id: GameId | null) => ['games', 'detail', id] as const,
    // El prefijo de TODAS las fichas (para marcar las cacheadas sin saber el id).
    detailAll: ['games', 'detail'] as const,
    // Bajo el prefijo ['games'] a propósito: cualquier mutation que ya
    // invalide games.all refresca también la lista del Plan sin tocarla.
    planned: ['games', 'planned'] as const,
    // La key del canal de extras. Bajo el prefijo ['games'] para heredar las
    // mismas invalidaciones anchas que la lista (mutations + watcher), pero
    // FUERA del prefijo de games.planned a propósito: fijar y reordenar Up next
    // solo invalidan la lista escueta (planPinnedAt vive allí), y arrastrar los
    // 591 KB de extras en cada pin sería recrear el problema que este canal
    // arregla (ver invalidatePlanPinned en hooks/games.ts).
    //
    // Vivía suelta dentro de games.ts, y por eso está aquí: era la única key
    // de la app fuera de este censo, así que quien venía a decidir si una
    // mutation nueva tiene que refrescar los extras del Plan no la veía. De
    // paso queda escrito lo que hoy solo se cumplía por suerte: el predicate
    // de useSetSessionNote (hooks/sessions.ts) filtra ['games', 'detail', …], y
    // esta key lleva otro segmento en esa posición — no entra, que es lo correcto
    // (una nota de sesión no toca nada de lo que viaja en los extras).
    plannedExtras: ['games', 'plannedExtras'] as const,
    // En qué dispositivos está instalado el juego y si el ejecutable de este
    // PC sigue en su sitio (§11.3, §11.4). Bajo ['games'] para que se relea
    // con cada aviso de cambios (un sync que trae una instalación, una ruta
    // editada); y como comprueba el DISCO, también al volver a la ventana.
    installInfo: (id: GameId | null) => ['games', 'installInfo', id] as const,
    linuxLaunchInfo: (executablePath: string) =>
      ['games', 'linuxLaunchInfo', executablePath] as const,
  },
  sessions: {
    all: ['sessions'] as const,
    // Bajo el prefijo ['sessions'] a propósito — cualquier invalidación de
    // sessions.all (el aviso 'data:changed') refresca también la bandeja.
    pending: ['sessions', 'pending'] as const,
    // Las lecturas acotadas de sesiones (F-41; ninguna pantalla pide todas).
    // Cuelgan de ['sessions'] a propósito, igual que la bandeja: el dominio
    // 'sessions' las refresca, y 'games' y 'playthroughs' también (un juego
    // borrado o una fusión de playthroughs cambian qué sesiones están vivas).
    open: ['sessions', 'open'] as const,
    game: (gameId: GameId | null) => ['sessions', 'game', gameId] as const,
    // Un rango por sus extremos en ms: la clave tiene que ser serializable y
    // dos Date iguales no son el mismo objeto.
    range: (from: Date, to: Date) => ['sessions', 'range', from.getTime(), to.getTime()] as const,
    // El diario de la pestaña Sessions y su resumen, por filtro (fechas en ms).
    journal: (filter: SessionsFilter) =>
      ['sessions', 'journal', ...sessionsFilterKey(filter)] as const,
    summary: (filter: SessionsFilter) =>
      ['sessions', 'summary', ...sessionsFilterKey(filter)] as const,
    // La fachada del edificio de Sesiones (sesiones en ligero y sus logros).
    lights: (filter: SessionsFilter) =>
      ['sessions', 'lights', ...sessionsFilterKey(filter)] as const,
  },
  // Lo que el main calcula agregando sesiones, eventos de estado y juegos
  // (§15.6, F-41): el resumen de las gráficas y las carátulas del Journey. Raíz
  // propia porque dependen de CINCO dominios (sesiones, juegos, playthroughs,
  // eventos de estado y gasto), y domainQueryKeys.ts las cuelga de todos.
  stats: {
    all: ['stats'] as const,
    sessions: ['stats', 'sessions'] as const,
    journey: ['stats', 'journey'] as const,
    journeyTimeline: ['stats', 'journeyTimeline'] as const,
    // El mismo resumen con las sesiones de un dispositivo (filtro Device).
    deviceSessions: (deviceId: string) => ['stats', 'sessions', 'device', deviceId] as const,
    // Los hechos compartidos de las tarjetas (stats:getInsights). Además de los
    // cinco dominios de stats.all, lo refrescan plan, achievements y devices
    // (ver domainQueryKeys).
    insights: ['stats', 'insights'] as const,
    // «Tu ADN de jugador»: el perfil guardado y si se ha quedado viejo. Bajo
    // ['stats'] para que el aviso de cambios recalcule el «desactualizado».
    playerDna: ['stats', 'playerDna'] as const,
  },
  emulators: {
    all: ['emulators'] as const,
  },
  // Los dispositivos que conoce la base (§10.8, §11.4): "Playing on PC-A",
  // "Installed on". Cambian por sync (un PC nuevo, un renombrado), así que los
  // invalida el dominio 'devices' del aviso 'data:changed'.
  devices: {
    all: ['devices'] as const,
  },
  // Las dos preguntas de la ficha sobre los playthroughs en curso (§10.7).
  // Cuelgan de ['games'] a propósito: cualquier cambio de juegos (una fusión,
  // un playthrough que llega por sync) las refresca también.
  playthroughs: {
    concurrent: (gameId: GameId | null) => ['games', 'concurrent', gameId] as const,
  },
  spend: {
    all: ['spend'] as const,
  },
  stateEvents: {
    all: ['stateEvents'] as const,
  },
  // Partidas guardadas. `game(id)` cuelga del prefijo ['saves'] a propósito:
  // cualquier mutation que invalide saves.all refresca también la sección
  // abierta del juego que se esté mirando.
  saves: {
    all: ['saves'] as const,
    status: ['saves', 'status'] as const,
    legal: ['saves', 'legal'] as const,
    usage: ['saves', 'usage'] as const,
    // Dentro del árbol a propósito, al revés que savesLibraryScan de abajo, y
    // asumiendo el refetch de más que eso implica: el porqué (y el precio)
    // está escrito entero en useLocalBackupsUsage.
    localUsage: ['saves', 'localUsage'] as const,
    identityNeeded: ['saves', 'identityNeeded'] as const,
    installIdentity: ['saves', 'installIdentity'] as const,
    game: (gameId: GameId) => ['saves', 'game', gameId] as const,
  },
  // El resultado del escaneo de "Game saves" en Ajustes — FUERA del árbol de
  // saves.* a propósito: no tiene queryFn de verdad (no hay "dame el último
  // escaneo" en el main, ver useSavesScanResults), así que si viviera bajo
  // saves.all, cualquiera de las muchas mutations que invalidan ese prefijo
  // entero (backup, detect, restore...) lo marcaría "stale" y el próximo
  // remount lo pisaría con el hueco vacío en vez de conservar el escaneo.
  savesLibraryScan: {
    results: ['savesLibraryScan', 'results'] as const,
  },
  // The last "Read the bucket" and when it was read (AJU-H11). Outside saves.*
  // for the same reason as the scan above: no queryFn, only setQueryData.
  savesBucketInventory: {
    latest: ['savesBucketInventory', 'latest'] as const,
  },
  igdb: {
    search: (query: string) => ['igdb', 'search', query] as const,
    // El respaldo de la tienda de Steam, bajo el mismo prefijo: es la misma
    // pregunta del mismo buscador, solo que a otro catálogo.
    steamSearch: (query: string) => ['igdb', 'steamSearch', query] as const,
    details: (igdbId: number | null) => ['igdb', 'details', igdbId] as const,
    // Los juegos de una saga. La key es la lista de colecciones YA ordenada
    // (ver useCollectionGames): la misma pregunta, una sola entrada.
    collection: (collectionIds: number[]) => ['igdb', 'collection', collectionIds] as const,
  },
  // El radar de secuelas (PLAN-TO-PLAY.md 4): los descubrimientos de la
  // pasada semanal, que alimentan la segunda fuente del horizonte del Plan.
  radar: {
    all: ['radar'] as const,
  },
  // El cuaderno del compañero (notas y pronósticos, §15.10). Sin consultas
  // todavía: la raíz existe para que un sync que las cambie ya sepa qué
  // invalidar cuando llegue la pantalla (fase 3).
  notebook: {
    all: ['notebook'] as const,
  },

  // Datos externos de la biblioteca (PLAN-TO-PLAY.md 5): el estado que
  // pinta la tarjeta de Ajustes. Los datos en si no viven aqui — van en la
  // fila de cada juego, bajo ['games'].
  external: {
    status: ['external', 'status'] as const,
    // El ultimo evento de progreso de la pasada. No es una query de verdad
    // (no hay nada que "pedir": su unico origen es el evento del main) — vive
    // en la cache porque la cache SOBREVIVE a los desmontajes, que es justo
    // lo que le faltaba al estado local: cerrar Ajustes o cambiar de pantalla
    // no puede perder de vista una pasada que dura minutos.
    activity: ['external', 'activity'] as const,
  },
  hltb: {
    times: (title: string, releaseYear: number | null) => ['hltb', title, releaseYear] as const,
  },
  sgdb: {
    images: (input: GetSgdbImagesInput) => ['sgdb', 'images', input] as const,
  },
  scan: {
    folders: ['scan', 'folders'] as const,
    // Sin las carpetas dentro de la key: el resultado ya no depende de lo
    // que se le pase al escaneo, sale de una caché en el main que el propio
    // main mantiene al día (scan/watcher.ts). Cambiar las carpetas invalida
    // esta key a mano, igual que hace el aviso 'scan:changed'.
    results: ['scan', 'results'] as const,
  },
  // Curiosidades de juego (modo ambiente). `status` bajo el mismo prefijo:
  // invalidar curiosities.all refresca también la tarjeta de Ajustes.
  curiosities: {
    all: ['curiosities'] as const,
    status: ['curiosities', 'status'] as const,
  },
  // Recaps del Loop (AFTERPLAY-LOOP.md §3) — misma gramática que curiosities:
  // `status` bajo el prefijo para que invalidar memories.all refresque
  // también la tarjeta de Ajustes.
  memories: {
    all: ['memories'] as const,
    status: ['memories', 'status'] as const,
    rewritePlan: ['memories', 'rewritePlan'] as const,
  },
  // Logros (LOGROS.md) — misma gramática: `game(id)` y `status` cuelgan del
  // prefijo para que invalidar achievements.all los refresque de una vez.
  achievements: {
    all: ['achievements'] as const,
    status: ['achievements', 'status'] as const,
    game: (gameId: GameId | null) => ['achievements', 'game', gameId] as const,
    // Bajo el prefijo ['achievements'] a propósito: la invalidación de la
    // raíz (useAchievementsActivitySync) la refresca sin saber que existe.
    // El año en la key: cada filtro de Stats es su propia consulta cacheada.
    overview: (year: number | 'all') => ['achievements', 'overview', year] as const,
    sessionUnlocks: ['achievements', 'sessionUnlocks'] as const,
  },
  // El sync 2.0 de este PC (Ajustes → Connections → Sync): el estado del
  // emparejado y del último ciclo.
  sync: {
    status: ['sync', 'status'] as const,
  },
  // Caché local de imágenes (Ajustes → Images). Solo el peso en disco: las
  // imágenes en sí no pasan por TanStack Query, las resuelve useImageSrc.
  images: {
    usage: ['images', 'usage'] as const,
  },
  settings: {
    openAtLogin: ['settings', 'openAtLogin'] as const,
    timeFormat: ['settings', 'timeFormat'] as const,
    tvSounds: ['settings', 'tvSounds'] as const,
    recapVoice: ['settings', 'recapVoice'] as const,
    libraryCoverSize: ['settings', 'libraryCoverSize'] as const,
    ambientIdleMinutes: ['settings', 'ambientIdleMinutes'] as const,
    talk: ['settings', 'talk'] as const,
    overlayEnabled: ['settings', 'overlayEnabled'] as const,
    overlayShortcut: ['settings', 'overlayShortcut'] as const,
    overlayShortcutStatus: ['settings', 'overlayShortcutStatus'] as const,
    backupIntervalHours: ['settings', 'backupIntervalHours'] as const,
    backupCount: ['settings', 'backupCount'] as const,
    credentials: ['settings', 'credentials'] as const,
    saveStorageProvider: ['settings', 'saveStorageProvider'] as const,
    storageCheck: ['settings', 'storageCheck'] as const,
    keyHealth: ['settings', 'keyHealth'] as const,
    syncFailure: ['settings', 'syncFailure'] as const,
  },
  // La versión instalada — el pie de Ajustes. No cambia nunca en caliente
  // (solo con una actualización que reinicia la app), por eso vive fuera de
  // settings.*: no es un ajuste, es un dato de fábrica del propio binario.
  window: {
    version: ['window', 'version'] as const,
  },
  // «Ask your library» de la paleta: solo si hay clave. Se vuelve a preguntar
  // cada vez que se abre la paleta (staleTime 0), por si se acaba de poner.
  askLibrary: {
    status: ['askLibrary', 'status'] as const,
  },
  // Plan > Upcoming: el calendario guardado, el estado de su pasada y las
  // plataformas que este PC quiere ver. No cuelga de ningún dominio de datos:
  // es información pública que solo cambia con una pasada nueva.
  upcoming: {
    feed: ['upcoming', 'feed'] as const,
    status: ['upcoming', 'status'] as const,
    platforms: ['upcoming', 'platforms'] as const,
  },
};
