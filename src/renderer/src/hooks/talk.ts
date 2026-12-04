import { useEffect, useRef } from 'react';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CallResolution,
  NotebookCall,
  NotebookNote,
  NotebookSection,
  NotebookView,
  StartTurnRequest,
  StartTurnResult,
  TalkActionResult,
  TalkConversationDetail,
  TalkConversationSummary,
  TalkEvent,
  TalkRefusal,
  TalkSearchResult,
  TalkSettings,
  TalkStarter,
  TalkStatus,
} from '../../../shared/companion';
import { queryKeys } from './queryKeys';

// Las claves de Talk viven aquí y no en queryKeys.ts: este módulo se carga
// aparte y el arranque no paga por ellas.
export const talkKeys = {
  all: ['talk'] as const,
  status: ['talk', 'status'] as const,
  conversations: ['talk', 'conversations'] as const,
  conversation: (id: string) => ['talk', 'conversation', id] as const,
  searchAll: ['talk', 'search'] as const,
  search: (query: string) => ['talk', 'search', query] as const,
  starters: ['talk', 'starters'] as const,
};

/** Cambiar el ajuste Talk (Ajustes → Talk). Fija lo guardado y refresca Talk. */
export const useSetTalkSettings = (): UseMutationResult<
  TalkSettings,
  Error,
  Partial<TalkSettings>,
  unknown
> => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<TalkSettings>) => window.api.settings.setTalk(patch),
    onSuccess: (saved) => {
      queryClient.setQueryData(queryKeys.settings.talk, saved);
      // Encender o apagar Talk cambia su estado y lo que se puede leer.
      void queryClient.invalidateQueries({ queryKey: talkKeys.all });
    },
  });
};

// Los ganchos del compañero Talk (§15.10). Con Talk apagado el main contesta
// con un rechazo `talk_off`, que aquí llega como dato, no como error.

export const useTalkStatus = (): UseQueryResult<TalkStatus, Error> =>
  useQuery({
    queryKey: talkKeys.status,
    queryFn: () => window.api.talk.status(),
    staleTime: 30_000,
  });

/**
 * Las charlas, de la más reciente hacia atrás, hasta `limit` (TLK-H16: «Show
 * more» pide más; antes se quedaba en 50 para siempre). Al pedir más, lo de
 * antes se sigue viendo mientras llega.
 */
export const useTalkConversations = (
  limit: number,
): UseQueryResult<TalkConversationSummary[] | TalkRefusal, Error> =>
  useQuery({
    queryKey: [...talkKeys.conversations, limit],
    queryFn: () => window.api.talk.listConversations(limit),
    placeholderData: keepPreviousData,
  });

export const useTalkConversation = (
  id: string | null,
): UseQueryResult<TalkConversationDetail | null | TalkRefusal, Error> =>
  useQuery({
    queryKey: talkKeys.conversation(id ?? ''),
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
      void queryClient.invalidateQueries({ queryKey: talkKeys.conversations });
    },
  });
};

export const useCancelTalkTurn = (): UseMutationResult<boolean, Error, string, unknown> =>
  useMutation({ mutationFn: (conversationId: string) => window.api.talk.cancel(conversationId) });

/** Lo que hizo Talk en una respuesta: por su charla, su mensaje y su sitio en el registro. */
export type TalkActionTarget = { conversationId: string; messageId: string; index: number };

/**
 * Deshacer algo que hizo Talk. Lo que cambió (el Plan, las notas de un juego,
 * un estado) lo avisa el main con `data:changed`; aquí se refresca la charla,
 * que guarda en qué quedó.
 */
export const useUndoTalkAction = (): UseMutationResult<
  TalkActionResult,
  Error,
  TalkActionTarget,
  unknown
> => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ messageId, index }) => window.api.talk.undoAction(messageId, index),
    onSettled: (_result, _error, { conversationId }) => {
      void queryClient.invalidateQueries({ queryKey: talkKeys.conversation(conversationId) });
    },
  });
};

/** Una propuesta de estado pulsada: aceptada (ya aplicada, con lo que creó) o «Not now». */
export const useSettleTalkProposal = (): UseMutationResult<
  TalkActionResult,
  Error,
  TalkActionTarget & {
    outcome: 'accepted' | 'declined';
    created?: { eventIds: string[]; iterationId: string | null };
  },
  unknown
> => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ messageId, index, outcome, created }) =>
      window.api.talk.settleProposal(messageId, index, { outcome, created }),
    onSettled: (_result, _error, { conversationId }) => {
      void queryClient.invalidateQueries({ queryKey: talkKeys.conversation(conversationId) });
    },
  });
};

