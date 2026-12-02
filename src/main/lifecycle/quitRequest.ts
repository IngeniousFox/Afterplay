// INS-H3: the Windows installer and uninstaller ask the running app to quit
// by launching the installed exe with one of these arguments. The second
// instance hands its argv to the running one (lifecycle/singleInstance.ts)
// and exits; the running one quits cleanly instead of being killed.
//
// The two differ only in what happens to a session being timed:
//   - uninstall (`--afterplay-quit`): the same as Quit in the tray, the
//     session ends now, with the time played so far;
//   - install over a running app (`--afterplay-quit-for-update`): the session
//     is left OPEN with its last heartbeat, as after a crash. When the new
//     version starts (the installer starts it at the end) the watcher adopts
//     it if the game is still running, so the minute the update took is
//     counted; if the game closed meanwhile, the session ends at its last
//     heartbeat (a few seconds before the update), never later. Closing it
//     instead would lose the update's gap for good: a game process that was
//     already measured starts its next session only when it is seen again.
// Names carry the app's prefix so no Chromium switch can ever match them.
export const QUIT_ARG = '--afterplay-quit';
export const QUIT_FOR_UPDATE_ARG = '--afterplay-quit-for-update';

export type QuitRequest = 'quit' | 'quit-for-update';

export const quitRequestIn = (argv: readonly string[]): QuitRequest | null => {
  if (argv.includes(QUIT_FOR_UPDATE_ARG)) return 'quit-for-update';
  if (argv.includes(QUIT_ARG)) return 'quit';
  return null;
};

export interface QuitSessionsWatcher {
  stop(): void;
  closeAllForQuit(at: Date): number;
}

/**
 * Step 1 of the orderly quit: close this PC's open sessions now, or (for an
 * update) only stop watching so they stay open for the next start to adopt.
 */
export const settleSessionsForQuit = (
  keepSessionsOpen: boolean,
  watcher: QuitSessionsWatcher | null,
  at: Date,
): void => {
  if (!watcher) return;
  if (keepSessionsOpen) watcher.stop();
  else watcher.closeAllForQuit(at);
};
