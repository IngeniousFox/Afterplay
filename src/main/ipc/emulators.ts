import { handle } from './contractHandlers';
import type { CreateEmulatorInput } from '../../shared/types';
import { appCtx } from '../db/v2/appDb';
import { createEmulator, deleteEmulator, getEmulators } from '../db/v2/queries/sessions';
import { emulatorPathProblem } from '../lib/emulatorPath';
import type { EmulatorId } from '../../shared/entityIds';

// EMULADORES.md — registro de emuladores (Ajustes). El watcher los vigila
// con el mismo barrido que los juegos; ver getWatchTargets.
export const registerEmulatorsHandlers = (): void => {
  handle('emulators:getAll', async () => {
    return getEmulators(appCtx());
  });

  // EMU-H1 / AJU-H2 / EMU-H3: a path with no file, or one already linked to a
  // game or another emulator on this PC, is refused with the reason.
  handle('emulators:create', async (_event, input: CreateEmulatorInput) => {
    const problem = emulatorPathProblem(appCtx(), input.executablePath);
    if (problem) throw new Error(problem);
    return createEmulator(appCtx(), { ...input, executablePath: input.executablePath.trim() });
  });

  handle('emulators:delete', async (_event, id: EmulatorId) => {
    return deleteEmulator(appCtx(), id);
  });
};
