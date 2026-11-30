import { useCallback, useState } from 'react';
import type {
  TalkAction,
  TalkEngine,
  TalkErrorReason,
  TalkEvent,
  TalkOutsideGame,
  TalkRefAction,
  TalkShownGame,
  TalkToolGame,
} from '../../../../shared/companion';
import { useTalkEvents } from '../../hooks/talk';

// EL TURNO EN VIVO (fase 3): lo que va llegando por `talk:event` mientras el
// main habla con el motor. Se guarda por conversación; cuando el turno acaba,
// el main ya ha guardado los mensajes y la conversación se vuelve a leer, así
// que lo vivo solo se pinta mientras no esté guardado (y el fallo, que no se
// guarda, hasta el siguiente mensaje).

export type LiveRef = { kind: 'note' | 'call'; id: string; action: TalkRefAction };

export type LiveTurn = {
  turnId: string;
  text: string;
  tools: {
    summary: string;
    ok: boolean;
    games?: TalkToolGame[];
    outside?: TalkOutsideGame;
    shown?: TalkShownGame[];
    action?: TalkAction;
  }[];
  refs: LiveRef[];
  /** El motor del turno (lo dice `started`). */
  engine: TalkEngine | null;
  /** El modelo que contesta, en cuanto el motor lo dice. */
  model: string | null;
  /**
   * Cuántas referencias (notas, pronósticos) había al llegar el primer texto:
   * las de antes son el titular; las de después llegan tarde y esperan a que
   * el texto acabe de escribirse. Null mientras no hay texto.
   */
  refsBeforeText: number | null;
  status: 'running' | 'done' | 'cancelled' | 'error';
  messageId: string | null;
  error: { reason: TalkErrorReason; message: string } | null;
};

/** Un evento sobre el estado anterior (puro: se prueba solo). */
export function reduceLive(previous: LiveTurn | undefined, event: TalkEvent): LiveTurn | undefined {
  if (event.type === 'started') {
    return {
      turnId: event.turnId,
      text: '',
      tools: [],
      refs: [],
      engine: event.engine,
      model: null,
      refsBeforeText: null,
      status: 'running',
      messageId: null,
      error: null,
    };
  }
  // Un evento de otro turno (uno viejo que acaba tarde) no pisa el actual.
  const turn =
    previous && previous.turnId === event.turnId
      ? previous
      : {
          turnId: event.turnId,
          text: '',
          tools: [],
          refs: [],
          engine: null,
          model: null,
          refsBeforeText: null,
          status: 'running' as const,
          messageId: null,
          error: null,
        };
  if (previous && previous.turnId !== event.turnId && previous.status === 'running')
    return previous;
  switch (event.type) {
    case 'model':
      return { ...turn, model: event.model };
    case 'text':
      return {
        ...turn,
        text: turn.text + event.delta,
        refsBeforeText: turn.refsBeforeText ?? turn.refs.length,
      };
    case 'discard':
      // Lo escrito antes de una herramienta no era la respuesta: se quita, y
      // vuelve la frase de lo que hace mientras trabaja.
      return { ...turn, text: '', refsBeforeText: null };
    case 'tool':
      return {
        ...turn,
        tools: [
          ...turn.tools,
          {
            summary: event.summary,
            ok: event.ok,
            ...(event.games ? { games: event.games } : {}),
            ...(event.outside ? { outside: event.outside } : {}),
            ...(event.shown ? { shown: event.shown } : {}),
            ...(event.action ? { action: event.action } : {}),
          },
        ],
      };
    case 'note':
      return {
        ...turn,
        refs: [...turn.refs, { kind: 'note', id: event.noteId, action: event.kind }],
      };
    case 'call':
      return {
        ...turn,
        refs: [...turn.refs, { kind: 'call', id: event.callId, action: event.kind }],
      };
    case 'done':
      return { ...turn, status: 'done', messageId: event.messageId || null };
    case 'cancelled':
      return { ...turn, status: 'cancelled', messageId: event.messageId };
    case 'error':
      return { ...turn, status: 'error', error: { reason: event.reason, message: event.message } };
  }
}

export function useLiveTurns(): {
  live: Record<string, LiveTurn>;
  clear: (conversationId: string) => void;
} {
  const [live, setLive] = useState<Record<string, LiveTurn>>({});
  useTalkEvents(
    useCallback((event: TalkEvent) => {
      setLive((current) => {
        const next = reduceLive(current[event.conversationId], event);
        return next ? { ...current, [event.conversationId]: next } : current;
      });
    }, []),
  );
  const clear = useCallback((conversationId: string) => {
    setLive((current) => {
      if (!(conversationId in current)) return current;
      const next = { ...current };
      delete next[conversationId];
      return next;
    });
  }, []);
  return { live, clear };
}
