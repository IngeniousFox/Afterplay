import { BrowserWindow } from 'electron';
import { getTalkService, setTalkEventSink } from '../companion/talkApp';
import { emit, handle } from './contractHandlers';

// El compañero Talk (AFTERPLAY-2.0.md §15.10): conversaciones y turnos. El
// servicio rechaza todo (menos el estado) con Talk apagado. Los eventos de un
// turno van a todas las ventanas abiertas: la que lo empezó y la que lo mire.
export const registerTalkHandlers = (): void => {
  setTalkEventSink((event) => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed()) emit(window.webContents, 'talk:event', event);
    }
  });
  handle('talk:status', () => getTalkService().status());
  handle('talk:listConversations', (_event, limit) => getTalkService().listConversations(limit));
  handle('talk:getConversation', (_event, id) => getTalkService().getConversation(id));
  handle('talk:startTurn', (_event, request) => getTalkService().startTurn(request));
  handle('talk:cancel', (_event, conversationId) => getTalkService().cancel(conversationId));
};
