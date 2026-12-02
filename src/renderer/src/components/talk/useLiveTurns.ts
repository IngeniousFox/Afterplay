import { useCallback, useSyncExternalStore } from 'react';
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

// LOS TURNOS EN VIVO VIVEN FUERA DE LA PANTALLA (TLK-H20). Con el estado
// dentro de Talk, ir a Games a mitad de respuesta lo tiraba y los eventos que
// llegaban mientras tanto se perdían: al volver, solo la pregunta y «Send» en
// vez del texto que iba llegando y «Stop». Ahora un almacén del renderer
// escucha `talk:event` desde la primera vez que se abre Talk y no deja de
// hacerlo; la pantalla solo lo lee.

/** Lo vivo de todas las conversaciones, por id. */
export type LiveTurns = Readonly<Record<string, LiveTurn>>;

/** El almacén (puro y sin ventana: se prueba solo). */
export function createLiveStore(): {
  get: () => LiveTurns;
  apply: (event: TalkEvent) => void;
  clear: (conversationId: string) => void;
  subscribe: (listener: () => void) => () => void;
} {
  let state: LiveTurns = {};
  const listeners = new Set<() => void>();
  const set = (next: LiveTurns): void => {
    if (next === state) return;
    state = next;
    for (const listener of listeners) listener();
  };
  return {
    get: () => state,
    apply: (event) => {
      const previous = state[event.conversationId];
      const next = reduceLive(previous, event);
      if (next && next !== previous) set({ ...state, [event.conversationId]: next });
    },
    clear: (conversationId) => {
      if (!(conversationId in state)) return;
      const next = { ...state };
      delete next[conversationId];
      set(next);
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/**
 * La charla que está contestando, para abrirla al entrar en Talk (V13-2): la
 * de un turno en vivo o, si la ventana se recargó, la que el main dice que
 * está en marcha. `undefined` mientras no se sabe (la lista aún no llegó);
 * null si no hay ninguna.
 */
export function runningTalk(
  live: LiveTurns,
  list: readonly { id: string; running: boolean }[] | null,
): string | null | undefined {
  const fromLive = Object.entries(live).find(([, turn]) => turn.status === 'running')?.[0];
  if (fromLive) return fromLive;
  if (!list) return undefined;
  return list.find((talk) => talk.running)?.id ?? null;
}

const liveStore = createLiveStore();
let listening = false;

/** Empieza a escuchar una vez, para siempre (Talk puede desmontarse a mitad de turno). */
function listenOnce(): void {
  if (listening || typeof window === 'undefined' || !window.api?.talk) return;
  listening = true;
  window.api.talk.onEvent(liveStore.apply);
}

export function useLiveTurns(): {
  live: LiveTurns;
  clear: (conversationId: string) => void;
} {
  listenOnce();
  const live = useSyncExternalStore(liveStore.subscribe, liveStore.get);
  // Lo que toca a react-query (volver a leer la charla al empezar y al acabar).
  useTalkEvents(useCallback(() => undefined, []));
  const clear = useCallback((conversationId: string) => liveStore.clear(conversationId), []);
  return { live, clear };
}
