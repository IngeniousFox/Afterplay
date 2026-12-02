import { useSyncExternalStore } from 'react';
import { toast as sonnerToast } from 'sonner';
import type { SessionId } from '../../../shared/entityIds';

// BORRAR UNA SESIÓN CON «UNDO» (REC-H5).
//
// Borrar una sesión le pone lápida a la fila y anula el enlace de sus logros
// (`deleteSession` en el main), y la lápida es lo que viaja por el sync: volver
// a darle vida a esa MISMA fila no se puede sin tocar el protocolo. Así que el
// borrado se RETIENE: al confirmar, la sesión desaparece de las listas y sale
// el aviso con «Undo»; solo cuando el aviso caduca se borra de verdad. Deshacer
// antes de eso no ha tocado nada: la fila sigue exactamente como estaba.
//
// Mientras se retiene, las cifras (horas, totales) aún la cuentan: cambian
// cuando el borrado se hace. Si la ventana se cierra antes, el borrado se
// lanza al salir (`pagehide`).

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

export type SessionDeleteHold = {
  /** Retiene el borrado de `id`; `run` es el borrado de verdad. */
  hold: (input: { id: SessionId; label: string; run: () => Promise<unknown> }) => void;
  /** Lanza ya todos los borrados retenidos (al salir). */
  flush: () => void;
  held: () => ReadonlySet<SessionId>;
  subscribe: (listener: () => void) => () => void;
};

export const createSessionDeleteHold = (
  toast: Toast,
  timers: {
    set: (run: () => void, ms: number) => unknown;
    clear: (handle: unknown) => void;
  } = {
    set: (run, ms) => setTimeout(run, ms),
    clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  },
): SessionDeleteHold => {
  const pending = new Map<SessionId, { timer: unknown; commit: () => void }>();
  let snapshot: ReadonlySet<SessionId> = new Set();
  const listeners = new Set<() => void>();
  const changed = (): void => {
    snapshot = new Set(pending.keys());
    for (const listener of listeners) listener();
  };

  const hold: SessionDeleteHold['hold'] = ({ id, label, run }) => {
    if (pending.has(id)) return;
    const toastId = `session-delete-${id}`;
    const commit = (): void => {
      const entry = pending.get(id);
      if (!entry) return;
      timers.clear(entry.timer);
      pending.delete(id);
      toast.dismiss(toastId);
      void run()
        .catch((error: Error) => {
          toast.error(`Couldn’t delete the session: ${error.message}`);
        })
        .finally(changed);
    };
    pending.set(id, { timer: timers.set(commit, SESSION_DELETE_HOLD_MS), commit });
    changed();
    toast.show(`Deleted ${label}.`, {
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
          toast.info(`${label} is back.`);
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

export const sessionDeleteHold = createSessionDeleteHold({
  show: (message, options) => sonnerToast(message, options),
  info: (message) => sonnerToast(message),
  error: (message) => sonnerToast.error(message),
  dismiss: (id) => sonnerToast.dismiss(id),
});

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => sessionDeleteHold.flush());
}

/** Las sesiones cuyo borrado está retenido: las listas no las pintan. */
export const useHeldSessionDeletes = (): ReadonlySet<SessionId> =>
  useSyncExternalStore(sessionDeleteHold.subscribe, sessionDeleteHold.held);
