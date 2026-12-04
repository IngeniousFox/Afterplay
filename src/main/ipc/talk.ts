import { BrowserWindow } from 'electron';
import type { TalkRefusal } from '../../shared/companion';
import { appCtx } from '../db/v2/appDb';
import {
  latestCallForGame,
  notebookView,
  userAddNote,
  userConfirmNote,
  userRemoveCall,
  userRemoveNote,
  userResolveCall,
  userRewriteNote,
} from '../companion/notebookEdits';
import { CatalogUnavailable, companionCatalog } from '../companion/catalog';
import { applyCallChecks } from '../companion/callChecks';
import { getTalkSettings } from '../companion/settings';
import { getTalkService, setTalkEventSink } from '../companion/talkApp';
import { emit, handle } from './contractHandlers';

// El compañero Talk (AFTERPLAY-2.0.md §15.10): conversaciones, turnos y el
// cuaderno visto por la persona. Todo menos el estado se rechaza con Talk
// apagado. Los eventos de un turno van a todas las ventanas abiertas.

const TALK_OFF: TalkRefusal = {
  ok: false,
  reason: 'talk_off',
  message: 'Talk is turned off on this PC.',
};

/** Ejecuta solo con Talk encendido. */
const whenOn = <T>(fn: () => T): T | TalkRefusal => (getTalkSettings().enabled ? fn() : TALK_OFF);

export const registerTalkHandlers = (): void => {
  setTalkEventSink((event) => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed()) emit(window.webContents, 'talk:event', event);
    }
  });
  handle('talk:status', (_event, fresh) => getTalkService().status(fresh === true));
  handle('talk:listConversations', (_event, limit) => getTalkService().listConversations(limit));
  handle('talk:getConversation', (_event, id) => getTalkService().getConversation(id));
  handle('talk:startTurn', (_event, request) => getTalkService().startTurn(request));
  handle('talk:cancel', (_event, conversationId) => getTalkService().cancel(conversationId));
  handle('talk:addImage', (_event, bytes) => getTalkService().addImage(bytes));
  handle('talk:discardImage', (_event, id) => getTalkService().discardImage(id));
  handle('talk:undoAction', (_event, messageId, index) =>
    getTalkService().undoAction(messageId, index),
  );
  handle('talk:settleProposal', (_event, messageId, index, settle) =>
    getTalkService().settleProposal(messageId, index, settle),
  );
  handle('talk:searchConversations', (_event, query) =>
    getTalkService().searchConversations(query),
  );
  handle('talk:renameConversation', (_event, id, title) =>
    getTalkService().renameConversation(id, title),
  );
  handle('talk:deleteConversation', (_event, id) => getTalkService().deleteConversation(id));
  handle('talk:starters', () => getTalkService().starters());
  handle('talk:catalogGame', async (_event, igdbId) => {
    // Lo pide la persona al pulsar un juego de fuera: el mismo catálogo que
    // las herramientas (en e2e, el de mentira; `getTalkService` lo prepara).
    getTalkService();
    try {
      return await companionCatalog().game(igdbId);
    } catch (error) {
      if (error instanceof CatalogUnavailable) return 'unavailable' as const;
      throw error;
    }
  });

  handle('notebook:get', () => whenOn(() => notebookView(appCtx())));
  handle('notebook:checkCalls', () => whenOn(() => applyCallChecks(appCtx())));
  handle('notebook:addNote', (_event, input) => whenOn(() => userAddNote(appCtx(), input)));
  handle('notebook:rewriteNote', (_event, id, text) =>
    whenOn(() => userRewriteNote(appCtx(), id, text)),
  );
  handle('notebook:confirmNote', (_event, id) => whenOn(() => userConfirmNote(appCtx(), id)));
  handle('notebook:removeNote', (_event, id) => whenOn(() => userRemoveNote(appCtx(), id)));
  handle('notebook:resolveCall', (_event, id, resolution) =>
    whenOn(() => userResolveCall(appCtx(), id, resolution)),
  );
  handle('notebook:removeCall', (_event, id) => whenOn(() => userRemoveCall(appCtx(), id)));
  handle('notebook:latestCallForGame', (_event, gameId) =>
    whenOn(() => latestCallForGame(appCtx(), gameId)),
  );
};
