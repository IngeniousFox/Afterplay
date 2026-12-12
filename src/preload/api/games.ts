import { invoke } from '../ipc';
import type {
  CatalogLinkResult,
  CreateGameWithDetailsInput,
  CreatePlannedGameInput,
  GameDetail,
  GameListItem,
  GameRow,
  LaunchExecutableResult,
  PlannedGameExtras,
  PlannedGameListItem,
  PromotePlannedGameInput,
  SteamAppIdLookup,
  UpdateGamePatch,
} from '../../shared/types';
import type { GameInstallInfo } from '../../shared/devices';
import type { GameId } from '../../shared/entityIds';
import type { LinuxLaunchInfo, LinuxLaunchSettings } from '../../shared/linuxLaunch';

export const gamesApi = {
  getAll: (): Promise<GameListItem[]> => invoke('games:getAll'),
  // La lista del Plan viaja en DOS canales (la medida que lo justifica esta
  // en ipc/games.ts): getPlanned es el escueto que pagan todos sus
  // consumidores en cada 'data:changed', y getPlannedExtras lleva los
  // campos que SOLO mira la pantalla del Plan (sinopsis, porque, fecha
  // completa, notas, etiquetas, hero) — la pantalla los junta por id con
  // usePlannedGamesWithExtras.
  getPlanned: (): Promise<PlannedGameListItem[]> => invoke('games:getPlanned'),
  getPlannedExtras: (): Promise<PlannedGameExtras[]> => invoke('games:getPlannedExtras'),
  // "Up next" (PLAN-TO-PLAY.md 2.2) — fijar o soltar un planeado.
  setPlanPinned: (id: GameId, pinned: boolean): Promise<boolean> =>
    invoke('games:setPlanPinned', id, pinned),
  // Reordenar Up next arrastrando — los ids fijados, en su orden nuevo.
  reorderUpNext: (orderedIds: GameId[]): Promise<boolean> =>
    invoke('games:reorderUpNext', orderedIds),
  createPlanned: (input: CreatePlannedGameInput): Promise<GameRow> =>
    invoke('games:createPlanned', input),
  promote: (input: PromotePlannedGameInput): Promise<GameRow> => invoke('games:promote', input),
  moveToPlan: (gameId: GameId): Promise<GameRow> => invoke('games:moveToPlan', gameId),
  getById: (id: GameId): Promise<GameDetail | null> => invoke('games:getById', id),
  createWithDetails: (input: CreateGameWithDetailsInput): Promise<GameRow> =>
    invoke('games:createWithDetails', input),
  // «Find it in the catalogue»: a game with no IGDB link becomes that entry.
  linkToCatalog: (id: GameId, igdbId: number): Promise<CatalogLinkResult> =>
    invoke('games:linkToCatalog', id, igdbId),
  update: (id: GameId, patch: UpdateGamePatch): Promise<GameRow | null> =>
    invoke('games:update', id, patch),
  setSteamAppId: (id: GameId, appId: number | null): Promise<GameRow | null> =>
    invoke('games:setSteamAppId', id, appId),
  // V19-5: what the Steam store says about a saved id (separate: saving never waits).
  lookUpSteamAppId: (appId: number): Promise<SteamAppIdLookup> =>
    invoke('games:lookUpSteamAppId', appId),
  delete: (id: GameId): Promise<boolean> => invoke('games:delete', id),
  resetEndlessState: (id: GameId): Promise<boolean> => invoke('games:resetEndlessState', id),
  // Por gameId, no por ruta (§11.4): el main resuelve la de ESTE PC.
  launchExecutable: (gameId: GameId): Promise<LaunchExecutableResult> =>
    invoke('games:launchExecutable', gameId),
  openInstallDirectory: (gameId: GameId): Promise<LaunchExecutableResult> =>
    invoke('games:openInstallDirectory', gameId),
  // Linux: lo que este PC tiene para arrancar ese fichero, y lo elegido por juego.
  getLinuxLaunchInfo: (executablePath: string): Promise<LinuxLaunchInfo> =>
    invoke('games:getLinuxLaunchInfo', executablePath),
  setLinuxLaunch: (gameId: GameId, settings: LinuxLaunchSettings): Promise<void> =>
    invoke('games:setLinuxLaunch', gameId, settings),
  // En qué dispositivos está instalado (sin rutas) y si el exe de este PC existe.
  getInstallInfo: (gameId: GameId): Promise<GameInstallInfo> =>
    invoke('games:getInstallInfo', gameId),
};
