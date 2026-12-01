import { handle } from './contractHandlers';
import type { AddStateEventInput, UpdateStateEventPatch } from '../../shared/types';
import { appCtx } from '../db/v2/appDb';
import {
  addStateEvent,
  deleteStateEvent,
  getAllStateEvents,
  updateStateEvent,
} from '../db/v2/queries/playthroughs';
import type { SessionId, StateEventId } from '../../shared/entityIds';
import { trackedSessionNow } from '../watcher/runningGames';

export const registerStateEventsHandlers = (): void => {
  handle('stateEvents:add', async (_event, input: AddStateEventInput) => {
    // Un estado marcado ahora (`occurredAt: 'now'`) cierra la sesión viva como
    // el Stop (ipc/sessions.ts): con el reloj del watcher si la sigue, para no
    // dejarla abierta si la hora del sistema ha ido hacia atrás (H-010).
    return addStateEvent(appCtx(), input, {
      sessionNow: (sessionId) => trackedSessionNow(sessionId as SessionId),
    });
  });

  handle('stateEvents:getAll', async () => {
    return getAllStateEvents(appCtx());
  });

  handle('stateEvents:update', async (_event, id: StateEventId, patch: UpdateStateEventPatch) => {
    return updateStateEvent(appCtx(), id, patch);
  });

  handle('stateEvents:delete', async (_event, id: StateEventId) => {
    return deleteStateEvent(appCtx(), id);
  });
};
