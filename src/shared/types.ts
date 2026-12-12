import type { LinuxLaunchSettings } from './linuxLaunch';
import type { DatePrecision, EventDatePrecision } from './dateTypes';
import type {
  AchievementId,
  EmulatorId,
  EntityId,
  EntityIdLike,
  GameId,
  IterationId,
  RadarGameId,
  SessionId,
  StateEventId,
} from './entityIds';
import type { Moment } from './memory/moments';
import type { MoneyTotals } from './format';
export type {
  DatePrecision,
  EventDatePrecision,
  StateEventDatePrecision,
  TimeFormat,
} from './dateTypes';

// Las entidades y los inputs del IPC viven en dto.ts, declarados a mano: shared/
// ya no importa del esquema de Drizzle (F-42). Se reexportan aquí para que los
// cientos de imports existentes de shared/types sigan funcionando igual.
//
// Como en dto.ts, los tipos de aquí que llevan ids de entidad son genéricos en
// su representación (`Id`, por defecto `EntityId`; ver entityIds.ts) y la
// propagan a los tipos anidados: `GameDetail<string>` lleva playthroughs,
// sesiones y eventos de ids de texto. Sin parámetro, lo de siempre.
import type {
  GameRow,
  Iteration,
  SchemaFields,
  Session,
  SessionOwnership,
  SessionStartedBy,
  SpendEvent,
  StateEvent,
  StateEventPrecision,
  WritableStateEventType,
} from './dto';

export type {
  AddSpendEventInput,
  AddStateEventInput,
  CreateEmulatorInput,
  CreateIterationInput,
  Emulator,
  GameRow,
  Iteration,
  SaveBackupRow,
  Session,
  SpendEvent,
  StateEvent,
  UpdateGamePatch,
  UpdateIterationPatch,
  WritableStateEventType,
} from './dto';

// Partidas guardadas (PARTIDAS-GUARDADAS.md) — la fuente es
// main/saves/contracts.ts, igual que igdb/hltb/sgdb reexportan la suya.
export type {
  CloudFolder,
  CloudInventory,
  CloudMachine,
  DuplicateResolution,
  IdentityCheck,
  InstallIdentityStatus,
  LocalBackupsUsage,
  LocalSave,
  RecoveryResult,
  RestoreMode,
  RestorePlanFile,
  RestoreRequestInput,
  RestoreResult,
  SaveBackupsUsage,
  SaveSyncState,
  SaveSyncStatus,
  SaveTip,
  SavesActivityEvent,
  SavesBackupResult,
  SavesGameState,
  SavesLocalState,
  SavesQueuedEvent,
  SavesScanEntry,
  SavesStatus,
} from '../main/saves/contracts';

// Escaneo de carpetas del modo "Scan your folders" (Add Game).
export type { ScanCandidate, ScannedFolder, ScanReport } from '../main/scan/contracts';

// Resultado del buscador de la tienda de Steam — el respaldo del alta cuando
// IGDB no tiene el juego (steam/store.ts).
export type { SteamSearchResult } from '../main/steam/store';

// Los inputs de escritura derivados de las tablas (crear/editar juego,
// playthrough, evento, gasto, emulador) son ahora listas cerradas en dto.ts.
// CreateGameInput ya no está en shared: el renderer nunca lo mandaba (el alta
// va por CreateGameWithDetailsInput) y el main tiene su forma de INSERT propia
// en main/db/writeTypes.ts.

// Sesión de emulador pendiente de asignar (bandeja "Pending" de la vista de
// Sesiones) — con el nombre del emulador ya resuelto para pintarla.
export type PendingSession<Id extends EntityIdLike = EntityId> = {
  id: SessionId<Id>;
  emulatorId: EmulatorId<Id>;
  emulatorName: string;
  startedAt: Date;
  endedAt: Date | null;
  durationSec: number | null;
  /**
   * The PC that recorded it (P2-H3): the device filter of Sessions keeps a
   * pending session on its own PC. Absent in the 1.x reading.
   */
  deviceId?: string | null;
};

// Corrección de una entrada del historial (lápiz de HistoryList, y las
// fechas/desenlace del Edit desde el modelo v2 — los eventos SON las fechas
// de los playthroughs). Cambiar el `type` está reservado a corregir el
// DESENLACE de un playthrough manual (Beaten → Dropped) desde Edit: ahí no
// es "reescribir el pasado", es corregir un registro tecleado — el mismo
// criterio que siempre aplicó a las fechas.
//
// Genérico en el id aunque no lleve ninguno: la representación dice de qué
// esquema es la escritura (ver dto.ts). Con texto (2.0), como
// `AddStateEventInput`: sin 'plan_to_play' y con la precisión 'unknown'.
export type UpdateStateEventPatch<Id extends EntityIdLike = EntityId> = {
  type?: WritableStateEventType<Id>;
  occurredAt?: Date;
  datePrecision?: StateEventPrecision<Id>;
  note?: string | null;
};

export type UpdateSpendEventPatch = {
  amount?: number;
  occurredAt?: Date;
  datePrecision?: EventDatePrecision;
  note?: string | null;
};

// De dónde se da de alta un juego. La segunda forma es para los que existen
// en Steam y que IGDB todavía no tiene (ver steam/store.ts).
// `byHand` (decision of 2026-12-02): a game added by hand, with no catalogue
// at all — the string is its title. It is born with no cover and no catalogue
// data (igdbId and steamAppId null, like an emulated or imported game), and
// can be linked to IGDB later from its page («Find it in the catalogue»).
export type GameSource = { igdbId: number } | { steamAppId: number } | { byHand: string };

/** What «Find it in the catalogue» did (games:linkToCatalog). */
export type CatalogLinkResult =
  | { status: 'linked' }
  /** Another game of yours already is that catalogue entry. */
  | { status: 'taken'; title: string }
  /** The catalogue no longer has that entry. */
  | { status: 'not-found' }
  /** The game is gone or was linked meanwhile. */
  | { status: 'skipped' };

// El juego ELEGIDO en el buscador del alta, venga de donde venga. Unifica los
// dos catálogos que hoy alimentan ese buscador —IGDB y, cuando IGDB no lo
// tiene, la tienda de Steam— en la única forma que el formulario necesita.
//
// Se lleva `source` en vez de un igdbId suelto justo para eso: a partir de la
// elección, el resto del alta no vuelve a preguntarse de dónde salió.
export type SelectedGame = {
  source: GameSource;
  title: string;
  coverUrl: string | null;
  releaseYear: number | null;
  platforms: string[];
  genres: string[];
  summary: string | null;
};

// El igdbId de una selección, o null si vino de Steam — lo piden las piezas
// que solo saben hablar con IGDB (el CoverPicker, el detalle).
export const selectedIgdbId = (selected: SelectedGame): number | null =>
  'igdbId' in selected.source ? selected.source.igdbId : null;

