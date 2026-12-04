import { invoke, subscribe } from '../ipc';
import type {
  CallResolution,
  NotebookCall,
  NotebookNote,
  NotebookSection,
  NotebookView,
  StartTurnRequest,
  StartTurnResult,
  TalkActionResult,
  TalkAddImageResult,
  TalkConversationDetail,
  TalkConversationSummary,
  TalkEvent,
  TalkRefusal,
  TalkSearchResult,
  TalkCatalogCard,
  TalkStarter,
  TalkStatus,
} from '../../shared/companion';

// El compañero Talk (AFTERPLAY-2.0.md §15.10). Con Talk apagado, todo menos
// `status` contesta con un rechazo `talk_off`.
export const talkApi = {
  /** `fresh`: vuelve a buscar el Claude Code de este PC sin caché. */
  status: (fresh?: boolean): Promise<TalkStatus> => invoke('talk:status', fresh),
  listConversations: (limit?: number): Promise<TalkConversationSummary[] | TalkRefusal> =>
    invoke('talk:listConversations', limit),
  getConversation: (id: string): Promise<TalkConversationDetail | null | TalkRefusal> =>
    invoke('talk:getConversation', id),
  startTurn: (request: StartTurnRequest): Promise<StartTurnResult> =>
    invoke('talk:startTurn', request),
  cancel: (conversationId: string): Promise<boolean> => invoke('talk:cancel', conversationId),
  /** Título y mensajes, sin mayúsculas ni tildes, todas las palabras. Vacío = []. */
  searchConversations: (query: string): Promise<TalkSearchResult[] | TalkRefusal> =>
    invoke('talk:searchConversations', query),
  /** Null si no existe; rechazo `empty` si queda vacío. No reordena la lista. */
  renameConversation: (
    id: string,
    title: string,
  ): Promise<TalkConversationSummary | null | TalkRefusal> =>
    invoke('talk:renameConversation', id, title),
  /** Corta su turno si lo hay; las notas y los pronósticos se quedan. */
  deleteConversation: (id: string): Promise<boolean | TalkRefusal> =>
    invoke('talk:deleteConversation', id),
  starters: (): Promise<TalkStarter[] | TalkRefusal> => invoke('talk:starters'),
  catalogGame: (igdbId: number): Promise<TalkCatalogCard | null | 'unavailable'> =>
    invoke('talk:catalogGame', igdbId),
  /** Una imagen para el próximo mensaje, ya reducida (bytes de PNG, JPEG, WebP o GIF). */
  addImage: (bytes: Uint8Array): Promise<TalkAddImageResult> => invoke('talk:addImage', bytes),
  /** Quita una pendiente (y su fichero). */
  discardImage: (id: string): Promise<boolean> => invoke('talk:discardImage', id),
  /** Deshace lo que hizo Talk: la acción `index` del registro de esa respuesta. */
  undoAction: (messageId: string, index: number): Promise<TalkActionResult> =>
    invoke('talk:undoAction', messageId, index),
  /** Una propuesta de estado pulsada (aceptada: ya aplicada, con lo que creó) o descartada. */
  settleProposal: (
    messageId: string,
    index: number,
    settle: {
      outcome: 'accepted' | 'declined';
      created?: { eventIds: string[]; iterationId: string | null };
    },
  ): Promise<TalkActionResult> => invoke('talk:settleProposal', messageId, index, settle),
  onEvent: (callback: (event: TalkEvent) => void): (() => void) =>
    subscribe('talk:event', callback),
};

// El cuaderno visto y editado por la persona: lo suyo lleva origen `user`.
export const notebookApi = {
  get: (): Promise<NotebookView | TalkRefusal> => invoke('notebook:get'),
  checkCalls: (): Promise<{ attached: number; merged: number; resolved: number } | TalkRefusal> =>
    invoke('notebook:checkCalls'),
  addNote: (input: {
    section: NotebookSection;
    text: string;
  }): Promise<NotebookNote | null | TalkRefusal> => invoke('notebook:addNote', input),
  rewriteNote: (id: string, text: string): Promise<NotebookNote | null | TalkRefusal> =>
    invoke('notebook:rewriteNote', id, text),
  confirmNote: (id: string): Promise<NotebookNote | null | TalkRefusal> =>
    invoke('notebook:confirmNote', id),
  removeNote: (id: string): Promise<boolean | TalkRefusal> => invoke('notebook:removeNote', id),
  resolveCall: (
    id: string,
    resolution: CallResolution,
  ): Promise<NotebookCall | null | TalkRefusal> => invoke('notebook:resolveCall', id, resolution),
  removeCall: (id: string): Promise<boolean | TalkRefusal> => invoke('notebook:removeCall', id),
  latestCallForGame: (gameId: string): Promise<NotebookCall | null | TalkRefusal> =>
    invoke('notebook:latestCallForGame', gameId),
};
