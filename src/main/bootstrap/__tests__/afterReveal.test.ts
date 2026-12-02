import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { runAfterReveal, STARTUP_EXTRAS_MAX_WAIT_MS } from '../afterReveal';

// P2-H4: the daily copy and the background passes wait for the window, once.
const harness = (): {
  reveal: () => void;
  timeout: () => void;
  waits: number[];
  deps: Parameters<typeof runAfterReveal>[0];
} => {
  let revealed: (() => void) | null = null;
  let timer: (() => void) | null = null;
  const waits: number[] = [];
  return {
    reveal: () => revealed?.(),
    timeout: () => timer?.(),
    waits,
    deps: {
      whenRevealed: (run) => {
        revealed = run;
      },
      setTimer: (run, ms) => {
        timer = run;
        waits.push(ms);
      },
    },
  };
};

describe('runAfterReveal (P2-H4)', () => {
  it('nothing runs while the window is still behind the splash', () => {
    const h = harness();
    let runs = 0;
    runAfterReveal(h.deps, () => runs++);
    assert.equal(runs, 0);
    h.reveal();
    assert.equal(runs, 1);
  });

  it('a window that never comes still lets it run, at the cap, and only once', () => {
    const h = harness();
    let runs = 0;
    runAfterReveal(h.deps, () => runs++);
    assert.deepEqual(h.waits, [STARTUP_EXTRAS_MAX_WAIT_MS]);
    h.timeout();
    h.reveal();
    h.timeout();
    assert.equal(runs, 1);
  });
});