// Input del guardado atómico del modal de añadir juego (Bloque 2F). Va en
// una sola llamada porque el main resuelve TODO lo que hace falta de fuera
// (detalle de IGDB, tiempos de HLTB, id de SteamGridDB) y escribe game +
// iteration + spendEvent + log de estados inicial dentro de una única
// transacción — así no puede quedar un juego "a medias" si algo falla a
// mitad de camino.
export type CreateGameWithDetailsInput = {
  // De dónde sale la ficha. Excluyentes: o el juego viene de IGDB (lo normal)
  // o de Steam (los recién anunciados que IGDB todavía no tiene). Nunca los
  // dos — ver EnrichmentSource en resolveGameEnrichment.ts.
  source: GameSource;
  endless: boolean;
  // EMULADORES.md §5 — checkbox "Emulated game" del modal: sin .exe propio
  // que vigilar (el campo se oculta), sesiones vía asignación manual.
  isEmulated: boolean;
  iteration: {
    playedPlatform: string;
    origin: string;
    format: 'digital' | 'physical';
  };
  hoursPlayed: number | null;
  // Estructurado desde el picker de fecha+precisión del renderer — ya no hay
  // texto libre que adivinar en el main. Solo tiene sentido si endless es
  // false (el modal oculta estos dos campos para juegos endless).
  started: { date: Date; precision: DatePrecision } | null;
  finished: { date: Date; precision: DatePrecision } | null;
  // Vocabulario de la DB (StateEvent['type']), no el de la UI — el renderer
  // ya traduce la opción elegida en el dropdown antes de mandarla. null =
  // sin estado inicial (juego normal que se añade como Unplayed).
  initialStatus: StateEvent['type'] | null;
  note: string | null;
  // Notas generales del juego — independientes del note de arriba (que
  // cuelga del stateEvent inicial). Un desplegable propio en el modal, no
  // atado a si se marcó "jugado antes" ni a si hay estado inicial.
  gameNotes: string | null;
  moneySpent: number | null;
  // Cuándo se compró — solo tiene sentido con moneySpent puesto. null =
  // "hoy" a nivel de UI, pero se manda explícito desde el renderer (no un
  // default silencioso aquí en el main).
  moneySpentDate: { date: Date; precision: DatePrecision } | null;
  executablePath: string | null;
  // Elegidos a mano en el CoverPicker (SPEC 4.6) — null significa "sin
  // elección propia", el main usa su propio default (detail.covers[0]/
  // heroes[0], la primera candidata de IGDB) igual que hacía antes de que
  // existiera el picker.
  coverUrl: string | null;
  heroUrl: string | null;
  // Igual que coverUrl/heroUrl: null = "sin elección propia", el main busca
  // el id él solo (mismo criterio nombre+año que siempre). Puesto a mano =
  // se usa ESE id tal cual, sin buscar — para cuando el auto-match falla o
  // el usuario ya sabe cuál es el juego correcto en SteamGridDB.
  steamGridDbId: number | null;
  // null/omitido: usar el App ID detectado. Número: fijar ese ID manualmente.
  steamAppIdOverride?: number | null;
  // Carpeta de instalación + su tamaño ya calculado (ver dialog:pickDirectory)
  // — null si no se eligió ninguna al añadir el juego.
  installDirectory: string | null;
  installSizeBytes: number | null;
};

// Sección Plan to Play — alta reducida: un juego planeado no tiene
// playthrough real todavía (ni plataforma, ni gasto, ni exe), solo el juego
// del catálogo + tus notas + la nota del historial ("por qué lo planeo").
export type CreatePlannedGameInput = {
  source: GameSource;
  note: string | null;
  gameNotes: string | null;
  coverUrl: string | null;
  heroUrl: string | null;
  steamGridDbId: number | null;
};

// Pasar un juego planeado a la biblioteca de verdad: mismos datos que el
// alta normal (el modal de Add Game se abre prellenado) pero sobre el juego
// YA existente — nada de borrar y recrear, el historial (incluida la
// entrada de "Plan to Play") se conserva.
export type PromotePlannedGameInput<Id extends EntityIdLike = EntityId> = Omit<
  CreateGameWithDetailsInput,
  'source'
> & {
  gameId: GameId<Id>;
};

// Resultado del picker de carpeta (Install directory, Add/Edit game) — el
// tamaño ya viene calculado desde el main, no hace falta un segundo viaje.
export type DirectoryPickResult = { path: string; sizeBytes: number };

// Lo que el main dice de una ruta de ejecutable escrita o elegida
// (main/lib/executableShortcut.ts, ALT-24). 'shortcut': era un acceso directo
// de Windows a un .exe y vale su destino; los otros dos 'shortcut-…' no se
// aceptan. Fuera de Windows, siempre 'ok'.
export type ExecutableCheck =
  | { kind: 'ok' }
  | { kind: 'shortcut'; target: string }
  | { kind: 'shortcut-unreadable' }
  | { kind: 'shortcut-not-executable'; target: string }
  // Un acceso directo a un .exe que ya no existe (un juego desinstalado): no vale.
  | { kind: 'shortcut-target-missing'; target: string }
  // Una ruta que ahora mismo no existe en este PC. NO bloquea: el juego puede
  // estar en un disco desenchufado. El formulario lo dice y deja guardar.
  | { kind: 'missing' };

// games:lookUpSteamAppId (V19-5): after the id is saved, the editor asks the
// Steam store about it so it can say what it knows. 'found' = the store has a
// page for it; 'not_found' = Steam answered and has none; 'unreachable' =
// Steam did not answer (no network, down, too slow).
export type SteamAppIdLookup = 'found' | 'not_found' | 'unreachable';

// Botón Play — lanzar el .exe de este PC (games:launchExecutable, por gameId). 'missing'
// cuando la ruta guardada ya no existe (se movió/desinstaló el juego desde
// que se guardó); 'error' para cualquier otro fallo al abrirlo (shell.openPath
// devuelve un mensaje descriptivo, ej. permisos).
export type LaunchExecutableResult =
  // `alreadyRunning`: el juego ya estaba en marcha en este PC y no se lanzó
  // otra instancia (BIB-H12); la sesión se abre igual y se sigue ese proceso.
  | { ok: true; alreadyRunning?: true }
  | { ok: false; reason: 'missing' }
  // El juego no tiene instalación en ESTE PC (§11.4): el main resuelve la ruta
  // por `gameId` y no hay ninguna que abrir.
  | { ok: false; reason: 'not_installed' }
  | { ok: false; reason: 'error'; message: string };

export type {
  CollectionGame,
  CollectionGameEdition,
  ExternalDataStatus,
  ExternalRefreshEvent,
  ExternalRefreshSummary,
  GameExternalData,
  GameFullRefreshResult,
  GameRatings,
  IgdbGameDetail,
  IgdbSearchResult,
  RatingsRefreshResult,
  ReleaseDatePrecision,
  SteamTag,
} from '../main/igdb/types';
import type {
  ReleaseDatePrecision as ReleaseDatePrecisionValue,
  SteamTag as SteamTagValue,
} from '../main/igdb/types';

export type { HltbTimes } from '../main/hltb/types';

// SteamGridDB (Bloque 2C-ter) — igual, la fuente es main/sgdb/types.ts.
export type { GetSgdbImagesInput, SgdbImages } from '../main/sgdb/types';

// Caché local de imágenes (Bloque 2C-quater) — la fuente es main/images/cache.ts.
export type { ImageCacheType } from '../main/images/cache';
import type { ImageCacheType as ImageCacheFolder } from '../main/images/cache';

// Lo que ocupa esa caché en tu disco, para la tarjeta de Ajustes. "Unused" =
// ficheros a los que ya no apunta ninguna carátula, hero ni icono de logro
// de la base de datos (más las capturas al completo, que se rehacen solas al
// abrir una ficha y no dejan rastro por el que reconocerlas).
export type ImageCacheUsage = {
  totalBytes: number;
  totalFiles: number;
  unusedBytes: number;
  unusedFiles: number;
  // Cuántas imágenes distintas usa la biblioteca — el tamaño de la pasada
  // que hará el botón de redescargar.
  usedImages: number;
  byType: { type: ImageCacheFolder; bytes: number; files: number }[];
};

// Progreso de la redescarga. Mismo contrato que el resto de pasadas largas
// de la app: eventos por un canal aparte, no la respuesta del invoke.
export type ImageRedownloadEvent = {
  running: boolean;
  done: number;
  total: number;
  failed: number;
};

