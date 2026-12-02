import { BrowserWindow, dialog, type MessageBoxSyncOptions } from 'electron';

// THE NATIVE DIALOGS OF STARTUP (V15-3): «Afterplay couldn't find your
// library», the damaged identity, the folder that cannot be written… They
// open before any window of the app, and a dialog with no owner can open
// without the system focus: Enter and Esc then went to whatever had it.
//
// Nothing in Electron can override Windows' foreground lock, so this does
// what Windows allows a process the person has just launched: while it still
// holds the foreground the launch gave it, it shows and focuses a window of
// its own, and the dialog is owned by that window.
//
// - The owner is a real, opaque window (1×1, so it is not seen). The first
//   version was transparent (a composited window on Windows) and the test
//   machine never activated it: the taskbar button flashed and Enter went to
//   the desktop (2 of 2, then 1 of 1 with the desktop shortcut). Whether the
//   transparency was the cause is not proven; it was one of two suspects.
// - It is shown, focused and raised BEFORE the splash is closed, in the same
//   tick (`closeSplash`): if the splash was the foreground window, the focus
//   passes from one window of this process to another; closing the splash
//   first gave Windows a moment with no window of ours to hand the
//   foreground to the desktop.
// - It is always on top, so the dialog it owns is too, and it has a taskbar
//   button: if Windows still refuses the focus, that button flashes instead
//   of the dialog opening silently behind. Whether the owner got the focus
//   goes to the log, the evidence for a playtest.
// - It is destroyed as soon as the dialog closes.

const makeOwner = (): BrowserWindow | null => {
  if (typeof BrowserWindow !== 'function') return null;
  try {
    const owner = new BrowserWindow({
      width: 1,
      height: 1,
      show: false,
      frame: false,
      resizable: false,
      minimizable: false,
      maximizable: false,
      skipTaskbar: false,
      alwaysOnTop: true,
      backgroundColor: '#0b1011',
      title: 'Afterplay',
    });
    owner.setAlwaysOnTop(true, 'modal-panel');
    owner.show();
    owner.focus();
    owner.moveTop();
    return owner;
  } catch {
    return null;
  }
};

// V19-1: a start that asked the person something is no longer a silent login
// start, whatever its arguments say: whoever answered is in front of the
// screen and expects the window (mainWindow.ts, `startsInTray`).
let askedThePerson = false;

/** Whether this process has shown a startup dialog to the person. */
export const startupDialogWasShown = (): boolean => askedThePerson;

export interface StartupDialogOptions {
  /** Closes the splash once the owner holds the focus (databaseGate.ts). */
  readonly closeSplash?: () => void;
}

export const showStartupMessageBoxSync = (
  options: MessageBoxSyncOptions,
  { closeSplash }: StartupDialogOptions = {},
): number => {
  askedThePerson = true;
  const owner = makeOwner();
  closeSplash?.();
  if (owner) {
    const focused = owner.isFocused();
    console.log(
      `[startup] startup dialog: its window ${focused ? 'has' : 'did not get'} the focus`,
    );
    // Flashes until the window (or its dialog) gets the focus.
    if (!focused) owner.flashFrame(true);
  }
  try {
    return owner ? dialog.showMessageBoxSync(owner, options) : dialog.showMessageBoxSync(options);
  } finally {
    if (owner && !owner.isDestroyed()) owner.destroy();
  }
};
