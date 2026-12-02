import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CRASH_WINDOW_MS,
  RENDERER_GONE_PROMPT,
  createRendererRecovery,
  type RendererRecoveryDeps,
} from '../rendererRecovery';

// RES-H1: el renderer muerto se recarga solo dos veces y luego se pregunta.
//   npx tsx --test src/main/windows/__tests__/rendererRecovery.test.ts

interface Harness {
  recovery: ReturnType<typeof createRendererRecovery>;
  advance: (ms: number) => void;
  scheduled: number[];
  events: string[];
  answer: () => Promise<void>;
}

const harness = (choice: 'reload' | 'quit' = 'reload'): Harness => {
  let clock = 0;
  const scheduled: number[] = [];
  const events: string[] = [];
  let answer: (() => void) | null = null;
  const deps: RendererRecoveryDeps = {
    now: () => clock,
    schedule: (run, delay) => {
      scheduled.push(delay);
      run();
    },
    reload: () => events.push('reload'),
    ask: () =>
      new Promise((resolve) => {
        events.push('ask');
        answer = () => resolve(choice);
      }),
    quit: () => events.push('quit'),
    log: () => {},
  };
  return {
    recovery: createRendererRecovery(deps),
    advance: (ms: number) => {
      clock += ms;
    },
    scheduled,
    events,
    answer: async () => {
      answer?.();
      await new Promise((resolve) => setImmediate(resolve));
    },
  };
};

describe('el renderer de la ventana principal se muere', () => {
  it('recarga sola dos veces, con espera creciente', () => {
    const h = harness();
    h.recovery.onGone('killed');
    h.advance(5_000);
    h.recovery.onGone('crashed');
    assert.deepEqual(h.scheduled, [500, 3000]);
    assert.deepEqual(h.events, ['reload', 'reload']);
  });

  it('a la tercera en menos de un minuto pregunta, y «Reload» recarga y empieza de cero', async () => {
    const h = harness('reload');
    h.recovery.onGone('crashed');
    h.recovery.onGone('crashed');
    h.recovery.onGone('crashed');
    assert.deepEqual(h.events, ['reload', 'reload', 'ask']);
    // Mientras pregunta, otra muerte no abre otra pregunta.
    h.recovery.onGone('crashed');
    assert.equal(h.events.filter((e) => e === 'ask').length, 1);
    await h.answer();
    assert.deepEqual(h.events.at(-1), 'reload');
    h.recovery.onGone('crashed');
    assert.deepEqual(h.events.at(-1), 'reload', 'tras «Reload», vuelven los intentos solos');
  });

  it('«Quit» sale de la app', async () => {
    const h = harness('quit');
    for (let i = 0; i < 3; i++) h.recovery.onGone('oom');
    await h.answer();
    assert.equal(h.events.at(-1), 'quit');
  });

  it('un renderer que aguanta un minuto vivo borra la cuenta', () => {
    const h = harness();
    h.recovery.onGone('crashed');
    h.recovery.onGone('crashed');
    h.advance(CRASH_WINDOW_MS + 1);
    h.recovery.onGone('crashed');
    assert.deepEqual(h.events, ['reload', 'reload', 'reload']);
  });

  it('un cierre normal no cuenta', () => {
    const h = harness();
    h.recovery.onGone('clean-exit');
    assert.deepEqual(h.events, []);
  });

  it('la pregunta tiene «Reload» y «Quit» y dice que el vigilante sigue', () => {
    assert.deepEqual([...RENDERER_GONE_PROMPT.buttons], ['Reload', 'Quit']);
    assert.match(RENDERER_GONE_PROMPT.detail, /keeps timing your games/);
  });
});
