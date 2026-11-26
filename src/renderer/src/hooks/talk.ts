import { useEffect, useRef } from 'react';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  NotebookCall,
  NotebookNote,
  NotebookSection,
  NotebookView,
  StartTurnRequest,
  StartTurnResult,
  TalkConversationDetail,
  TalkConversationSummary,
  TalkEvent,
  TalkRefusal,
  TalkStatus,
} from '../../../shared/companion';
import { queryKeys } from './queryKeys';

// Los ganchos del compañero Talk (§15.10). Con Talk apagado el main contesta
// con un rechazo `talk_off`, que aquí llega como dato, no como error.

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

// ── El estado de Talk, con «Check again» ────────────────────────────────────

/** Vuelve a mirar el Claude Code de este PC sin la caché de 60 s del main. */
export const useCheckTalkAgain = (): UseMutationResult<TalkStatus, Error, void, unknown> => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => window.api.talk.status(true),
    onSuccess: (status) => queryClient.setQueryData(queryKeys.talk.status, status),
  });
};

// ── El cuaderno visto por la persona ────────────────────────────────────────
//
// Cuelga de `notebook.all`: el aviso `data:changed` del dominio `notebook`
// (lo que escribe el modelo, lo que llega por sync) lo refresca solo.

export const useNotebook = (enabled = true): UseQueryResult<NotebookView | TalkRefusal, Error> =>
  useQuery({
    queryKey: queryKeys.notebook.all,
    queryFn: () => window.api.notebook.get(),
    enabled,
  });

const useNotebookMutation = <TInput, TResult>(
  fn: (input: TInput) => Promise<TResult>,
): UseMutationResult<TResult, Error, TInput, unknown> => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.notebook.all });
    },
  });
};

export const useAddNote = (): UseMutationResult<
  NotebookNote | null | TalkRefusal,
  Error,
  { section: NotebookSection; text: string },
  unknown
> => useNotebookMutation((input) => window.api.notebook.addNote(input));

export const useRewriteNote = (): UseMutationResult<
  NotebookNote | null | TalkRefusal,
  Error,
  { id: string; text: string },
  unknown
> => useNotebookMutation(({ id, text }) => window.api.notebook.rewriteNote(id, text));

export const useConfirmNote = (): UseMutationResult<
  NotebookNote | null | TalkRefusal,
  Error,
  string,
  unknown
> => useNotebookMutation((id: string) => window.api.notebook.confirmNote(id));

export const useRemoveNote = (): UseMutationResult<boolean | TalkRefusal, Error, string, unknown> =>
  useNotebookMutation((id: string) => window.api.notebook.removeNote(id));

/** El pronóstico más reciente sobre un juego (la caja y la ficha). */
export const useLatestCallForGame = (
  gameId: string,
  enabled: boolean,
): UseQueryResult<NotebookCall | null | TalkRefusal, Error> =>
  useQuery({
    queryKey: [...queryKeys.notebook.all, 'game', gameId],
    queryFn: () => window.api.notebook.latestCallForGame(gameId),
    enabled,
  });

/** Un rechazo de Talk (apagado…) en vez de datos. */
export const isRefusal = (value: unknown): value is TalkRefusal =>
  typeof value === 'object' && value !== null && (value as { ok?: unknown }).ok === false;
