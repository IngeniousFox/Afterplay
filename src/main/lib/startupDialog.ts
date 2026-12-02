import { BrowserWindow, dialog, type MessageBoxSyncOptions } from 'electron';

// THE NATIVE DIALOGS OF STARTUP (V15-3): «Afterplay couldn't find your
// library», the damaged identity, the folder that cannot be written… They
// open before any window of the app, and a dialog with no owner can open
// without the system focus: Enter and Esc then went to whatever had it.
//
// Nothing can force the focus (Windows' foreground lock decides that), so
// this does what Windows allows: the dialog is owned by an invisible window
// that is always on top and has a taskbar button. Owned by a topmost window
// the dialog is itself on top of everything, and if Windows refuses it the
// focus, it flashes that button instead of opening silently behind. The
// owner is 1×1, transparent and destroyed as soon as the dialog closes.

const makeOwner = (): BrowserWindow | null => {
  if (typeof BrowserWindow !== 'function') return null;
  try {
    const owner = new BrowserWindow({
      width: 1,
      height: 1,
      show: false,
      frame: false,
      transparent: true,
      resizable: false,
      skipTaskbar: false,
      alwaysOnTop: true,
      title: 'Afterplay',
    });
    owner.setAlwaysOnTop(true, 'modal-panel');
    owner.show();
    owner.focus();
    // Flashes until the window (or its dialog) gets the focus.
    owner.flashFrame(true);
    return owner;
  } catch {
    return null;
  }
};

export const showStartupMessageBoxSync = (options: MessageBoxSyncOptions): number => {
  const owner = makeOwner();
  try {
    return owner ? dialog.showMessageBoxSync(owner, options) : dialog.showMessageBoxSync(options);
  } finally {
    if (owner && !owner.isDestroyed()) owner.destroy();
  }
};
