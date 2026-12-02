import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createHeldKeys, type OverlayMove } from './overlayKeys';

const harness = (
  taken: readonly string[] = [],
): {
  keys: ReturnType<typeof createHeldKeys>;
  registered: Map<string, () => void>;
  events: string[];
} => {
  const registered = new Map<string, () => void>();
  const events: string[] = [];
  const keys = createHeldKeys({
    register: (accelerator, run) => {
      if (taken.includes(accelerator)) return false;
      registered.set(accelerator, run);
      return true;
    },
    unregister: (accelerator) => {
      registered.delete(accelerator);
    },
    close: () => events.push('close'),
    move: (direction: OverlayMove) => events.push(direction),
  });
  return { keys, registered, events };
};

describe('overlay keys without the focus (OVL-H3)', () => {
  it('while open, Esc closes and Tab / Shift+Tab move, whoever has the focus', () => {
    const { keys, registered, events } = harness();
    keys.hold();
    assert.deepEqual([...registered.keys()], ['Escape', 'Tab', 'Shift+Tab']);
    registered.get('Escape')!();
    registered.get('Tab')!();
    registered.get('Shift+Tab')!();
    assert.deepEqual(events, ['close', 'next', 'previous']);
  });

  it('closing gives every key back to the game, and twice is harmless', () => {
    const { keys, registered } = harness();
    keys.hold();
    keys.hold();
    keys.release();
    assert.equal(registered.size, 0);
    keys.release();
  });

  it('a key another app holds is skipped, the rest still work', () => {
    const { keys, registered } = harness(['Tab']);
    keys.hold();
    assert.deepEqual([...registered.keys()], ['Escape', 'Shift+Tab']);
    keys.release();
    assert.equal(registered.size, 0);
  });
});