export type GameListItem<Id extends EntityIdLike = EntityId> = {
  id: GameId<Id>;
  // Identidad en el catálogo de IGDB — aquí para que el buscador de Add Game
  // reconozca qué resultados ya están en tu Plan to play y te lleve a
  // promocionarlos en vez de darlos de alta por segunda vez.
  igdbId: number | null;
  // Y la identidad en STEAM, por el mismo motivo y para el mismo buscador.
  //
  // Hacía falta porque el respaldo de Steam (SteamFallback) devuelve juegos
  // que IGDB todavía no tiene, o sea con `igdbId` null: el cruce por igdbId no
  // podía reconocerlos NUNCA, ni aunque el juego estuviera ya en tu Plan. El
  // caso real fue "Enter the kOS", añadido desde el móvil y ofrecido otra vez
  // por el buscador del escritorio como si fuera nuevo.
  steamAppId: number | null;
  title: string;
  coverUrl: string | null;
  // Para la cara trasera de la card de la biblioteca (flip al pasar el
  // ratón) — null si el juego no tiene hero elegido.
  heroUrl: string | null;
  // Solo para el Genre Radar (Bloque 5E) — se usa genres[0] como género
  // "principal" del juego, igual que officialPlatforms?.[0] en otros sitios.
  genres: string[] | null;
  // EMULADORES.md — alimenta el filtro del modal de asignación de sesiones
  // pendientes (solo juegos emulados pueden recibirlas).
  isEmulated: boolean;
  // SPEC 10.8 — juegos sin final (roguelikes, simuladores, servicio). Aquí
  // solo para el filtro "Endless" de las columnas de navegación.
  endless: boolean;
  // Para el donut de "edad" de los juegos jugados (estilo resumen anual de
  // Steam): nuevos vs 1-5 / 5-10 / 10+ años respecto al año filtrado.
  releaseYear: number | null;
  totalHours: number;
  // Cuándo entró en Afterplay — el gráfico Backlog Flow de Stats acumula
  // altas por mes contra completados por mes.
  addedAt: Date;
  // El sello del promote (null = nunca fue un Plan to Play, o se promocionó
  // antes de existir la columna): el Journey lo usa junto a addedAt para
  // descartar el papeleo de promocionar como si fuera un hito (ver
  // isAddedAtArtifact en shared/playthroughState).
  promotedAt: Date | null;
  // Main Story de HowLongToBeat — para el "You vs HLTB" de Stats (tus horas
  // frente al tiempo oficial en juegos completados). Null si HLTB no lo
  // tenía al enriquecer el juego.
  hltbMain: number | null;
  // Los otros dos tramos, para la barra de tres tramos del overlay in-game
  // (el mismo dibujo que la card de la ficha, OVERLAY.md §7).
  hltbMainExtras: number | null;
  hltbCompletionist: number | null;
  // Para el botón Play del hero de TvHome (BIG-PICTURE.md §5.1) — lanzar el
  // último juego sin pasar por la ficha. Null si no hay exe configurado (o
  // es un juego emulado, que no tiene propio).
  executablePath: string | null;
  // Playthroughs con horas manuales ("I played this before"), con el año al
  // que atribuirlas: el de su fecha de fin (o la de inicio si no hay fin), o
  // null si el playthrough no tiene ninguna fecha. Las vistas por año de
  // Stats las suman al año que toca — sin esto, esas horas solo existían
  // dentro de totalHours y desaparecían al filtrar por año. Se SUMAN a las
  // sesiones trackeadas de ese mismo playthrough, nunca las reemplazan: son
  // tiempos disjuntos (ver resolveIterationHours). El iterationId sirve para
  // emparejar cada bloque de horas manuales con su playthrough — lo usa el
  // "You vs HowLongToBeat", que compara UN playthrough concreto.
  manualIterations: { iterationId: IterationId<Id>; hours: number; year: number | null }[];
  currentState: StateEvent['type'] | null;
  // Cuándo se tocó por última vez, para el orden "Last played" de las
  // columnas de navegación. Sale de la última SESIÓN; si el juego no tiene
  // ninguna (jugado antes del tracking, o solo marcado a mano), cae al
  // último evento de estado. null si no hay ni una cosa ni la otra.
  lastPlayedAt: Date | null;
  isLive: boolean;
  // startedAt de la sesión abierta, para el contador en vivo de la card
  // (SPEC 10.7) — null si isLive es false.
  liveSince: Date | null;
  // La última señal sincronizada de esa misma sesión (`lastSeenAt`): con una
  // de otro dispositivo, dice si sigue en marcha o calla (SYN-H10). Opcional,
  // como `liveDeviceId`.
  liveLastSeenAt?: Date | null;
  sessionCount: number;
} & SchemaFields<
  Id,
  {
    // El dispositivo de la sesión en vivo (§10.8): el de ESTE PC si hay una
    // propia abierta, y si no el de la abierta de otro. Null sin sesión en
    // vivo. Con `liveSince` es siempre la misma sesión.
    // Opcional: los canales sin sesiones en vivo (el Plan) no lo llevan.
    liveDeviceId?: string | null;
  }
>;

// ── La lista del Plan viaja en DOS canales ─────────────────────────────────
//
// games:getPlanned era EL payload más gordo de la app: 661 planeados × 928 KB
// por cada 'data:changed', y el 63% eran campos que SOLO mira la pantalla
// del Plan (summary 220 KB, steamTags 171 KB, las seis notas 85 KB, heroUrl
// 47 KB, releaseDate 43 KB). Sus otros tres consumidores (la columna de
// navegación, el Backlog flow de Stats y el "esto ya lo tienes" del buscador)
// solo leen identidad/título/carátula/géneros/año — y SagaSection mantiene la
// query VIVA desde cualquier ficha abierta, así que el canal que TODOS pagan
// tiene que ser el escueto. Medido con JSON.stringify sobre la biblioteca
// real (661 planeados):
//
//   games:getPlanned       PlannedGameListItem[]  354 KB — para todos
//   games:getPlannedExtras PlannedGameExtras[]    591 KB — solo pantalla Plan
//
// La pantalla del Plan junta los dos canales por id (usePlannedGamesWithExtras
// en hooks/games.ts) y vuelve a ver PlannedGameItem, la forma de siempre.
export type PlannedGameListItem<Id extends EntityIdLike = EntityId> = GameListItem<Id> & {
  // "Up next" (§2.2): fijado a mano como prioridad de verdad. null = cola.
  // En el canal escueto a propósito: las mutations optimistas de fijar y
  // reordenar (hooks/games.ts) reescriben este campo sobre la caché de ESTA
  // lista, y el reparto de marcas del arrastre necesita verlas todas.
  planPinnedAt: Date | null;
};
// OJO: en el canal escueto heroUrl viaja SIEMPRE null. GameListItem lo exige
// por forma (Stats tipa la lista de planeados como GameListItem[]), pero
// ningún consumidor escueto lo pinta — verificado con Grep: los banners y las
// caras traseras salen de getGames/getGameById. El heroUrl real de un
// planeado viaja en PlannedGameExtras.

