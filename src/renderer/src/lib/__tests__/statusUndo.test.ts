// QUÉ BLINDA (REC-H5): un cambio de estado hecho en la ficha avisa con «Undo»,
// y deshacer borra lo que creó (eventos del último al primero y el
// playthrough estrenado), una sola vez aunque se pulse dos. Puro: el aviso y
// la API llegan inyectados.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { IterationId, StateEventId } from '../../../../shared/entityIds';
import { offerStatusUndo, STATUS_UNDO_TOAST_MS, type StatusUndoDeps } from '../statusUndo';

const fakeDeps = (): {
  deps: StatusUndoDeps;
  toasts: { message: string; action?: { label: string; onClick: () => void } }[];
  deleted: string[];
} => {
  const toasts: { message: string; action?: { label: string; onClick: () => void } }[] = [];
  const deleted: string[] = [];
  return {
    toasts,
    deleted,
    deps: {
      toast: (message, options) => {
        toasts.push({ message, action: options?.action });
        if (options?.action) assert.equal(options.duration, STATUS_UNDO_TOAST_MS);
      },
      toastError: (message) => toasts.push({ message }),
      deleteStateEvent: async (id) => {
        deleted.push(`event:${id}`);
      },
      deleteIteration: async (id) => {
        deleted.push(`playthrough:${id}`);
      },
    },
  };
};

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('offerStatusUndo', () => {
  it('avisa del estado nuevo con Undo, y deshacer borra lo creado del último al primero', async () => {
    const { deps, toasts, deleted } = fakeDeps();
    offerStatusUndo(
      {
        title: 'Celeste',
        nowLabel: 'Beaten',
        wasLabel: 'Unplayed',
        created: {
          eventIds: ['e1', 'e2'] as StateEventId[],
          createdIterationId: 'p1' as IterationId,
        },
      },
      deps,
    );
    assert.equal(toasts[0]?.message, 'Celeste is marked as Beaten.');
    assert.equal(toasts[0]?.action?.label, 'Undo');
    toasts[0]!.action!.onClick();
    toasts[0]!.action!.onClick();
    await tick();
    assert.deepEqual(deleted, ['event:e2', 'event:e1', 'playthrough:p1']);
    assert.equal(toasts.at(-1)?.message, 'Celeste is back to Unplayed.');
  });

  it('sin playthrough nuevo, solo los eventos', async () => {
    const { deps, toasts, deleted } = fakeDeps();
    offerStatusUndo(
      {
        title: 'Hades',
        nowLabel: 'On Hold',
        wasLabel: 'Playing',
        created: { eventIds: ['e9'] as StateEventId[], createdIterationId: null },
      },
      deps,
    );
    toasts[0]!.action!.onClick();
    await tick();
    assert.deepEqual(deleted, ['event:e9']);
  });
});
