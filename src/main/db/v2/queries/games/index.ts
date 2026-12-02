// Escrituras sobre juegos en 2.0 (paquete P2 de CONSULTAS.md §4): altas,
// edición, Plan, borrado, appid de Steam y reinicio de endless.

export { createGameWithDetails, type CreateGameOptions } from './createGameWithDetails';
export { createPlannedGame } from './createPlannedGame';
export { promotePlannedGame, type PromotePlannedGameOptions } from './promotePlannedGame';
export { moveToPlan } from './moveToPlan';
export { deleteGame } from './deleteGame';
export { updateGame } from './updateGame';
export { setSteamAppId } from './setSteamAppId';
export { resetEndlessState } from './resetEndlessState';
export { reorderUpNext, setPlanPinned } from './planPins';
export { readPlanEntry } from './planEntry';
export {
  byHandEnrichment,
  findLiveGameIdForIgdb,
  planEnrichmentRequest,
  type EnrichmentRequest,
  type GameEnrichmentData,
  type NewGameChoices,
} from './newGame';
export {
  assertInitialAmounts,
  assertInitialStatus,
  writeInitialPapers,
  type InitialPlaythroughInput,
} from './initialPlaythrough';
export { GameWriteError, isGameWriteError, type GameWriteErrorCode } from './errors';