// Los campos que SOLO mira la pantalla del Plan (PLAN-TO-PLAY.md §2.3) — el
// 63% del peso de la lista vieja, ahora en su propio canal para que los
// consumidores escuetos no lo paguen en cada 'data:changed'.
export type PlannedGameExtras<Id extends EntityIdLike = EntityId> = {
  id: GameId<Id>;
  // El heroUrl real del planeado (ver el aviso sobre el canal escueto).
  heroUrl: string | null;
  // La sinopsis de IGDB — la segunda línea de la fila, siempre con
  // line-clamp: la respuesta a "¿qué era esto que apunté hace 8 meses?".
  summary: string | null;
  // POR QUÉ lo planeaste: la nota del evento 'plan_to_play', hoy enterrada en
  // el historial de la ficha. "Me lo recomendó Dani" en la fila cambia la
  // sección entera — de lista de deuda a lista de ilusiones.
  planNote: string | null;
  // Fecha de salida completa y su precisión (§7bis) — lo que hace posible la
  // sección "On the horizon" y su cuenta atrás.
  releaseDate: Date | null;
  releaseDatePrecision: ReleaseDatePrecisionValue | null;
  // Las tres notas, sin fundir jamás (§9): crítica e IGDB por un lado, el
  // porcentaje de reseñas positivas de Steam por otro.
  ratingCritics: number | null;
  ratingCriticsCount: number | null;
  ratingUsers: number | null;
  ratingUsersCount: number | null;
  steamPositive: number | null;
  steamNegative: number | null;
  // Las etiquetas de Steam (§8) también en la fila: "Metroidvania,
  // Souls-like" dice más de qué noche te espera que cualquier género de
  // catálogo. Solo los juegos con appid las tienen; el resto, null y sin
  // hueco que explicar.
  steamTags: SteamTagValue[] | null;
};

// Un juego del Plan COMPLETO — la unión de los dos canales, con TODO lo que
// su pantalla necesita para decidir sin entrar a ninguna ficha. Es la misma
// forma que tenía la lista cuando viajaba en un solo canal: PlanRow,
// UpNextList y lib/plan.ts siguen tipando contra esto sin enterarse del
// reparto.
export type PlannedGameItem<Id extends EntityIdLike = EntityId> = PlannedGameListItem<Id> &
  Omit<PlannedGameExtras<Id>, 'id'>;

// ── El radar de secuelas (PLAN-TO-PLAY.md §4) ─────────────────────────────
// Un juego ANUNCIADO de una saga tuya que todavía no tienes. No es un juego
// de tu biblioteca: es una noticia sobre uno que aún no existe, y por eso
// vive en su propia tabla y solo aparece en "On the horizon".
export type RadarGame<Id extends EntityIdLike = EntityId> = {
  id: RadarGameId<Id>;
  igdbId: number;
  title: string;
  coverUrl: string | null;
  // De qué saga TUYA viene — lo que convierte un título desconocido en algo
  // que te importa ("de la saga Fable").
  collectionName: string | null;
  releaseDate: Date | null;
  releaseDatePrecision: ReleaseDatePrecisionValue | null;
  releaseYear: number | null;
  discoveredAt: Date;
  dismissedAt: Date | null;
};

// Un solo aviso AGRUPADO por pasada, nunca uno por juego: enterarte de tres
// secuelas la misma semana es una noticia, no tres. Y la primera pasada de la
// vida no avisa de nada (§4.4) — sembraría docenas de golpe.
export type RadarActivityEvent = { discovered: number };

// Preferencia de formato de hora (ajustes, SPEC 3E-bis) — 24h por defecto.
// Un solo tipo compartido: el main la persiste (config/store.ts), el
// renderer la usa para formatear cualquier datetime (lib/format.ts).
// The shared clock preference is re-exported from dateTypes.ts above.

// Estado del atajo global del overlay in-game (OVERLAY.md §6.1): 'inactive'
// mientras no hay juego corriendo (el atajo ni se registra), 'ok' registrado,
// 'conflict' cuando otro programa ya lo tiene — el aviso visible en Ajustes
// es parte del diseño ("nunca fallar en silencio").
export type OverlayShortcutStatus = 'inactive' | 'ok' | 'conflict';

export type SaveStorageProvider = 'cloudflare' | 's3';

export type StorageMigrationProgress = {
  phase: 'listing' | 'copying' | 'verifying';
  completed: number;
  total: number;
  key: string | null;
};

// Credenciales de servicios externos, editables desde Ajustes y guardadas
// cifradas en userData (ver main/config/credentials.ts) — la app funciona
// sin ninguna (modo local, sin búsqueda IGDB); null = sin configurar.
export type CredentialsValues = {
  twitchClientId: string | null;
  twitchClientSecret: string | null;
  steamGridDbApiKey: string | null;
  databaseUrl: string | null;
  databaseAuthToken: string | null;
  // Cloudflare R2 para las partidas guardadas (PARTIDAS-GUARDADAS.md §9).
  // Sin las CUATRO, la función entera queda deshabilitada — nada de
  // partidas funciona a medias (§9.2).
  r2AccountId: string | null;
  r2Bucket: string | null;
  r2AccessKeyId: string | null;
  r2SecretAccessKey: string | null;
  // Otro servidor S3 compatible. Igual que R2, solo en credentials.json local;
  // Turso no recibe endpoint, bucket ni claves.
  s3Endpoint: string | null;
  s3Region: string | null;
  s3Bucket: string | null;
  s3AccessKeyId: string | null;
  s3SecretAccessKey: string | null;
  s3AddressingMode: string | null;
  // Anthropic para las curiosidades de juegos del modo ambiente — una llamada
  // por juego EN LA VIDA (quedan guardadas en la DB y sincronizan por Turso).
  anthropicApiKey: string | null;
  // Steam Web API para los logros (LOGROS.md): la key trae el catálogo de
  // logros de CUALQUIER juego (tenerlo o no); el SteamID64 hace falta solo
  // para leer TUS desbloqueos en los juegos de tu cuenta — y la API respeta
  // la privacidad del perfil: los "detalles de juego" tienen que ser
  // públicos, la key no se lo salta.
  steamApiKey: string | null;
  steamUserId64: string | null;
  // RetroAchievements (RETROACHIEVEMENTS.md) para los logros de lo emulado
  // retro. La API se autentica solo con la key; el usuario dice DE QUIÉN son
  // los desbloqueos que se leen — hacen falta los dos para que la fuente
  // funcione.
  raUsername: string | null;
  raApiKey: string | null;
};

// Resultado de importar un fichero de claves — desde Ajustes o desde el que
// se suelta en la carpeta de datos (main/config/credentials.ts). Importar
// FUSIONA, así que lo que interesa contar es cuántas traía el fichero; los
// valores resultantes viajan de vuelta para que el renderer no tenga que
// volver a pedirlos.
export type CredentialsImportResult = {
  imported: number;
  values: CredentialsValues;
  /** The parts of the file that were not imported, and why (CLV-H1). */
  skipped: SkippedKeys[];
};

/** «Cloud saves (S3 compatible)» — «The S3 endpoint must be…». */
export type SkippedKeys = { part: string; reason: string };

// Lo que pasó con un fichero de claves importado en el arranque, si había
// alguno: el que se suelta en la carpeta de datos (afterplay-keys.json) o el
// `.env` de la 1.x (CLV-H7). Ocurre antes de que exista la ventana, así que
// el renderer lo pregunta al montarse. El fallo viaja igual que el acierto —
// un fichero soltado que no hace nada y no dice nada es peor que no haberlo
// soltado. Los dos llevan claves en claro: tras importarlos se borran, y el
// aviso lo dice (o dice que no se pudo y que lo borres tú).
export type StartupKeysImport =
  | {
      ok: true;
      fileName: string;
      imported: number;
      skipped: SkippedKeys[];
      /** false: the file could not be deleted and still holds keys in clear text. */
      removed: boolean;
    }
  | { ok: false; fileName: string; message: string };

/** What «Save keys» did (CLV-H6): every group saves on its own. */
export type SaveCredentialsResult = {
  values: CredentialsValues;
  /** Why the cloud-save keys were not saved (the rest were), or null. */
  storageProblem: string | null;
};

