import { useEffect, useRef } from 'react';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  StartTurnRequest,
  StartTurnResult,
  TalkConversationDetail,
  TalkConversationSummary,
  TalkEvent,
  TalkRefusal,
  TalkStatus,
} from '../../../shared/companion';
import { queryKeys } from './queryKeys';

// Los ganchos del compañero Talk (§15.10). Todavía sin pantalla: la fase 3 los
// usa. Con Talk apagado el main contesta con un rechazo `talk_off`, que aquí
// llega como dato, no como error.

export const useTalkStatus = (): UseQueryResult<TalkStatus, Error> =>
  useQuery({
    queryKey: queryKeys.talk.status,
    queryFn: () => window.api.talk.status(),
    staleTime: 30_000,
  });

export const useTalkConversations = (): UseQueryResult<
  TalkConversationSummary[] | TalkRefusal,
  Error
> =>
  useQuery({
    queryKey: queryKeys.talk.conversations,
    queryFn: () => window.api.talk.listConversations(),
  });

export const useTalkConversation = (
  id: string | null,
): UseQueryResult<TalkConversationDetail | null | TalkRefusal, Error> =>
  useQuery({
    queryKey: queryKeys.talk.conversation(id ?? ''),
    queryFn: () => window.api.talk.getConversation(id ?? ''),
    enabled: id !== null,
  });

export const useStartTalkTurn = (): UseMutationResult<
  StartTurnResult,
  Error,
  StartTurnRequest,
  unknown
> => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: StartTurnRequest) => window.api.talk.startTurn(request),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.talk.conversations });
    },
  });
};

export const useCancelTalkTurn = (): UseMutationResult<boolean, Error, string, unknown> =>
  useMutation({ mutationFn: (conversationId: string) => window.api.talk.cancel(conversationId) });

/**
 * Escucha los eventos de los turnos. Al terminar uno (done, cancelled, error)
 * refresca la conversación y la lista: el main ya guardó los mensajes.
 */
export const useTalkEvents = (onEvent: (event: TalkEvent) => void): void => {
  const queryClient = useQueryClient();
  const handler = useRef(onEvent);
  useEffect(() => {
    handler.current = onEvent;
  }, [onEvent]);
  useEffect(
    () =>
      window.api.talk.onEvent((event) => {
        handler.current(event);
        if (event.type === 'done' || event.type === 'cancelled' || event.type === 'error') {
          void queryClient.invalidateQueries({
            queryKey: queryKeys.talk.conversation(event.conversationId),
          });
          void queryClient.invalidateQueries({ queryKey: queryKeys.talk.conversations });
        }
      }),
    [queryClient],
  );
};
