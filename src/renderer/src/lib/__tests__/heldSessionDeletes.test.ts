// QUÉ BLINDA (REC-H5): borrar una sesión ofrece «Undo». La lápida no tiene
// vuelta atrás, así que el borrado se retiene mientras dura el aviso:
// deshacer no llega a borrar nada; si el aviso caduca (o se sale), se borra.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { SessionId } from '../../../../shared/entityIds';
import { createSessionDeleteHold, SESSION_DELETE_HOLD_MS } from '../heldSessionDeletes';

const setup = (): {
  hold: ReturnType<typeof createSessionDeleteHold>;
  shown: { message: string; onUndo: () => void }[];
  fire: () => void;
  delays: number[];
  deleted: string[];
  run: (id: string) => () => Promise<unknown>;
} => {
  const shown: { message: string; onUndo: () => void }[] = [];
  const queued = new Map<number, () => void>();
  const delays: number[] = [];
  let next = 0;
  const hold = createSessionDeleteHold(
    {
      show: (message, options) => shown.push({ message, onUndo: options.action.onClick }),
      info: (message) => shown.push({ message, onUndo: () => undefined }),
      error: (message) => shown.push({ message, onUndo: () => undefined }),
      dismiss: () => undefined,
    },
    {
      set: (run, ms) => {
        delays.push(ms);
        next += 1;
        queued.set(next, run);
        return next;
      },
      clear: (handle) => queued.delete(handle as number),
    },
  );
  const deleted: string[] = [];
  return {
    hold,
    shown,
    delays,
    deleted,
    fire: () => {
      for (const [handle, run] of [...queued]) {
        queued.delete(handle);
        run();
      }
    },
    run: (id) => async () => {
      deleted.push(id);
    },
  };
};

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('sessionDeleteHold', () => {
  it('al confirmar, la sesión se esconde y sale el aviso con Undo; deshacer no borra nada', async () => {
    const { hold, shown, fire, deleted, run, delays } = setup();
    hold.hold({ id: 's1' as SessionId, label: 'Celeste, 2 Dec', run: run('s1') });
    assert.ok(hold.held().has('s1' as SessionId));
    assert.equal(shown[0]?.message, 'Deleted Celeste, 2 Dec.');
    assert.deepEqual(delays, [SESSION_DELETE_HOLD_MS]);
    shown[0]!.onUndo();
    assert.equal(hold.held().size, 0);
    fire();
    await tick();
    assert.deepEqual(deleted, [], 'deshecho: la fila sigue tal cual');
    assert.equal(shown.at(-1)?.message, 'Celeste, 2 Dec is back.');
  });

  it('si el aviso caduca, se borra de verdad (una vez)', async () => {
    const { hold, shown, fire, deleted, run } = setup();
    hold.hold({ id: 's2' as SessionId, label: 'Hades', run: run('s2') });
    fire();
    await tick();
    assert.deepEqual(deleted, ['s2']);
    shown[0]!.onUndo();
    assert.deepEqual(deleted, ['s2']);
    assert.equal(hold.held().size, 0);
  });

  it('al salir, los retenidos se borran ya', async () => {
    const { hold, deleted, run } = setup();
    hold.hold({ id: 's3' as SessionId, label: 'A', run: run('s3') });
    hold.hold({ id: 's4' as SessionId, label: 'B', run: run('s4') });
    hold.flush();
    await tick();
    assert.deepEqual(deleted, ['s3', 's4']);
  });
});