/** Whether the saved cloud-save destination answered (CLV-H5). */
export type StorageCheck = { reachable: true } | { reachable: false; message: string };

/** Un aviso sobre el fichero de ajustes (RES-H6, RES-H7): ilegible o sin poder guardarse. */
export type ConfigNotice = { title: string; description: string };

// ── Curiosidades de juego (modo ambiente) ──────────────────────────────────
// Hechos reales generados una vez por juego (ver main/curiosities) que el
// modo ambiente mezcla con sus frases de memoria personal.

export type CuriositySummary<Id extends EntityIdLike = EntityId> = {
  gameId: GameId<Id>;
  text: string;
};

// Estado del backfill para la tarjeta de Ajustes: cuántos juegos tienen ya
// sus curiosidades y si hay una pasada en marcha ahora mismo.
export type CuriositiesStatus = {
  totalGames: number;
  generatedGames: number;
  running: boolean;
};

// Avisos del main mientras genera: 'progress' va marcando la pasada del
// backfill; 'generated' dice que un juego concreto acaba de recibir (o
// re-confirmar) sus curiosidades — el renderer invalida y ya.
export type CuriosityActivityEvent<Id extends EntityIdLike = EntityId> =
  | {
      kind: 'progress';
      running: boolean;
      done: number;
      total: number;
      failed: number;
      currentTitle: string | null;
    }
  | { kind: 'generated'; gameId: GameId<Id> };

// ── Logros (LOGROS.md) ─────────────────────────────────────────────────────
// El catálogo de un juego más TUS desbloqueos, ya fundidos por la query de
// lectura: la ficha no tiene que saber si un logro llegó por la API de Steam
// o por el fichero de un emulador.

// De dónde nos consta el desbloqueo. Un mismo logro puede constar por
// varias: jugaste una vuelta pirata y luego lo compraste en Steam. 'ra' =
// RetroAchievements (RETROACHIEVEMENTS.md), la fuente de lo emulado retro.
export type AchievementSource = 'steam' | 'emu' | 'ra';

export type AchievementEntry<Id extends EntityIdLike = EntityId> = {
  id: AchievementId<Id>;
  apiName: string;
  displayName: string;
  // null en los ocultos que aún no has desbloqueado — Steam guarda el
  // secreto y nosotros también.
  description: string | null;
  iconUrl: string | null;
  iconGrayUrl: string | null;
  hidden: boolean;
  // % de jugadores que lo tienen (rareza real de Steam). Null si no consta.
  globalPercent: number | null;
  // null = no lo tienes. Con fecha = la MÁS TEMPRANA de todas las fuentes:
  // "la primera vez que lo hiciste".
  unlockedAt: Date | null;
  // false cuando la fecha es la del rescate y no la de la hazaña — pasa
  // cuando un juego re-reporta su historial entero de golpe (ver
  // dateReliable en db/schema.ts). Lo tienes; no se sabe cuándo.
  dateReliable: boolean;
  sources: AchievementSource[];
  // El rato en el que caiste, si se pudo cruzar con tus sesiones. Null es
  // normal y honesto: lo sacaste antes de usar Afterplay, o en otro PC.
  sessionId: SessionId<Id> | null;
  iterationId: IterationId<Id> | null;
};

// El CATÁLOGO del que es un logro en el 2.0 (una fila de catálogo por juego y
// fuente). No confundir con `AchievementSource`, que dice por qué vía consta
// un desbloqueo ('emu' es un logro de Steam visto por un emulador).
export type AchievementCatalogSource = 'steam' | 'ra';

// "¿Está completado?" de UNA fuente (decisión R-11 del usuario): un 100 % de
// Steam y uno de RetroAchievements son dos hitos distintos y no se suman.
// Solo lo calculan las consultas 2.0.
export type SourceCompletion = {
  source: AchievementCatalogSource;
  /** Logros del catálogo. */
  total: number;
  /** Logros del catálogo que constan por algún origen (fundidos). */
  unlocked: number;
  /** `total > 0 && unlocked === total`. */
  complete: boolean;
  /**
   * ¿Se sabe el progreso? false = nunca se preguntó por tus desbloqueos de
   * esta fuente y no consta ninguno (regla 2: no es un 0 %).
   */
  known: boolean;
  /** Fecha del 100 %: la del último logro, solo si todas son fiables. */
  completedAt: Date | null;
};

export type GameAchievements<Id extends EntityIdLike = EntityId> = {
  gameId: GameId<Id>;
  // null si el juego no está en Steam (no hay de dónde sacarlos).
  steamAppId: number | null;
  // Cuándo se trajo el catálogo y cuándo tus desbloqueos. Null = nunca.
  syncedAt: Date | null;
  unlocksSyncedAt: Date | null;
  entries: AchievementEntry<Id>[];
} & SchemaFields<
  Id,
  {
    // Completado de cada catálogo, Steam antes que RA (R-11). El porcentaje de
    // hoy (entradas desbloqueadas / entradas) sigue saliendo de `entries` y
    // mezcla las dos fuentes; esto es lo que hay que pintar si se separan.
    completion: SourceCompletion[];
  }
>;

// Los números de UNA fuente en la tarjeta de Ajustes (solo 2.0, R-11).
export type AchievementsSourceStatus = {
  /** Juegos con el catálogo de esta fuente respondido (`ok` o `empty`) o vivo. */
  syncedGames: number;
  totalAchievements: number;
  unlockedAchievements: number;
  /** Juegos con esta fuente al 100 %, con progreso conocido. */
  perfectGames: number;
};

// Estado de la pasada de logros para la tarjeta de Ajustes. Genérico en el id
// aunque no lleve ninguno, para colgarle lo que solo da el 2.0 (ver dto.ts).
export type AchievementsStatus<Id extends EntityIdLike = EntityId> = AchievementsStatusBase &
  SchemaFields<
    Id,
    {
      // Lo mismo por fuente; los totales de arriba son la suma de las dos (un
      // juego con las dos cuenta una vez en `syncedGames`).
      bySource: { [S in AchievementCatalogSource]: AchievementsSourceStatus };
    }
  >;

type AchievementsStatusBase = {
  // Juegos con appid de Steam — los únicos que pueden tener logros.
  eligibleGames: number;
  syncedGames: number;
  totalAchievements: number;
  unlockedAchievements: number;
  running: boolean;
  // Sin esto no se puede ni empezar (por la vía Steam); sin steamUserId hay
  // catálogo pero no desbloqueos tuyos.
  hasApiKey: boolean;
  hasUserId: boolean;
  // La otra fuente: usuario + key de RetroAchievements configurados.
  hasRaCredentials: boolean;
  // Juegos que fallaron en la última pasada y se pueden reintentar solos, sin
  // repetir las 300 y pico.
  failedGames: number;
  // What the last finished run of this session did (INT-H4): games it synced
  // and games that failed. null/absent when nothing ran since the app opened.
  lastRun?: { synced: number; failed: number } | null;
  // V19-7: the sources whose saved key the service turned down (Steam,
  // RetroAchievements). With one, the card says so instead of «0 of 0».
  keysRejected?: ('steam' | 'ra')[];
};

// Un desbloqueo colgado de su sesión, con lo mínimo para pintarlo en una
// fila de sesión (pantalla de Sesiones, historial de la ficha, toast).
export type SessionUnlock<Id extends EntityIdLike = EntityId> = {
  sessionId: SessionId<Id>;
  achievementId: AchievementId<Id>;
  displayName: string;
  iconUrl: string | null;
  globalPercent: number | null;
};

