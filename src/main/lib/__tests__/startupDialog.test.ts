import assert from 'node:assert/strict';
import { before, beforeEach, describe, it, mock } from 'node:test';

// V15-3: a startup dialog is owned by a shown, focused, always-on-top window
// with a taskbar button; the splash is closed only once that window holds the
// focus, the button flashes only if Windows refused the focus, and the window
// goes away with the dialog.

let calls: string[] = [];
let ownerOptions: Record<string, unknown> | null = null;
let shownWith: unknown[] = [];
let windowsFocus = true;

class FakeWindow {
  destroyed = false;
  constructor(options: Record<string, unknown>) {
    ownerOptions = options;
  }
  setAlwaysOnTop(flag: boolean, level: string): void {
    calls.push(`top:${flag}:${level}`);
  }
  show(): void {
    calls.push('show');
  }
  focus(): void {
    calls.push('focus');
  }
  moveTop(): void {
    calls.push('moveTop');
  }
  isFocused(): boolean {
    return windowsFocus;
  }
  flashFrame(flag: boolean): void {
    calls.push(`flash:${flag}`);
  }
  isDestroyed(): boolean {
    return this.destroyed;
  }
  destroy(): void {
    this.destroyed = true;
    calls.push('destroy');
  }
}

mock.module('electron', {
  namedExports: {
    BrowserWindow: FakeWindow,
    dialog: {
      showMessageBoxSync: (...args: unknown[]): number => {
        shownWith = args;
        calls.push('dialog');
        return 1;
      },
    },
  },
});

let show: typeof import('../startupDialog').showStartupMessageBoxSync;
let wasShown: typeof import('../startupDialog').startupDialogWasShown;
before(async () => {
  ({ showStartupMessageBoxSync: show, startupDialogWasShown: wasShown } =
    await import('../startupDialog'));
});

describe('startupDialogWasShown (V19-1)', () => {
  it('remembers that this start asked the person something', () => {
    assert.equal(wasShown(), false);
    show({ message: 'Afterplay couldn’t find your library.', buttons: ['A', 'B'] });
    assert.equal(wasShown(), true);
  });
});

beforeEach(() => {
  calls = [];
  ownerOptions = null;
  shownWith = [];
  windowsFocus = true;
});

describe('showStartupMessageBoxSync (V15-3)', () => {
  it('focuses an opaque, topmost owner before closing the splash, then asks', () => {
    const answer = show(
      { message: 'Afterplay couldn’t find your library.', buttons: ['A', 'B'] },
      { closeSplash: () => calls.push('close splash') },
    );
    assert.equal(answer, 1);
    assert.equal(ownerOptions?.alwaysOnTop, true);
    assert.equal(ownerOptions?.skipTaskbar, false);
    // Not transparent: a composited window was the suspect of the lost focus.
    assert.notEqual(ownerOptions?.transparent, true);
    assert.ok(shownWith[0] instanceof FakeWindow, 'the dialog has the window as owner');
    assert.deepEqual(calls, [
      'top:true:modal-panel',
      'show',
      'focus',
      'moveTop',
      'close splash',
      'dialog',
      'destroy',
    ]);
  });

  it('flashes the taskbar button only when Windows refused the focus', () => {
    windowsFocus = false;
    show({ message: 'x', buttons: ['A'] });
    assert.deepEqual(calls, [
      'top:true:modal-panel',
      'show',
      'focus',
      'moveTop',
      'flash:true',
      'dialog',
      'destroy',
    ]);
  });
});
