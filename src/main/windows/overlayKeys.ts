// OVL-H3: WHAT THE OVERLAY CAN DO WITHOUT THE KEYBOARD FOCUS.
//
// Electron cannot force a window to the front on Windows: focus() and show()
// end in a plain SetForegroundWindow, which Windows refuses to a process in
// the background (the game holds the foreground; checked in Electron v45's
// native_window_views.cc and Chromium's HWNDMessageHandler::Activate). The
// overlay asks for the focus anyway; when Windows says no, these keys still
// reach it, because global shortcuts are delivered whoever has the focus:
//   - Esc closes it;
//   - Tab / Shift+Tab move between its controls (the renderer moves the focus
//     ring, and a click there gives Windows the input it wants).
// Held only while the overlay is open, released the moment it closes: the
// game gets its Esc and Tab back. The overlay's own shortcut closes it too
// (registered elsewhere, it toggles).

export type OverlayMove = 'next' | 'previous';

export interface HeldKeysDeps {
  register(accelerator: string, run: () => void): boolean;
  unregister(accelerator: string): void;
  close(): void;
  move(direction: OverlayMove): void;
  warn?(message: string, error: unknown): void;
}

export const OVERLAY_HELD_KEYS: readonly { accelerator: string; action: 'close' | OverlayMove }[] =
  [
    { accelerator: 'Escape', action: 'close' },
    { accelerator: 'Tab', action: 'next' },
    { accelerator: 'Shift+Tab', action: 'previous' },
  ];

export const createHeldKeys = (deps: HeldKeysDeps): { hold(): void; release(): void } => {
  const held = new Set<string>();
  return {
    hold: () => {
      for (const { accelerator, action } of OVERLAY_HELD_KEYS) {
        if (held.has(accelerator)) continue;
        try {
          const run = action === 'close' ? deps.close : () => deps.move(action);
          if (deps.register(accelerator, run)) held.add(accelerator);
        } catch (error) {
          deps.warn?.(`[overlay] no pude escuchar ${accelerator}:`, error);
        }
      }
    },
    release: () => {
      for (const accelerator of held) deps.unregister(accelerator);
      held.clear();
    },
  };
};