// ── Buscar, renombrar, borrar y empezar (fase 4) ────────────────────────────
//
// No hay aviso de cambios para la lista de charlas: tras renombrar o borrar se
// invalidan aquí la lista, el detalle de esa charla y las búsquedas a la vista.

/** Las charlas que casan con lo escrito (vacío: nada). Mientras llega lo nuevo, se queda lo anterior. */
export const useTalkSearch = (
  query: string,
): UseQueryResult<TalkSearchResult[] | TalkRefusal, Error> =>
  useQuery({
    queryKey: talkKeys.search(query),
    queryFn: () => window.api.talk.searchConversations(query),
    enabled: query.trim() !== '',
    placeholderData: keepPreviousData,
  });

/** De qué hablar en una charla vacía (solo de la biblioteca de este PC). */
export const useTalkStarters = (
  enabled: boolean,
): UseQueryResult<TalkStarter[] | TalkRefusal, Error> =>
  useQuery({
    queryKey: talkKeys.starters,
    queryFn: () => window.api.talk.starters(),
    enabled,
  });

export const useRenameTalk = (): UseMutationResult<
  TalkConversationSummary | null | TalkRefusal,
  Error,
  { id: string; title: string },
  unknown
> => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, title }) => window.api.talk.renameConversation(id, title),
    onSettled: (_result, _error, { id }) => {
      void queryClient.invalidateQueries({ queryKey: talkKeys.conversations });
      void queryClient.invalidateQueries({ queryKey: talkKeys.conversation(id) });
      void queryClient.invalidateQueries({ queryKey: talkKeys.searchAll });
    },
  });
};

export const useDeleteTalk = (): UseMutationResult<
  boolean | TalkRefusal,
  Error,
  string,
  unknown
> => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => window.api.talk.deleteConversation(id),
    onSettled: (_result, _error, id) => {
      queryClient.removeQueries({ queryKey: talkKeys.conversation(id) });
      void queryClient.invalidateQueries({ queryKey: talkKeys.conversations });
      void queryClient.invalidateQueries({ queryKey: talkKeys.searchAll });
    },
  });
};

/**
 * Escucha los eventos de los turnos. Al empezar uno (started) el main ya guardó
 * el mensaje de la persona: se relee la conversación para que lo traiga. Al
 * terminar (done, cancelled, error) refresca la conversación y la lista.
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
        // Una nota o un pronóstico nuevo: el cielo de arriba lo cuenta ya, no
        // al cambiar de charla (TLK-H17).
        if (event.type === 'note' || event.type === 'call' || event.type === 'done') {
          void queryClient.invalidateQueries({ queryKey: queryKeys.notebook.all });
        }
        if (event.type === 'started') {
          void queryClient.invalidateQueries({
            queryKey: talkKeys.conversation(event.conversationId),
          });
        } else if (event.type === 'done' || event.type === 'cancelled' || event.type === 'error') {
          void queryClient.invalidateQueries({
            queryKey: talkKeys.conversation(event.conversationId),
          });
          void queryClient.invalidateQueries({ queryKey: talkKeys.conversations });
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
    onSuccess: (status) => queryClient.setQueryData(talkKeys.status, status),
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

/** La persona da por bueno o por malo un pronóstico, lo cambia o retira el suyo (`open`). */
export const useResolveCall = (): UseMutationResult<
  NotebookCall | null | TalkRefusal,
  Error,
  { id: string; resolution: CallResolution },
  unknown
> =>
  useNotebookMutation(({ id, resolution }: { id: string; resolution: CallResolution }) =>
    window.api.notebook.resolveCall(id, resolution),
  );

/** La persona borra un pronóstico: sale del cuaderno, de la ficha y de las cuentas. */
export const useRemoveCall = (): UseMutationResult<boolean | TalkRefusal, Error, string, unknown> =>
  useNotebookMutation((id: string) => window.api.notebook.removeCall(id));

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

/**
 * Al abrir Talk o el cuaderno: la app contrasta los pronósticos con lo jugado
 * (§15.10.4) y luego se vuelve a leer el cuaderno. Nunca con Talk apagado.
 */
export const useCallChecks = (enabled: boolean): void => {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    void window.api.notebook
      .checkCalls()
      .then(() => queryClient.invalidateQueries({ queryKey: queryKeys.notebook.all }));
  }, [enabled, queryClient]);
};
