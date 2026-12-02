// V15-1: the splash can be closed by more than one path (the database gate
// closes it before asking, the reveal closes it when the window shows, a
// failed start closes it before quitting). Calling close() on a window that
// is already destroyed throws «Object has been destroyed», and the reveal
// then never showed the main window. One slot owns the reference: it forgets
// the window as soon as it closes, and closing twice does nothing.

export interface SplashLike {
  isDestroyed(): boolean;
  close(): void;
}

export interface SplashSlot<T extends SplashLike> {
  /** The live splash, or null once it is closed (by anyone). */
  get(): T | null;
  /** Remembers a new splash. Pass the window's own 'closed' hook so the slot forgets it. */
  set(window: T | null, onClosed?: (forget: () => void) => void): void;
  /** Closes the splash if it is still open; safe to call any number of times. */
  close(): void;
}

export const createSplashSlot = <T extends SplashLike>(): SplashSlot<T> => {
  let current: T | null = null;
  return {
    get: () => (current && !current.isDestroyed() ? current : null),
    set: (window, onClosed) => {
      current = window;
      if (window && onClosed) {
        onClosed(() => {
          if (current === window) current = null;
        });
      }
    },
    close: () => {
      const window = current;
      current = null;
      if (window && !window.isDestroyed()) window.close();
    },
  };
};
