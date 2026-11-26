import { invoke, subscribe } from '../ipc';
import type {
  StartTurnRequest,
  StartTurnResult,
  TalkConversationDetail,
  TalkConversationSummary,
  TalkEvent,
  TalkRefusal,
  TalkStatus,
} from '../../shared/companion';

// El compañero Talk (AFTERPLAY-2.0.md §15.10). Con Talk apagado, todo menos
// `status` contesta con un rechazo `talk_off`.
export const talkApi = {
  status: (): Promise<TalkStatus> => invoke('talk:status'),
  listConversations: (limit?: number): Promise<TalkConversationSummary[] | TalkRefusal> =>
    invoke('talk:listConversations', limit),
  getConversation: (id: string): Promise<TalkConversationDetail | null | TalkRefusal> =>
    invoke('talk:getConversation', id),
  startTurn: (request: StartTurnRequest): Promise<StartTurnResult> =>
    invoke('talk:startTurn', request),
  cancel: (conversationId: string): Promise<boolean> => invoke('talk:cancel', conversationId),
  onEvent: (callback: (event: TalkEvent) => void): (() => void) =>
    subscribe('talk:event', callback),
};
