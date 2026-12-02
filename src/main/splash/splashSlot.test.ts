import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createSplashSlot, type SplashLike } from './splashSlot';

// A window that behaves like Electron's: close() on a destroyed one throws.
const fakeWindow = (): SplashLike & { closes: number } => {
  let destroyed = false;
  const window = {
    closes: 0,
    isDestroyed: () => destroyed,
    close: () => {
      if (destroyed) throw new TypeError('Object has been destroyed');
      window.closes += 1;
      destroyed = true;
    },
  };
  return window;
};

describe('splash slot (V15-1)', () => {
  it('closing after someone else closed the splash does not throw', () => {
    // The database gate closes the splash before its dialog; the reveal then
    // closed the same, destroyed window and threw.
    const slot = createSplashSlot<ReturnType<typeof fakeWindow>>();
    const splash = fakeWindow();
    slot.set(splash);
    splash.close();
    assert.equal(slot.get(), null);
    assert.doesNotThrow(() => slot.close());
    assert.equal(splash.closes, 1);
  });

  it('forgets the window when its closed hook fires', () => {
    const slot = createSplashSlot<ReturnType<typeof fakeWindow>>();
    const splash = fakeWindow();
    let forget: (() => void) | null = null;
    slot.set(splash, (hook) => {
      forget = hook;
    });
    assert.equal(slot.get(), splash);
    forget!();
    assert.equal(slot.get(), null);
  });

  it('closes a live splash once, then nothing', () => {
    const slot = createSplashSlot<ReturnType<typeof fakeWindow>>();
    const splash = fakeWindow();
    slot.set(splash);
    slot.close();
    slot.close();
    assert.equal(splash.closes, 1);
    assert.equal(slot.get(), null);
  });

  it('an old window closing does not forget a newer one', () => {
    const slot = createSplashSlot<ReturnType<typeof fakeWindow>>();
    const first = fakeWindow();
    const second = fakeWindow();
    let forgetFirst: (() => void) | null = null;
    slot.set(first, (hook) => {
      forgetFirst = hook;
    });
    slot.set(second);
    forgetFirst!();
    assert.equal(slot.get(), second);
  });
});
