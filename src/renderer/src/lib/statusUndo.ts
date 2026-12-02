import { toast as sonnerToast } from 'sonner';
import type { IterationId, StateEventId } from '../../../shared/entityIds';
import { undoStatusChange, type StatusChangeResult } from './statusChange';

// EL «UNDO» DE UN CAMBIO DE ESTADO (REC-H5). El aviso de cierre de sesión y la
// estantería de Home ya lo ofrecían; la ficha no, y un «Mark as Beaten» pulsado
// sin querer solo se arreglaba marcando otro estado (que abría un playthrough
// nuevo). Aquí, el mismo aviso de sonner con «Undo» que el resto de la app:
// deshacer borra los eventos y el playthrough que creó el cambio, y el estado
// de antes vuelve solo porque se deriva del log.
//
// Va directo a `window.api` y no por las mutaciones del componente: el aviso
// vive más que el formulario de estado, que se cierra al guardar.

/** Lo que dura el aviso (el de la estantería de Home). */
export const STATUS_UNDO_TOAST_MS = 10_000;

type Toast = (
  message: string,
  options?: {
    duration?: number;
    action?: { label: string; onClick: () => void };
  },
) => unknown;

export type StatusUndoDeps = {
  toast: Toast;
  toastError: (message: string) => unknown;
  deleteStateEvent: (id: StateEventId) => Promise<unknown>;
  deleteIteration: (id: IterationId) => Promise<unknown>;
};

const defaultDeps = (): StatusUndoDeps => ({
  toast: sonnerToast,
  toastError: (message) => sonnerToast.error(message),
  deleteStateEvent: (id) => window.api.stateEvents.delete(id),
  deleteIteration: (id) => window.api.iterations.delete(id),
});

export const offerStatusUndo = (
  input: {
    title: string;
    /** El estado nuevo, con su nombre de siempre («Beaten»). */
    nowLabel: string;
    /** El de antes, para decir a dónde vuelve («Unplayed»). */
    wasLabel: string;
    created: Pick<StatusChangeResult, 'eventIds' | 'createdIterationId'>;
  },
  deps: StatusUndoDeps = defaultDeps(),
): void => {
  const { title, nowLabel, wasLabel, created } = input;
  // Nada escrito (el estado ya era ese, o un confirmar repetido: V19-6): ni
  // aviso ni «Undo» — anunciar otra vez «is marked as Beaten» era mentir.
  if (created.eventIds.length === 0 && created.createdIterationId === null) return;
  let undone = false;
  deps.toast(`${title} is marked as ${nowLabel}.`, {
    duration: STATUS_UNDO_TOAST_MS,
    action: {
      label: 'Undo',
      onClick: () => {
        if (undone) return;
        undone = true;
        void undoStatusChange(created, {
          deleteStateEvent: { mutateAsync: deps.deleteStateEvent },
          deleteIteration: { mutateAsync: deps.deleteIteration },
        })
          .then(() => deps.toast(`${title} is back to ${wasLabel}.`))
          .catch((error: Error) => deps.toastError(`Couldn’t undo: ${error.message}`));
      },
    },
  });
};
