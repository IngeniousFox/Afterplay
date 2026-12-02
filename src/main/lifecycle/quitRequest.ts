// INS-H3: the Windows installer and uninstaller ask the running app to quit
// by launching the installed exe with one of these arguments. The second
// instance hands its argv to the running one (lifecycle/singleInstance.ts)
// and exits; the running one quits cleanly instead of being killed.
//
// Both quit like Quit in the tray. A session being timed is closed now, at
// the time of quitting, and the watcher notes which run of the game it was
// (watcher/sessionHandoff.ts). When Afterplay starts again (the installer
// starts it at the end of an update) and that same game process is still
// running, the same session is reopened and covers the gap; otherwise it
// stays ended at the time of quitting. Before the hand-off an update left the
// session open instead, which also left it open forever if the new version
// never started.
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
  closeAllForQuit(at: Date): number;
}

/**
 * Step 1 of the orderly quit: close this PC's open sessions now (the watcher
 * notes the hand-off for the next start).
 */
export const settleSessionsForQuit = (watcher: QuitSessionsWatcher | null, at: Date): void => {
  watcher?.closeAllForQuit(at);
};
