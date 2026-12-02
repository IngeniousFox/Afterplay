import assert from 'node:assert/strict';
import { before, describe, it, mock } from 'node:test';

// V15-3: a startup dialog is owned by an always-on-top window with a taskbar
// button that flashes, and that window goes away with the dialog.

const calls: string[] = [];
let ownerOptions: Record<string, unknown> | null = null;
let shownWith: unknown[] = [];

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
before(async () => {
  ({ showStartupMessageBoxSync: show } = await import('../startupDialog'));
});

describe('showStartupMessageBoxSync (V15-3)', () => {
  it('owns the dialog with a topmost, flashing window and destroys it afterwards', () => {
    const answer = show({ message: 'Afterplay couldn’t find your library.', buttons: ['A', 'B'] });
    assert.equal(answer, 1);
    assert.equal(ownerOptions?.alwaysOnTop, true);
    assert.equal(ownerOptions?.skipTaskbar, false);
    assert.ok(shownWith[0] instanceof FakeWindow, 'the dialog has the window as owner');
    assert.deepEqual(calls, [
      'top:true:modal-panel',
      'show',
      'focus',
      'flash:true',
      'dialog',
      'destroy',
    ]);
  });
});
