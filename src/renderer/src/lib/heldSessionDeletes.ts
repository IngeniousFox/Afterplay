import { useSyncExternalStore } from 'react';
import { toast as sonnerToast } from 'sonner';
import type { GameId, SessionId } from '../../../shared/entityIds';
import { heldPlanRemovals } from './heldPlanRemovals';

// BORRAR UNA SESIÓN CON «UNDO» (REC-H5).
//
// Borrar una sesión le pone lápida a la fila y anula el enlace de sus logros
// (`deleteSession` en el main), y la lápida es lo que viaja por el sync: volver
// a darle vida a esa MISMA fila no se puede sin tocar el protocolo. Así que el
// borrado se RETIENE: al confirmar, la sesión desaparece de las listas y sale
// el aviso con «Undo»; solo cuando el aviso caduca se borra de verdad. Deshacer
// antes de eso no ha tocado nada: la fila sigue exactamente como estaba.
//
// Mientras se retiene, la página del juego la quita también de sus cifras
// (V16-2, lib/heldSessionView.ts): lista y cifras cuadran desde el primer
// instante. Si la ventana se cierra antes, el borrado se lanza al salir
// (`pagehide`).

/** Lo que dura la retención y su aviso. */
export const SESSION_DELETE_HOLD_MS = 10_000;

type Toast = {
  show: (
    message: string,
    options: { id: string; duration: number; action: { label: string; onClick: () => void } },
  ) => unknown;
  info: (message: string) => unknown;
  error: (message: string) => unknown;
  dismiss: (id: string) => unknown;
};

export type DeleteHold<K extends string> = {
  /** Retiene el borrado de `id`; `run` es el borrado de verdad. */
  hold: (input: { id: K; label: string; run: () => Promise<unknown> }) => void;
  /** Lanza ya todos los borrados retenidos (al salir). */
  flush: () => void;
  held: () => ReadonlySet<K>;
  subscribe: (listener: () => void) => () => void;
};

export type SessionDeleteHold = DeleteHold<SessionId>;

type Timers = {
  set: (run: () => void, ms: number) => unknown;
  clear: (handle: unknown) => void;
};

const realTimers: Timers = {
  set: (run, ms) => setTimeout(run, ms),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/** What the toast says while the delete is held, after Undo and on failure. */
export type HoldWords = {
  readonly idPrefix: string;
  readonly held: (label: string) => string;
  readonly back: (label: string) => string;
  readonly failed: (message: string) => string;
};

const SESSION_WORDS: HoldWords = {
  idPrefix: 'session-delete',
  held: (label) => `Deleted ${label}.`,
  back: (label) => `${label} is back.`,
  failed: (message) => `Couldn’t delete the session: ${message}`,
};

export const createSessionDeleteHold = (
  toast: Toast,
  timers: Timers = realTimers,
): SessionDeleteHold => createDeleteHold<SessionId>(toast, SESSION_WORDS, timers);

/**
 * The same hold for anything whose delete leaves a tombstone that cannot be
 * revived (V16-4: «Remove from Plan» uses it too).
 */
export const createDeleteHold = <K extends string>(
  toast: Toast,
  words: HoldWords,
  timers: Timers = realTimers,
): DeleteHold<K> => {
  const pending = new Map<K, { timer: unknown; commit: () => void }>();
  let snapshot: ReadonlySet<K> = new Set();
  const listeners = new Set<() => void>();
  const changed = (): void => {
    snapshot = new Set(pending.keys());
    for (const listener of listeners) listener();
  };

  const hold: DeleteHold<K>['hold'] = ({ id, label, run }) => {
    if (pending.has(id)) return;
    const toastId = `${words.idPrefix}-${id}`;
    const commit = (): void => {
      const entry = pending.get(id);
      if (!entry) return;
      timers.clear(entry.timer);
      pending.delete(id);
      toast.dismiss(toastId);
      void run()
        .catch((error: Error) => {
          toast.error(words.failed(error.message));
        })
        .finally(changed);
    };
    pending.set(id, { timer: timers.set(commit, SESSION_DELETE_HOLD_MS), commit });
    changed();
    toast.show(words.held(label), {
      id: toastId,
      duration: SESSION_DELETE_HOLD_MS,
      action: {
        label: 'Undo',
        onClick: () => {
          const entry = pending.get(id);
          if (!entry) return;
          timers.clear(entry.timer);
          pending.delete(id);
          changed();
          toast.info(words.back(label));
        },
      },
    });
  };

  return {
    hold,
    flush: () => {
      for (const entry of [...pending.values()]) entry.commit();
    },
    held: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
};

const sonner: Toast = {
  show: (message, options) => sonnerToast(message, options),
  info: (message) => sonnerToast(message),
  error: (message) => sonnerToast.error(message),
  dismiss: (id) => sonnerToast.dismiss(id),
};

export const sessionDeleteHold = createSessionDeleteHold(sonner);

// V16-4: «Remove from Plan» deletes the game (it only existed as a Plan
// entry), and that tombstone cannot be revived; so the removal is held for
// its Undo, and Undo leaves the entry exactly as it was (note, position,
// «On your Plan, since…»), because nothing was written.
export const planRemovalHold = createDeleteHold<GameId>(sonner, {
  idPrefix: 'plan-remove',
  held: (title) => `${title} is off your Plan.`,
  back: (title) => `${title} is back on your Plan.`,
  failed: (message) => `Couldn’t remove it from your Plan: ${message}`,
});
// The Plan's lists read the held set from a tiny module of the start-up
// bundle (heldPlanRemovals.ts); this hold only loads with its dialog.
planRemovalHold.subscribe(() => heldPlanRemovals.set(planRemovalHold.held()));

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    sessionDeleteHold.flush();
    planRemovalHold.flush();
  });
}

/** Las sesiones cuyo borrado está retenido: las listas no las pintan. */
export const useHeldSessionDeletes = (): ReadonlySet<SessionId> =>
  useSyncExternalStore(sessionDeleteHold.subscribe, sessionDeleteHold.held);