// La vista GLOBAL de los logros para el bloque de trofeos de Stats
// (LOGROS-IDEAS.md §3-4). La calcula el main en una pasada
// (getAchievementsOverview) y el renderer solo pinta.
export type AchievementsOverview<Id extends EntityIdLike = EntityId> = {
  // Totales de SIEMPRE (no cambian con el filtro de año).
  totalUnlocked: number;
  totalCatalog: number;
  // Con año filtrado: cuántos cayeron ESE año (solo fechas fiables). null en
  // All Time.
  //
  // `rare` y `ultra` son los MISMOS cubos disjuntos de rarityProfile —raro es
  // el 5-10%, ultra el <5%— en TODAS las cifras de este objeto. Antes aquí (y
  // en unlockedByYear y topGames) `rare` valía "por debajo del 10%", ultras
  // incluidos, mientras rarityProfile.rare y los meses dejaban los ultra
  // fuera: el mismo nombre para dos cosas dentro de la misma respuesta, y el
  // mismo ámbar para dos números distintos en el mismo bloque de Stats. Si
  // alguna vista quiere "todo lo que baja del 10%", lo DERIVA: rare + ultra.
  yearTotals: { total: number; rare: number; ultra: number } | null;
  // Solo fechas FIABLES (regla 1 del documento): los rescates de cracks no
  // fabrican años.
  unlockedByYear: { year: number; total: number; rare: number; ultra: number }[];
  // El año elegido desglosado por mes (0-11, los 12 siempre — los ceros
  // también cuentan la forma del año), con los tres cubos de rareza para la
  // barra apilada. null en All Time.
  unlockedByMonth:
    { month: number; total: number; common: number; rare: number; ultra: number }[] | null;
  // Los juegos del año por desbloqueos (todos los que tengan alguno, orden
  // descendente). null en All Time.
  topGames:
    | {
        gameId: GameId<Id>;
        title: string;
        coverUrl: string | null;
        total: number;
        rare: number;
        ultra: number;
      }[]
    | null;
  // Tus conseguidos más raros de toda la biblioteca, rareza ascendente.
  hallOfFame: {
    // Para ENLAZAR con el logro concreto en la ficha (aterrizaje dorado):
    // desde Stats se abre el juego Y se pide ese logro, no solo el juego.
    achievementId: AchievementId<Id>;
    gameId: GameId<Id>;
    gameTitle: string;
    displayName: string;
    iconUrl: string | null;
    globalPercent: number;
    // null si la fecha no es fiable — se enseña el logro, no el momento.
    unlockedAt: Date | null;
  }[];
  // Juegos al 100% (solo con desbloqueos conocidos — regla 2). completedAt =
  // la fecha del ÚLTIMO logro, y solo si todas las del juego son fiables.
  // En el 2.0 el completado es POR FUENTE (R-11): una entrada por catálogo
  // (juego × fuente), con su `source`, y `total` es el de esa fuente.
  perfectGames: ({
    gameId: GameId<Id>;
    title: string;
    coverUrl: string | null;
    total: number;
    completedAt: Date | null;
  } & CatalogSourceOf<Id>)[];
  // A un empujón del 100%: qué juegos y qué falta (sin descripciones de
  // ocultos — regla 3). Por fuente en el 2.0, como `perfectGames`.
  almostThere: ({
    gameId: GameId<Id>;
    title: string;
    coverUrl: string | null;
    unlocked: number;
    total: number;
    missing: {
      achievementId: AchievementId<Id>;
      displayName: string;
      iconUrl: string | null;
      globalPercent: number | null;
      hidden: boolean;
    }[];
  } & CatalogSourceOf<Id>)[];
  rarityProfile: { common: number; rare: number; ultra: number };
};

// La fuente de una entrada del muro del 100 % o de "almost there" (solo 2.0).
type CatalogSourceOf<Id extends EntityIdLike> = SchemaFields<
  Id,
  { source: AchievementCatalogSource }
>;

// Último fallo de sincronización con Turso, para enseñarlo en Ajustes. Un
// desajuste de esquema y un WAL descuadrado no se curan reintentando, así que
// se distinguen.
export type SyncFailureInfo = {
  message: string;
  at: Date;
  schemaMismatch: boolean;
  walOutOfStep: boolean;
  consecutive: number;
};

export type AchievementActivityEvent<Id extends EntityIdLike = EntityId> =
  | {
      kind: 'progress';
      running: boolean;
      done: number;
      total: number;
      failed: number;
      currentTitle: string | null;
    }
  | { kind: 'synced'; gameId: GameId<Id>; catalogCount: number; unlockedCount: number };

// ── Recaps del Loop (AFTERPLAY-LOOP.md §3) ────────────────────────────────
// La prosa de cada periodo cerrado, generada una vez y leída en el Journey y
// en Sessions. La forma del payload vive en shared/memory/payload.ts (la
// necesita también el esquema de la DB).

export type { RecapPayload } from './memory/payload';
import type { RecapPayload as MemoryRecapPayload } from './memory/payload';

// El último recap de cada periodo — lo único que el renderer necesita leer
// (el historial de regeneraciones se queda en la DB).
export type GeneratedMemorySummary = {
  scopeType: 'month' | 'year';
  scopeKey: string;
  payload: MemoryRecapPayload;
  createdAt: Date;
};

// Estado para la tarjeta de Ajustes: cuántos periodos cerrados con actividad
// están al día, cuántos sin recap y cuántos desactualizados (corregiste el
// pasado y su sourceHash ya no casa — §7.2).
export type MemoriesStatus = {
  current: number;
  missing: number;
  stale: number;
  // Al día pero escritos con un formato anterior (los v5): se pueden
  // reescribir con el formato nuevo. Nunca se reescriben solos.
  upgradable: number;
  // Meses tranquilos (J3) sin su línea, o con la línea desactualizada.
  quietMissing: number;
  running: boolean;
};

// La vista de reescritura de Ajustes: qué queda por escribir o reescribir,
// por año, con su coste estimado. `source` dice si el coste sale de los
// tokens reales de esta sesión o de la estimación documentada (usage.ts).
export type RecapCostEstimate = { usd: number; source: 'measured' | 'estimated'; samples: number };

export type MemoriesRewriteYear = {
  year: number;
  missing: number;
  stale: number;
  upgradable: number;
  quiet: number;
  yearRecap: 'missing' | 'stale' | 'upgradable' | 'current' | null;
  usd: number;
};

export type MemoriesRewritePlan = {
  years: MemoriesRewriteYear[];
  cost: { month: RecapCostEstimate; year: RecapCostEstimate; quiet: RecapCostEstimate };
  totalItems: number;
  totalUsd: number;
  upgradable: number;
  running: boolean;
};

export type MemoriesRewriteRequest =
  | { kind: 'all' }
  | { kind: 'year'; year: number }
  | { kind: 'scope'; scope: 'month' | 'year' | 'quiet'; key: string };

// Avisos del main mientras la cola trabaja. 'progress' marca la racha (misma
// gramática que las curiosidades); 'generated' dice que un periodo concreto
// acaba de recibir su recap — con el origen, porque solo los automáticos
// levantan el toast de "Your June story is ready" (§3.3): una pasada de
// backfill de 40 meses no puede disparar 40 toasts.
export type MemoryActivityEvent =
  | {
      kind: 'progress';
      running: boolean;
      done: number;
      total: number;
      failed: number;
      currentLabel: string | null;
    }
  | { kind: 'generated'; scopeType: 'month' | 'year'; scopeKey: string; origin: 'auto' | 'manual' };

