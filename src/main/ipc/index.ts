import { registerAchievementsHandlers } from './achievements';
import { registerAskLibraryHandlers } from './askLibrary';
import { registerBackupHandlers } from './backup';
import { registerCuriositiesHandlers } from './curiosities';
import { registerCutoverHandlers } from './cutover';
import { registerDevicesHandlers } from './devices';
import { registerDialogHandlers } from './dialog';
import { registerEmulatorsHandlers } from './emulators';
import { registerExternalHandlers } from './external';
import { registerGamesHandlers } from './games';
import { registerHltbHandlers } from './hltb';
import { registerIgdbHandlers } from './igdb';
import { registerImagesHandlers } from './images';
import { registerIterationsHandlers } from './iterations';
import { registerMemoriesHandlers } from './memories';
import { registerRadarHandlers } from './radar';
import { registerSavesHandlers } from './saves';
import { registerScanHandlers } from './scan';
import { registerSessionsHandlers } from './sessions';
import { registerSettingsHandlers } from './settings';
import { registerSgdbHandlers } from './sgdb';
import { registerSpendHandlers } from './spend';
import { registerStateEventsHandlers } from './stateEvents';
import { registerStatsHandlers } from './stats';
import { registerSyncHandlers } from './sync';
import { registerWindowHandlers } from './window';

// Punto de entrada único: main/index.ts llama a esto una vez y listo.
// Dominio nuevo (igdb...) = archivo propio con su registerXxxHandlers() +
// añadirlo aquí abajo.
export const registerIpcHandlers = (): void => {
  registerWindowHandlers();
  registerDialogHandlers();
  registerDevicesHandlers();
  registerBackupHandlers();
  registerGamesHandlers();
  registerEmulatorsHandlers();
  registerIterationsHandlers();
  registerSessionsHandlers();
  registerStateEventsHandlers();
  registerStatsHandlers();
  registerSpendHandlers();
  registerIgdbHandlers();
  registerExternalHandlers();
  registerHltbHandlers();
  registerSgdbHandlers();
  registerImagesHandlers();
  registerSavesHandlers();
  registerScanHandlers();
  registerSettingsHandlers();
  registerCuriositiesHandlers();
  registerMemoriesHandlers();
  registerAchievementsHandlers();
  registerRadarHandlers();
  registerSyncHandlers();
  registerCutoverHandlers();
  registerAskLibraryHandlers();
};
