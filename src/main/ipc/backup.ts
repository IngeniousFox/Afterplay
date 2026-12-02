import { createManualBackup } from '../db/manualBackup';
import { backupsDir } from '../db/dailyBackup';
import { openPathResult } from '../lib/openPath';
import { handle } from './contractHandlers';

export const registerBackupHandlers = (): void => {
  handle('backup:createManual', async (_event, directory: string) => {
    return createManualBackup(directory);
  });
  // DAT-H1: la carpeta de las copias, en el explorador, para volver a una a mano.
  handle('backup:openFolder', async () => openPathResult(backupsDir()));
};