// Cambio de estado suelto para el desglose "Status Changes" de Stats por
// año (Bloque 5D) — ver getAllStateEvents.ts.
export type StateEventSummary<Id extends EntityIdLike = EntityId> = {
  id: StateEventId<Id>;
  gameId: GameId<Id>;
  // Playthrough dueño del evento — "You vs HowLongToBeat" lo usa para
  // comparar las horas de ESE playthrough (el último completado), no las
  // totales del juego.
  iterationId: IterationId<Id>;
  type: StateEvent['type'];
  occurredAt: Date;
  datePrecision: StateEvent<Id>['datePrecision'];
  // Etiqueta del playthrough dueño del evento ("Playthrough 2") — la galería
  // de completados de Stats la enseña en el tooltip de cada carátula.
  iterationLabel: string;
};

// Gasto suelto para las métricas globales de Stats (Bloque 5B) — ver
// getAllSpendEvents.ts. Sin gameId/type/note: esta vista solo suma importes
// por fecha (total y por año), no necesita más.
export type SpendEventSummary<Id extends EntityIdLike = EntityId> = {
  // Stats no lo usa (sus métricas son sumas globales), pero el modo ambiente
  // sí: necesita el gasto DE UN juego para poder decir su coste por hora.
  gameId: GameId<Id>;
  amount: number;
  occurredAt: Date;
  // P2-H5/H14: the currency it was paid in (never summed across currencies)
  // and whether it bought the game or was spent inside it. «Spent» counts both.
  currency: string;
  type: 'purchase' | 'ingame_spend';
};

// Sesión de la vista de Sesiones (Bloque 5A) con el juego ya resuelto — ver
// getAllSessions.ts. Campos explícitos (no `Session & {...}`) para reflejar
// exactamente lo que su select() devuelve.
export type SessionWithGame<Id extends EntityIdLike = EntityId> = {
  id: SessionId<Id>;
  iterationId: IterationId<Id>;
  isManual: boolean;
  startedAt: Date;
  endedAt: Date | null;
  durationSec: number | null;
  lastHeartbeatAt: Date | null;
  datePrecision: EventDatePrecision;
  note: string | null;
  gameId: GameId<Id>;
  gameTitle: string;
  coverUrl: string | null;
} & SessionOwnership<Id> &
  // Quién la abrió: la interfaz lo necesita para saber si una sesión abierta de
  // OTRO dispositivo es un cronómetro (que cualquier PC puede parar, §10.8).
  SchemaFields<Id, { startedBy: SessionStartedBy<Id> }>;

// Una página de la vista de Sesiones (F-41): lo que antes salía de recorrer la
// lista entera en el renderer. `total`, `longestSec` y `avgSec` son del filtro
// completo (todo el historial o un juego), no de la página; `moments` son los
// momentos señalados de las sesiones DE ESTA PÁGINA, derivados sobre la
// historia completa (un récord no se puede saber mirando solo la página).
export type SessionsPageRequest<Id extends EntityIdLike = EntityId> = {
  gameId: GameId<Id> | null;
  /** Desde 1. */
  page: number;
  pageSize: number;
};
export type SessionsPage<Id extends EntityIdLike = EntityId> = {
  /** La página que responde (la pedida, desde 1): la pantalla se ata a ella, no a la que pidió. */
  page: number;
  items: SessionWithGame<Id>[];
  total: number;
  longestSec: number;
  avgSec: number;
  moments: Moment<Id>[];
};

// Las sesiones que ARRANCARON en `[from, to)` — el heatmap de actividad de un
// año o el mes en curso del salón del modo TV.
export type SessionsRangeRequest = { from: Date; to: Date };

// Los filtros del diario de Sesiones: juego, dispositivo y una ventana de
// inicio `[from, to)`. Cualquiera a null = sin ese filtro.
export type SessionsFilter<Id extends EntityIdLike = EntityId> = {
  gameId: GameId<Id> | null;
  deviceId: string | null;
  from: Date | null;
  to: Date | null;
  /**
   * La regla de los pisos de Sesiones (un día va de 06:00 a 06:00, SES-H16):
   * con esto, `from`/`to` (medianoches) valen para las sesiones con solo el
   * día, `timedFrom`/`timedTo` (las 06:00 de esos días) para las que tienen
   * hora, y las de solo mes o año entran solo si su precisión está en
   * `coarse` (un mes entero cabe en un mes o un año, no en una semana). El
   * tramo del diario se corta entonces a las 06:00 y no a medianoche.
   */
  floors?: { timedFrom: Date | null; timedTo: Date | null; coarse: ('month' | 'year')[] };
};

// Un tramo del diario por días: las sesiones que arrancaron antes de `before`
// (null = desde la más reciente), al menos `minSessions` y SIEMPRE con todas
// las del último día que toca, para que ningún día quede partido entre dos
// tramos. `nextBefore` es la medianoche de ese último día: el cursor del tramo
// siguiente (null = no hay más).
export type SessionsJournalRequest<Id extends EntityIdLike = EntityId> = SessionsFilter<Id> & {
  before: Date | null;
  minSessions: number;
};
export type SessionsJournalPage<Id extends EntityIdLike = EntityId> = {
  items: SessionWithGame<Id>[];
  moments: Moment<Id>[];
  nextBefore: Date | null;
  /** Cuántas sesiones tiene el filtro entero (no el tramo). */
  total: number;
};

// La fachada de la pestaña Sessions (el edificio): cada sesión del filtro
// reducida a lo que se pinta en su planta, los juegos que aparecen y el
// instante de cada logro colgado de una de ellas. Ligera a propósito: tres
// años de sesiones caben en una sola respuesta, y el detalle de un día (notas,
// logros con nombre, momentos) se pide aparte al elegirlo.
export type SessionLight<Id extends EntityIdLike = EntityId> = {
  id: SessionId<Id>;
  gameId: GameId<Id>;
  startedAt: Date;
  /** Null mientras está abierta. */
  endedAt: Date | null;
  durationSec: number | null;
  datePrecision: EventDatePrecision;
  hasNote: boolean;
  isManual: boolean;
  deviceId: string;
  /** La última señal de vida (abiertas de otro PC: «No signal for…»). */
  lastHeartbeatAt: Date | null;
};

export type SessionLights<Id extends EntityIdLike = EntityId> = {
  /** Más reciente primero. */
  sessions: SessionLight<Id>[];
  games: { id: GameId<Id>; title: string; coverUrl: string | null }[];
  unlocks: { sessionId: SessionId<Id>; at: Date }[];
};

// Un juego se acaba de cerrar y el watcher ha cerrado su sesión. Viaja del
// main al renderer para levantar el aviso con la duración y el atajo de
// escribir la nota — el renderer no puede saberlo por su cuenta: quien
// detecta que el proceso murió es el watcher.
export type SessionClosedEvent<Id extends EntityIdLike = EntityId> = {
  sessionId: SessionId<Id>;
  gameId: GameId<Id>;
  // Playthrough dueño de la sesión recién cerrada — es donde los botones de
  // estado rápido del toast escriben su evento (AFTERPLAY-LOOP.md §6): la
  // sesión acaba de registrarse ahí, así que ese ES el playthrough activo.
  iterationId: IterationId<Id>;
  // Decide qué botones ofrece el toast: Beaten/Dropped para juegos normales,
  // Resting para endless (un endless no se "termina").
  endless: boolean;
  gameTitle: string;
  // Para que el aviso se vea como una ficha del juego y no como un mensaje de
  // sistema: carátula a un lado y hero de fondo tras un velo (mismo lenguaje
  // que GameBanner/HeroBanner).
  coverUrl: string | null;
  heroUrl: string | null;
  durationSec: number;
  // Total del juego TRAS esta sesión — el "llevas 43h" del aviso.
  totalHours: number;
  // Esta sesión ha batido el récord del juego, pero con el matiz de
  // deriveMoments (shared/memory/moments.ts) y no "la más larga" a secas: solo
  // cuenta el tiempo MEDIDO —las filas manuales son horas tecleadas, no
  // partidas— y hacen falta al menos LONGEST_MIN_PRIOR_SESSIONS sesiones
  // medidas antes, para que la segunda partida de cualquier juego no sea
  // "récord". El toast lo calcula con esa misma lib justamente para decir lo
  // que el diario va a reconocer después. Es la clase de dato que convierte un
  // registro en un pequeño momento.
  isLongest: boolean;
  // Solo cuando el evento viene de PULSAR la notificación de Windows: ahí no
  // toca enseñar un toast, sino abrir la ficha del juego con esa sesión
  // resaltada — que es lo que el clic estaba pidiendo.
  openGame?: boolean;
};

