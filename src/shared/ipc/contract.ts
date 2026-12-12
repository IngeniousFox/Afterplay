import { z } from 'zod';
import type { DeviceInfo, GameInstallInfo } from '../devices';
import type { LinuxLaunchInfo } from '../linuxLaunch';
import type { JourneyEntrySummary } from '../domain/journeyEntries';
import type { JourneyTimeline } from '../memory/journeyMonths';
import type { RecapVoice } from '../memory/payload';
import type { SessionStats } from '../domain/sessionStats';
import type { StatsInsights } from '../domain/statsInsights';
import type { SessionsSummary } from '../domain/sessionsSummary';
import type { ConcurrentPlaythrough, MergePlaythroughsOutcome } from '../playthroughMerge';
import type { CutoverState } from '../cutover';
import { CHECKABLE_KEYS, type KeyHealth, type KeyState } from '../keyHealth';
import {
  TALK_API_MODELS,
  TALK_LOCAL_MODELS,
  TALK_ENGINES,
  TALK_IMAGE_MAX_BYTES,
  TALK_IMAGES_PER_REQUEST,
  TALK_LIST_MAX,
  TALK_MESSAGE_MAX,
  TALK_SEARCH_QUERY_MAX,
  NOTEBOOK_SECTIONS,
  NOTE_TEXT_MAX,
  type NotebookCall,
  type NotebookNote,
  type NotebookView,
  type StartTurnResult,
  type TalkConversationDetail,
  type TalkConversationSummary,
  type TalkEvent,
  type TalkRefusal,
  type TalkSearchResult,
  type TalkSettings,
  type TalkActionResult,
  type TalkAddImageResult,
  type TalkCatalogCard,
  type TalkStarter,
  type TalkStatus,
} from '../companion';
import type { PlayerDnaState } from '../playerDna';
import {
  UPCOMING_PLATFORMS,
  type UpcomingFeed,
  type UpcomingPlatform,
  type UpcomingStatus,
} from '../upcoming';
import type { SyncStatus } from '../sync/status';
import type { DataChanged } from './dataChanged';
import type {
  AchievementActivityEvent,
  AddSaveFolderResult,
  AchievementsOverview,
  AchievementsStatus,
  CatalogLinkResult,
  CollectionGame,
  CredentialsImportResult,
  CredentialsValues,
  CuriositiesStatus,
  CuriosityActivityEvent,
  CuriositySummary,
  DirectoryPickResult,
  ExecutableCheck,
  Emulator,
  ExternalDataStatus,
  ExternalRefreshEvent,
  GameAchievements,
  GameDetail,
  GameFullRefreshResult,
  GameListItem,
  GameRow,
  GeneratedMemorySummary,
  HltbTimes,
  IgdbGameDetail,
  IgdbSearchResult,
  ImageCacheUsage,
  ImageRedownloadEvent,
  Iteration,
  LaunchExecutableResult,
  SteamAppIdLookup,
  MemoriesRewritePlan,
  MemoriesStatus,
  MemoryActivityEvent,
  OverlayShortcutStatus,
  PendingSession,
  PlannedGameExtras,
  PlannedGameListItem,
  RadarActivityEvent,
  RadarGame,
  RatingsRefreshResult,
  SaveCredentialsResult,
  SaveStorageProvider,
  Session,
  SessionClosedEvent,
  SessionLights,
  SessionUnlock,
  SessionWithGame,
  SessionsJournalPage,
  SessionsPage,
  SgdbImages,
  SpendEvent,
  SpendEventSummary,
  StartupKeysImport,
  ConfigNotice,
  StateEvent,
  StateEventSummary,
  StorageCheck,
  StorageMigrationProgress,
  SteamSearchResult,
  SyncFailureInfo,
  TimeFormat,
} from '../types';
import type {
  CloudInventory,
  IdentityCheck,
  InstallIdentityStatus,
  LocalBackupsUsage,
  RecoveryResult,
  RestoreResult,
  SaveBackupsUsage,
  SavesActivityEvent,
  SavesBackupResult,
  SavesGameState,
  SavesQueuedEvent,
  SavesScanEntry,
  SavesStatus,
} from '../../main/saves/contracts';
import type { ScanReport, ScannedFolder } from '../../main/scan/contracts';
import type { AskLibraryAvailability, AskLibraryResult } from '../askLibrary';
import { askLibraryRequestSchema } from '../askLibrary';
import { event, invoke, send, type } from './define';
import {
  addSpendEventInput,
  addStateEventInput,
  createEmulatorInput,
  createGameWithDetailsInput,
  createIterationInput,
  createPlannedGameInput,
  credentialsValues,
  cutoverAction,
  duplicateResolution,
  entityId,
  getSgdbImagesInput,
  imageCacheType,
  mergePlaythroughsRequest,
  pairRequest,
  promotePlannedGameInput,
  restoreRequestInput,
  saveStorageProvider,
  sessionsFilterInput,
  sessionsJournalInput,
  sessionsPageInput,
  sessionsRangeInput,
  timeFormat,
  recapVoice,
  memoriesRewriteRequest,
  updateGamePatch,
  updateIterationPatch,
  updateSpendEventPatch,
  updateStateEventPatch,
} from './schemas';

// EL CONTRATO IPC (AFTERPLAY-2.0.md §15.3, F-38).
//
// UN solo mapa nombre-de-canal → forma. De él salen el API del preload
// (`invoke`/`send`/`subscribe`, tipados), el registro de manejadores del main
// (`handle`/`on`/`emit`, que validan la entrada en el borde) y el test que
// impide volver a escribir una cadena de canal a mano. El orden de los
// argumentos es el de `window.api`: el renderer no sabe que esto existe.
//
// Las entradas son esquemas de zod que se ejecutan; las salidas y las cargas
// de evento son tipos (ver define.ts). Los ids son texto (entityIds.ts).
//
// Un canal nuevo se escribe AQUÍ y en ningún otro sitio: el preload y el main
// no compilan sin él, y el test de la barrera falla si queda huérfano.

const id = entityId;
const none = z.tuple([]);
const text = z.string();

export const contract = {
  // ── window / Big Picture / app ───────────────────────────────────────────
  'window:get-version': invoke(none, type<string>()),
  'window:is-visible': invoke(none, type<boolean>()),
  // Si el sistema pide reducir movimiento, leído en el main (OVL-H6).
  'window:reduced-motion': invoke(none, type<boolean>()),
  'window:startup-content-ready': send(none),
  'window:minimize': send(none),
  'window:maximize': send(none),
  'window:close': send(none),
  'window:maximized-change': event(type<boolean>()),
  'window:fullscreen-change': event(type<boolean>()),
  'window:visible-change': event(type<boolean>()),
  'bigpicture:get': invoke(none, type<boolean>()),
  'bigpicture:enter': send(none),
  'bigpicture:exit': send(none),
  'bigpicture:changed': event(type<boolean>()),
  'app:quit': send(none),

  // ── overlay ──────────────────────────────────────────────────────────────
  'overlay:ready': send(none),
  'overlay:dismiss': send(none),
  'overlay:getState': invoke(none, type<boolean>()),
  'overlay:state': event(type<boolean>()),
  // OVL-H3: Tab / Mayús+Tab tomados como atajos globales mientras la capa está
  // abierta (Windows puede negarle el teclado): el main dice hacia dónde mover.
  'overlay:move': event(type<'next' | 'previous'>()),

  // ── dialog ───────────────────────────────────────────────────────────────
  // Con la carpeta (o el .exe) del juego, si se sabe: ahí abre el selector (REC-H9).
  'dialog:pickExecutable': invoke(z.tuple([text.nullable()]), type<string | null>()),
  'dialog:pickDirectory': invoke(z.tuple([text.nullable()]), type<DirectoryPickResult | null>()),
  'dialog:pickFolder': invoke(none, type<string | null>()),
  'dialog:pickFile': invoke(none, type<string | null>()),
  'dialog:checkExecutable': invoke(z.tuple([text]), type<ExecutableCheck>()),

  // ── devices / sync ───────────────────────────────────────────────────────
  'devices:getAll': invoke(none, type<DeviceInfo[]>()),
  'sync:getStatus': invoke(none, type<SyncStatus>()),
  'sync:pair': invoke(
    z.tuple([pairRequest]),
    type<{ ok: true; status: SyncStatus } | { ok: false; message: string }>(),
  ),
  'sync:unpair': invoke(none, type<SyncStatus>()),
  'sync:syncNow': invoke(none, type<void>()),
  'sync:status': event(type<void>()),

  // ── corte 1.x → 2.0 (PUENTE 1.x → L3, §19.6) ─────────────────────────────
  // El estado se documenta en shared/cutover.ts: mientras bloquee la
  // biblioteca, la ventana enseña la pantalla de migración.
  'cutover:getState': invoke(none, type<CutoverState>()),
  'cutover:action': send(z.tuple([cutoverAction])),
  'cutover:state': event(type<CutoverState>()),
  // El único aviso de cambio de datos (§15.4): ver shared/ipc/dataChanged.ts.
  'data:changed': event(type<DataChanged>()),

  // ── backup ───────────────────────────────────────────────────────────────
  'backup:createManual': invoke(z.tuple([text]), type<string>()),
  // La carpeta de las copias automáticas, en el explorador (DAT-H1).
  'backup:openFolder': invoke(none, type<LaunchExecutableResult>()),

  // ── games ────────────────────────────────────────────────────────────────
  'games:getAll': invoke(none, type<GameListItem[]>()),
  'games:getPlanned': invoke(none, type<PlannedGameListItem[]>()),
  'games:getPlannedExtras': invoke(none, type<PlannedGameExtras[]>()),
  'games:setPlanPinned': invoke(z.tuple([id, z.boolean()]), type<boolean>()),
  'games:reorderUpNext': invoke(z.tuple([z.array(id)]), type<boolean>()),
  'games:createPlanned': invoke(z.tuple([createPlannedGameInput]), type<GameRow>()),
  'games:promote': invoke(z.tuple([promotePlannedGameInput]), type<GameRow>()),
  'games:moveToPlan': invoke(z.tuple([id]), type<GameRow>()),
  'games:getById': invoke(z.tuple([id]), type<GameDetail | null>()),
  'games:createWithDetails': invoke(z.tuple([createGameWithDetailsInput]), type<GameRow>()),
  'games:update': invoke(z.tuple([id, updateGamePatch]), type<GameRow | null>()),
  'games:setSteamAppId': invoke(z.tuple([id, z.number().nullable()]), type<GameRow | null>()),
  'games:lookUpSteamAppId': invoke(
    z.tuple([z.number().int().positive()]),
    type<SteamAppIdLookup>(),
  ),
  // «Find it in the catalogue»: a game with no IGDB link becomes that entry.
  'games:linkToCatalog': invoke(
    z.tuple([id, z.number().int().positive()]),
    type<CatalogLinkResult>(),
  ),
  'games:delete': invoke(z.tuple([id]), type<boolean>()),
  'games:resetEndlessState': invoke(z.tuple([id]), type<boolean>()),
  'games:launchExecutable': invoke(z.tuple([id]), type<LaunchExecutableResult>()),
  'games:openInstallDirectory': invoke(z.tuple([id]), type<LaunchExecutableResult>()),
  'games:getLinuxLaunchInfo': invoke(z.tuple([text]), type<LinuxLaunchInfo>()),
  'games:setLinuxLaunch': invoke(
    z.tuple([
      id,
      z.object({ runner: text.nullable(), options: text, prefix: text.nullable() }).strict(),
    ]),
    type<void>(),
  ),
  'games:getInstallInfo': invoke(z.tuple([id]), type<GameInstallInfo>()),

  // ── emulators ────────────────────────────────────────────────────────────
  'emulators:getAll': invoke(none, type<Emulator[]>()),
  'emulators:create': invoke(z.tuple([createEmulatorInput]), type<Emulator>()),
  'emulators:delete': invoke(z.tuple([id]), type<boolean>()),

  // ── iterations (playthroughs) ────────────────────────────────────────────
  'iterations:create': invoke(z.tuple([createIterationInput]), type<Iteration>()),
  'iterations:update': invoke(z.tuple([id, updateIterationPatch]), type<Iteration | null>()),
  'iterations:delete': invoke(z.tuple([id]), type<boolean>()),
  'iterations:concurrent': invoke(z.tuple([id]), type<ConcurrentPlaythrough[]>()),
  'iterations:merge': invoke(z.tuple([mergePlaythroughsRequest]), type<MergePlaythroughsOutcome>()),

  // ── sessions ─────────────────────────────────────────────────────────────
  // Lecturas de sesiones acotadas (F-41): ninguna pantalla pide la lista entera.
  'sessions:getOpen': invoke(none, type<SessionWithGame[]>()),
  'sessions:getForGame': invoke(z.tuple([id]), type<SessionWithGame[]>()),
  'sessions:getRange': invoke(z.tuple([sessionsRangeInput]), type<SessionWithGame[]>()),
  'sessions:getPage': invoke(z.tuple([sessionsPageInput]), type<SessionsPage>()),
  // El diario de la pestaña Sessions: por días y con sus filtros, y su resumen.
  'sessions:getJournal': invoke(z.tuple([sessionsJournalInput]), type<SessionsJournalPage>()),
  'sessions:getSummary': invoke(z.tuple([sessionsFilterInput]), type<SessionsSummary>()),
  // La fachada del edificio de Sesiones: cada sesión en ligero, con sus logros.
  'sessions:getLights': invoke(z.tuple([sessionsFilterInput]), type<SessionLights>()),
  'sessions:close': invoke(z.tuple([id, z.date()]), type<Session | null>()),
  'sessions:delete': invoke(z.tuple([id]), type<boolean>()),
  'sessions:startForGame': invoke(z.tuple([id]), type<Session | null>()),
  'sessions:getPending': invoke(none, type<PendingSession[]>()),
  'sessions:assign': invoke(z.tuple([id, id]), type<Session | null>()),
  'sessions:deletePending': invoke(z.tuple([id]), type<boolean>()),
  'sessions:setNote': invoke(z.tuple([id, text]), type<Session | null>()),
  'sessions:closed': event(type<SessionClosedEvent>()),

  // ── estadísticas (§15.6): agregados calculados en el main ──────────────────
  'stats:getSessionStats': invoke(none, type<SessionStats>()),
  'stats:getJourney': invoke(none, type<JourneyEntrySummary[]>()),
  // Los meses del Journey con todo lo que pasó (J2/J5/J7): solo lectura.
  'stats:getJourneyTimeline': invoke(none, type<JourneyTimeline>()),
  // J9: captura una región de la ventana como PNG y la guarda donde diga
  // el usuario. Devuelve la ruta, o null si canceló.
  'journey:exportPng': invoke(
    z.tuple([
      z.object({
        x: z.number().finite(),
        y: z.number().finite(),
        width: z.number().finite().positive(),
        height: z.number().finite().positive(),
        name: text,
      }),
    ]),
    type<string | null>(),
  ),
  // Lo mismo, solo con las sesiones medidas en un dispositivo (filtro Device).
  'stats:getDeviceSessionStats': invoke(z.tuple([text]), type<SessionStats>()),
  // Los hechos compartidos de las tarjetas de Stats (solo lectura, sin notas ni rutas).
  'stats:getInsights': invoke(none, type<StatsInsights>()),

  // ── stateEvents / spend ──────────────────────────────────────────────────
  'stateEvents:add': invoke(z.tuple([addStateEventInput]), type<StateEvent>()),
  'stateEvents:getAll': invoke(none, type<StateEventSummary[]>()),
  'stateEvents:update': invoke(z.tuple([id, updateStateEventPatch]), type<StateEvent | null>()),
  'stateEvents:delete': invoke(z.tuple([id]), type<boolean>()),
  'spend:add': invoke(z.tuple([addSpendEventInput]), type<SpendEvent>()),
  'spend:getAll': invoke(none, type<SpendEventSummary[]>()),
  'spend:delete': invoke(z.tuple([id]), type<boolean>()),
  'spend:update': invoke(z.tuple([id, updateSpendEventPatch]), type<SpendEvent | null>()),

  // ── igdb / hltb / sgdb / images ──────────────────────────────────────────
  'igdb:search': invoke(z.tuple([text]), type<IgdbSearchResult[]>()),
  'igdb:getById': invoke(z.tuple([z.number()]), type<IgdbGameDetail | null>()),
  'igdb:searchSteam': invoke(z.tuple([text]), type<SteamSearchResult[]>()),
  'igdb:collectionGames': invoke(z.tuple([z.array(z.number())]), type<CollectionGame[]>()),
  'hltb:getTimes': invoke(z.tuple([text, z.number().nullable()]), type<HltbTimes | null>()),
  'hltb:refreshGame': invoke(z.tuple([id]), type<HltbTimes | null>()),
  'sgdb:getImages': invoke(z.tuple([getSgdbImagesInput]), type<SgdbImages>()),
  'images:getSrc': invoke(z.tuple([text, imageCacheType]), type<string>()),
  'images:getUsage': invoke(none, type<ImageCacheUsage>()),
  'images:cleanUnused': invoke(
    none,
    type<{ files: number; bytes: number; usage: ImageCacheUsage }>(),
  ),
  'images:redownload': invoke(none, type<number>()),
  'images:activity': event(type<ImageRedownloadEvent>()),

  // ── external (datos externos de la biblioteca) ───────────────────────────
  'external:status': invoke(none, type<ExternalDataStatus>()),
  'external:refreshAll': invoke(none, type<number>()),
  'external:refreshPlan': invoke(none, type<number>()),
  'external:refreshGame': invoke(z.tuple([id]), type<GameFullRefreshResult | null>()),
  'external:refreshRatings': invoke(z.tuple([id]), type<RatingsRefreshResult | null>()),
  'external:activity': event(type<ExternalRefreshEvent>()),

  // ── saves (partidas guardadas) ───────────────────────────────────────────
  'saves:getStatus': invoke(none, type<SavesStatus>()),
  'saves:getLegalFiles': invoke(none, type<{ name: string; path: string }[]>()),
  'saves:openPath': invoke(z.tuple([text]), type<void>()),
  'saves:getUsage': invoke(none, type<SaveBackupsUsage>()),
  'saves:getLocalUsage': invoke(none, type<LocalBackupsUsage>()),
  'saves:cleanLocalBackups': invoke(
    none,
    type<{ files: number; bytes: number; folders: number }>(),
  ),
  'saves:needsIdentityCheck': invoke(none, type<boolean>()),
  'saves:checkIdentity': invoke(none, type<IdentityCheck | null>()),
  'saves:adoptMachine': invoke(z.tuple([text]), type<void>()),
  'saves:keepIdentity': invoke(none, type<void>()),
  'saves:getInstallIdentity': invoke(none, type<InstallIdentityStatus>()),
  'saves:resolveDuplicate': invoke(z.tuple([duplicateResolution]), type<void>()),
  'saves:scanBucket': invoke(none, type<CloudInventory>()),
  'saves:recoverFromCloud': invoke(none, type<RecoveryResult>()),
  'saves:deleteMachine': invoke(z.tuple([text]), type<number>()),
  'saves:purgeFolder': invoke(z.tuple([text]), type<number>()),
  'saves:scanLibrary': invoke(none, type<SavesScanEntry[]>()),
  'saves:getGameState': invoke(z.tuple([id]), type<SavesGameState | null>()),
  'saves:setEnabled': invoke(z.tuple([id, z.boolean(), text.optional()]), type<boolean>()),
  'saves:detect': invoke(z.tuple([id]), type<string | null>()),
  'saves:clearDetection': invoke(z.tuple([id]), type<boolean>()),
  'saves:addFolder': invoke(z.tuple([id, text]), type<AddSaveFolderResult>()),
  'saves:removeFolder': invoke(z.tuple([id, text]), type<boolean>()),
  'saves:backupNow': invoke(z.tuple([id]), type<SavesBackupResult | null>()),
  'saves:restore': invoke(z.tuple([restoreRequestInput]), type<RestoreResult>()),
  'saves:setRestoreTarget': invoke(z.tuple([id, text.nullable()]), type<void>()),
  'saves:deleteBackup': invoke(z.tuple([id, id]), type<boolean>()),
  'saves:activity': event(type<SavesActivityEvent>()),
  'saves:queued': event(type<SavesQueuedEvent>()),

  // ── scan (carpetas de juegos) ────────────────────────────────────────────
  'scan:getFolders': invoke(none, type<string[]>()),
  'scan:setFolders': invoke(z.tuple([z.array(text)]), type<string[]>()),
  'scan:cached': invoke(none, type<ScanReport>()),
  'scan:run': invoke(none, type<ScanReport>()),
  'scan:matchTitle': invoke(
    z.tuple([z.object({ title: text, igdbId: z.number().nullable() })]),
    type<ScannedFolder | null>(),
  ),
  'scan:changed': event(type<void>()),

  // ── settings ─────────────────────────────────────────────────────────────
  'settings:getOpenAtLogin': invoke(none, type<boolean>()),
  'settings:setOpenAtLogin': invoke(z.tuple([z.boolean()]), type<void>()),
  'settings:getTimeFormat': invoke(none, type<TimeFormat>()),
  'settings:setTimeFormat': invoke(z.tuple([timeFormat]), type<void>()),
  'settings:getTvSounds': invoke(none, type<boolean>()),
  'settings:setTvSounds': invoke(z.tuple([z.boolean()]), type<void>()),
  'settings:getRecapVoice': invoke(none, type<RecapVoice>()),
  'settings:setRecapVoice': invoke(z.tuple([recapVoice]), type<void>()),
  'settings:getLibraryCoverSize': invoke(none, type<number>()),
  'settings:setLibraryCoverSize': invoke(z.tuple([z.number().finite()]), type<void>()),
  'settings:getAmbientIdleMinutes': invoke(none, type<number>()),
  'settings:setAmbientIdleMinutes': invoke(z.tuple([z.number()]), type<void>()),
  'settings:getOverlayEnabled': invoke(none, type<boolean>()),
  'settings:setOverlayEnabled': invoke(z.tuple([z.boolean()]), type<void>()),
  'settings:getOverlayShortcut': invoke(none, type<string>()),
  'settings:setOverlayShortcut': invoke(z.tuple([text]), type<void>()),
  'settings:getOverlayShortcutStatus': invoke(none, type<OverlayShortcutStatus>()),
  // El compañero Talk (§15.10): ajuste por PC, no sincroniza. El set acepta
  // un parche y devuelve el ajuste resultante, ya saneado.
  'settings:getTalk': invoke(none, type<TalkSettings>()),
  'settings:setTalk': invoke(
    z.tuple([
      z
        .object({
          enabled: z.boolean().optional(),
          engine: z.enum(TALK_ENGINES).optional(),
          apiModel: z.enum(TALK_API_MODELS).optional(),
          localModel: z.enum(TALK_LOCAL_MODELS).optional(),
          webSearch: z.boolean().optional(),
          actions: z.boolean().optional(),
        })
        .strict(),
    ]),
    type<TalkSettings>(),
  ),
  'settings:getBackupIntervalHours': invoke(none, type<number>()),
  'settings:setBackupIntervalHours': invoke(z.tuple([z.number()]), type<void>()),
  'settings:getBackupCount': invoke(none, type<number>()),
  'settings:setBackupCount': invoke(z.tuple([z.number()]), type<void>()),
  'settings:getSyncFailure': invoke(none, type<SyncFailureInfo | null>()),
  'settings:getCredentials': invoke(none, type<CredentialsValues>()),
  'settings:getSaveStorageProvider': invoke(none, type<SaveStorageProvider>()),
  'settings:setCredentials': invoke(
    z.tuple([credentialsValues, saveStorageProvider.optional()]),
    type<SaveCredentialsResult>(),
  ),
  'settings:storageMigrationProgress': event(type<StorageMigrationProgress>()),
  // CLV-H5: whether the saved destination answers (null: not checked yet).
  'settings:getStorageCheck': invoke(none, type<StorageCheck | null>()),
  'settings:checkStorage': invoke(none, type<StorageCheck>()),
  // V19-8: what is known about each saved key, and «Check now» for the
  // services with a free request (shared/keyHealth.ts, CHECKABLE_KEYS).
  'settings:getKeyHealth': invoke(none, type<KeyHealth>()),
  'settings:checkKey': invoke(z.tuple([z.enum(CHECKABLE_KEYS)]), type<KeyState>()),
  'settings:exportCredentials': invoke(z.tuple([text]), type<string>()),
  'settings:importCredentials': invoke(z.tuple([text]), type<CredentialsImportResult>()),
  'settings:getStartupKeysImport': invoke(none, type<StartupKeysImport[]>()),
  // RES-H6/H7: los avisos del fichero de ajustes, una vez cada uno.
  'settings:takeConfigNotices': invoke(none, type<ConfigNotice[]>()),
  'settings:configNoticesPending': event(type<void>()),
  'settings:openDataFolder': invoke(none, type<void>()),

  // ── curiosities / memories / achievements / radar ────────────────────────
  'curiosities:getAll': invoke(none, type<CuriositySummary[]>()),
  'curiosities:getStatus': invoke(none, type<CuriositiesStatus>()),
  'curiosities:runBackfill': invoke(none, type<void>()),
  'curiosities:activity': event(type<CuriosityActivityEvent>()),
  'memories:getAll': invoke(none, type<GeneratedMemorySummary[]>()),
  'memories:getStatus': invoke(none, type<MemoriesStatus>()),
  'memories:runBackfill': invoke(none, type<void>()),
  'memories:regenerateStale': invoke(none, type<void>()),
  'memories:stop': invoke(none, type<void>()),
  'memories:getRewritePlan': invoke(none, type<MemoriesRewritePlan>()),
  'memories:rewrite': invoke(z.tuple([memoriesRewriteRequest]), type<number>()),
  'memories:activity': event(type<MemoryActivityEvent>()),
  'playerDna:get': invoke(none, type<PlayerDnaState>()),
  'playerDna:generate': invoke(none, type<PlayerDnaState>()),
  // Plan > Upcoming: el calendario de lanzamientos guardado en este PC.
  'upcoming:getFeed': invoke(none, type<UpcomingFeed>()),
  'upcoming:getStatus': invoke(none, type<UpcomingStatus>()),
  'upcoming:refresh': invoke(none, type<UpcomingStatus>()),
  'upcoming:getPlatforms': invoke(none, type<UpcomingPlatform[]>()),
  'upcoming:setPlatforms': invoke(z.tuple([z.array(z.enum(UPCOMING_PLATFORMS))]), type<void>()),
  'achievements:getForGame': invoke(z.tuple([id]), type<GameAchievements>()),
  'achievements:getStatus': invoke(none, type<AchievementsStatus>()),
  'achievements:getOverview': invoke(
    z.tuple([z.number().nullable()]),
    type<AchievementsOverview>(),
  ),
  'achievements:getSessionUnlocks': invoke(none, type<SessionUnlock[]>()),
  'achievements:sync': invoke(z.tuple([z.boolean()]), type<number>()),
  'achievements:stop': invoke(none, type<void>()),
  'achievements:retryFailed': invoke(none, type<number>()),
  'achievements:refreshGame': invoke(z.tuple([id]), type<boolean>()),
  'achievements:replacePlacements': invoke(z.tuple([id]), type<number>()),
  'achievements:activity': event(type<AchievementActivityEvent>()),
  'radar:list': invoke(none, type<RadarGame[]>()),
  'radar:dismiss': invoke(z.tuple([z.number()]), type<boolean>()),
  'radar:activity': event(type<RadarActivityEvent>()),

  // ── ask your library (paleta de Ctrl K) ──────────────────────────────────
  'askLibrary:status': invoke(none, type<AskLibraryAvailability>()),
  'askLibrary:interpret': invoke(z.tuple([askLibraryRequestSchema]), type<AskLibraryResult>()),
  // El compañero Talk (§15.10). Todo menos `status` se rechaza con Talk
  // apagado; los turnos avisan de lo que pasa por `talk:event`.
  // `fresh`: vuelve a buscar el Claude Code de este PC sin la caché de 60 s.
  'talk:status': invoke(z.tuple([z.boolean().optional()]), type<TalkStatus>()),
  'talk:listConversations': invoke(
    z.tuple([z.number().int().min(1).max(TALK_LIST_MAX).optional()]),
    type<TalkConversationSummary[] | TalkRefusal>(),
  ),
  'talk:getConversation': invoke(
    z.tuple([z.string().min(1).max(64)]),
    type<TalkConversationDetail | null | TalkRefusal>(),
  ),
  'talk:startTurn': invoke(
    z.tuple([
      z
        .object({
          conversationId: z.string().min(1).max(64).nullable(),
          text: z.string().max(TALK_MESSAGE_MAX),
          gameId: z.string().min(1).max(64).nullable().optional(),
          imageIds: z.array(z.string().min(1).max(64)).max(TALK_IMAGES_PER_REQUEST).optional(),
          retry: z.boolean().optional(),
        })
        .strict(),
    ]),
    type<StartTurnResult>(),
  ),
  // Una imagen para el próximo mensaje (pegada, soltada o elegida), ya
  // reducida por el renderer: el main la comprueba por sus bytes y la guarda
  // en la carpeta de Talk. Quitar una pendiente borra su fichero.
  'talk:addImage': invoke(
    z.tuple([
      z
        .custom<Uint8Array>((value) => value instanceof Uint8Array, 'Expected bytes')
        .refine((bytes) => bytes.byteLength > 0 && bytes.byteLength <= TALK_IMAGE_MAX_BYTES, {
          message: 'Picture too large',
        }),
    ]),
    type<TalkAddImageResult>(),
  ),
  'talk:discardImage': invoke(z.tuple([z.string().min(1).max(64)]), type<boolean>()),
  'talk:cancel': invoke(z.tuple([z.string().min(1).max(64)]), type<boolean>()),
  // Buscar (título y mensajes, sin mayúsculas ni tildes, todas las palabras;
  // vacío = []), renombrar (limpia y recorta a TALK_TITLE_MAX; vacío = rechazo
  // `empty`), borrar (corta su turno; el cuaderno se queda) y de qué hablar en
  // una conversación vacía (solo la biblioteca de este PC, sin modelo).
  'talk:searchConversations': invoke(
    z.tuple([z.string().max(TALK_SEARCH_QUERY_MAX)]),
    type<TalkSearchResult[] | TalkRefusal>(),
  ),
  'talk:renameConversation': invoke(
    z.tuple([z.string().min(1).max(64), z.string().max(500)]),
    type<TalkConversationSummary | null | TalkRefusal>(),
  ),
  'talk:deleteConversation': invoke(
    z.tuple([z.string().min(1).max(64)]),
    type<boolean | TalkRefusal>(),
  ),
  'talk:starters': invoke(none, type<TalkStarter[] | TalkRefusal>()),
  // La ficha corta de un juego de fuera (catálogo IGDB), al pulsarlo en la
  // charla. `unavailable`: sin claves o sin red. null: no existe.
  'talk:catalogGame': invoke(
    z.tuple([z.number().int().positive()]),
    type<TalkCatalogCard | null | 'unavailable'>(),
  ),
  // Lo que hizo Talk en una respuesta (sus «manos»), por mensaje y posición en
  // su registro: deshacerlo, o pulsar una propuesta de estado (la persona ya
  // aplicó el cambio con el mismo flujo que la ficha y manda lo que creó).
  'talk:undoAction': invoke(
    z.tuple([z.string().min(1).max(64), z.number().int().min(0).max(500)]),
    type<TalkActionResult>(),
  ),
  'talk:settleProposal': invoke(
    z.tuple([
      z.string().min(1).max(64),
      z.number().int().min(0).max(500),
      z
        .object({
          outcome: z.enum(['accepted', 'declined']),
          created: z
            .object({
              eventIds: z.array(z.string().min(1).max(64)).max(4),
              iterationId: z.string().min(1).max(64).nullable(),
            })
            .strict()
            .optional(),
        })
        .strict(),
    ]),
    type<TalkActionResult>(),
  ),
  'talk:event': event(type<TalkEvent>()),
  // El cuaderno visto y editado por la persona (fase 3). Con Talk apagado,
  // rechazo `talk_off`. Lo que escribe la persona lleva origen `user`.
  'notebook:get': invoke(none, type<NotebookView | TalkRefusal>()),
  // Aplica la regla de lo jugado (§15.10.4): al abrir Talk o el cuaderno.
  'notebook:checkCalls': invoke(
    none,
    type<{ attached: number; merged: number; resolved: number } | TalkRefusal>(),
  ),
  'notebook:addNote': invoke(
    z.tuple([
      z
        .object({ section: z.enum(NOTEBOOK_SECTIONS), text: z.string().max(NOTE_TEXT_MAX) })
        .strict(),
    ]),
    type<NotebookNote | null | TalkRefusal>(),
  ),
  'notebook:rewriteNote': invoke(
    z.tuple([z.string().min(1).max(64), z.string().max(NOTE_TEXT_MAX)]),
    type<NotebookNote | null | TalkRefusal>(),
  ),
  'notebook:confirmNote': invoke(
    z.tuple([z.string().min(1).max(64)]),
    type<NotebookNote | null | TalkRefusal>(),
  ),
  'notebook:removeNote': invoke(
    z.tuple([z.string().min(1).max(64)]),
    type<boolean | TalkRefusal>(),
  ),
  // La persona da por bueno o por malo un pronóstico, cambia el veredicto o
  // retira el suyo con `open` (el agua del cielo).
  'notebook:resolveCall': invoke(
    z.tuple([z.string().min(1).max(64), z.enum(['open', 'right', 'wrong'])]),
    type<NotebookCall | null | TalkRefusal>(),
  ),
  // La persona borra un pronóstico (el modelo no puede).
  'notebook:removeCall': invoke(
    z.tuple([z.string().min(1).max(64)]),
    type<boolean | TalkRefusal>(),
  ),
  'notebook:latestCallForGame': invoke(
    z.tuple([z.string().min(1).max(64)]),
    type<NotebookCall | null | TalkRefusal>(),
  ),
} as const;

export type Contract = typeof contract;
export type ChannelName = keyof Contract;