// Referencia al evento que fija una fecha de borde del playthrough (modelo
// v2: las fechas viven en el log de estados) — con lo justo para prellenar
// el picker del Edit y parchear el evento al guardar. Con ids de texto la
// precisión admite 'unknown': dar de alta un juego como "jugando" sin fecha
// escribe un `started` así, y es su borde de inicio.
export type IterationEdgeEvent<Id extends EntityIdLike = EntityId> = {
  id: StateEventId<Id>;
  occurredAt: Date;
  datePrecision: StateEventPrecision<Id>;
};

export type IterationDetail<Id extends EntityIdLike = EntityId> = Iteration<Id> & {
  hours: number;
  // Derivadas (modelo v2): startedAt = lo más temprano entre su primera
  // sesión real y su primer evento 'started'; endedAt = la fecha del último
  // evento terminal (completed/dropped/on_hold) si el playthrough está en
  // uno de esos estados ahora.
  startedAt: Date | null;
  endedAt: Date | null;
  // Primer evento 'started' y último terminal — los "dueños" editables de
  // esas fechas en Edit. startedBySession=true significa que la fecha de
  // inicio derivada viene de una sesión MEDIDA (anterior al evento): esa no
  // se edita, una medición no se falsea.
  startEvent: IterationEdgeEvent<Id> | null;
  endEvent: IterationEdgeEvent<Id> | null;
  startedBySession: boolean;
  currentState: StateEvent['type'] | null;
  sessions: Session<Id>[];
  // Gasto atribuido a ESTE playthrough (no el total del juego) — ver
  // getGameById.ts para el algoritmo de reparto entre iteraciones. Suma
  // monedas distintas (P2-H5): lo que se enseña es `spentBy`.
  spend: number;
  /** What this playthrough cost, per currency (`moneyTotalsOf`). */
  spentBy: MoneyTotals;
};

export type GameDetail<Id extends EntityIdLike = EntityId> = GameRow<Id> & {
  /** Only on Linux: how this PC starts the game (it is not synced). */
  linuxLaunch?: LinuxLaunchSettings;
  canMoveToPlan: boolean;
  totalHours: number;
  currentState: StateEvent['type'] | null;
  isLive: boolean;
  /** Adds currencies together (P2-H5): what is shown is `spentBy`. */
  totalSpend: number;
  /** The same sum per hour: what is shown is `costPerHourBy`. */
  costPerHour: number | null;
  /** Everything paid for the game, per currency, never added across them. */
  spentBy: MoneyTotals;
  /** Each currency over the game's hours, or null without hours or spend. */
  costPerHourBy: MoneyTotals | null;
  stateHistory: StateEvent<Id>[];
  spendHistory: SpendEvent<Id>[];
  iterations: IterationDetail<Id>[];
} & SchemaFields<
    Id,
    {
      // El último paso por el Plan (R-06), o null si el juego nunca pasó por él
      // en esta vida (ver `PlanHistory`). Sustituye al evento `plan_to_play`.
      planHistory: PlanHistory | null;
    }
  >;

// El paso por el Plan de la ficha (decisión R-06). En la 1.x el historial y
// el Journey contaban "Planeado el X" con el evento `plan_to_play`; el 2.0 ya
// no lo tiene (el Plan es `plan_entries`, una fila por juego), así que la
// ficha expone los dos hitos DERIVADOS, de solo lectura (no son filas de
// `state_events` ni se editan desde el historial):
//
//   "Añadido al Plan" = `plannedAt` + su nota, esté la entrada viva (sigue en
//                       el Plan) o con lápida (ya salió).
//   "Salió del Plan"  = `leftAt` (`games.promotedAt`), cuando se promocionó.
//
// Devolver un juego al Plan resucita la misma entrada con `plannedAt` nuevo,
// así que esto describe siempre el ÚLTIMO paso. Forma mínima a propósito, sin
// sintetizar eventos con un `type` falso: así un evento inventado no se cuela
// en las reglas que recorren `stateHistory` (estado actual, gasto, "Last
// played") y el renderer decide cómo pintarlos.
export type PlanHistory = {
  /** "Añadido al Plan": cuándo entró (la última vez). Precisión de instante. */
  plannedAt: Date;
  /** El porqué que se apuntó al planearlo. */
  note: string | null;
  /** "Salió del Plan": cuándo se promocionó. Null mientras siga en el Plan. */
  leftAt: Date | null;
};

// Lo que el escaneo de carpetas necesita saber de la colección: qué juegos
// existen ya, biblioteca Y Plan, para repartir cada carpeta entre "añadible",
// "ya lo tienes" y "estaba en tu plan". (La 1.x tiene su copia con id numérico
// en main/db/queries/games/getOwnedGames.ts.)
export type OwnedGameRef<Id extends EntityIdLike = EntityId> = {
  id: GameId<Id>;
  igdbId: number | null;
  title: string;
  planned: boolean;
} & SchemaFields<
  Id,
  {
    // La instalación de ESTE PC (§11.2): la vinculación por escaneo crea la
    // fila solo si el juego no tiene ninguna aquí, y reconoce "ya vinculado"
    // por la carpeta.
    hasLocalInstall: boolean;
    localInstallDirectory: string | null;
  }
>;

// ── Partidas guardadas: lo que el módulo necesita de un juego ────────────────

export type SaveDetectionSource = 'auto' | 'manual';

// Proyección mínima para hablar con ludusavi y con el bucket (la 1.x tiene su
// copia en main/db/queries/saves/getSaveGames.ts). Con ids de texto lleva
// además el prefijo del juego en el bucket (`saveKey`, AFTERPLAY-2.0.md §7.4):
// así los juegos sin igdbId también pueden ir a la nube (§12.7).
export type SaveGame<Id extends EntityIdLike = EntityId> = {
  id: GameId<Id>;
  title: string;
  igdbId: number | null;
  saveBackupEnabled: boolean;
  saveDetectionSource: SaveDetectionSource | null;
  saveLudusaviName: string | null;
  saveCustomPaths: string[] | null;
} & SchemaFields<
  Id,
  {
    /** Lo fija el alta; null solo en un juego que se saltara ese paso. */
    saveKey: string | null;
  }
>;

// Las columnas de partidas que puede escribir el módulo de partidas: un tipo
// cerrado en lugar del `GamePatch` abierto de main/db/writeTypes.ts
// (CONSULTAS.md §1.4). `saveKey` no está a propósito: se fija una vez.
export type SaveSettingsPatch = {
  saveBackupEnabled?: boolean;
  saveDetectionSource?: SaveDetectionSource | null;
  saveLudusaviName?: string | null;
  /** Siempre tokenizadas (`<winAppData>/…`), nunca una ruta resuelta. */
  saveCustomPaths?: string[] | null;
};

/**
 * Adding a save folder. `movedToPrefix`: on Linux, the folder was in another
 * Wine or Proton prefix and the game now runs in that one; null otherwise.
 */
export type AddSaveFolderResult = { movedToPrefix: string | null };
