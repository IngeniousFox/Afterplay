import { app } from 'electron';
import { isE2E } from '../lib/e2e';

// LINUX: THROUGH X11 (XWayland on a Wayland desktop), NOT NATIVE WAYLAND.
//
// Afterplay is made of things Wayland does not let an application do: put a
// window where it wants (the splash, the HUD over a game, the achievement
// toast), keep one above a full-screen game, hear a global shortcut, and paint
// a window that has not been shown yet. Through XWayland all of that works on
// the same Wayland desktop.
//
// Chromium picks its display backend from the COMMAND LINE of the process,
// before any of our code runs: `app.commandLine.appendSwitch('ozone-platform')`
// arrives too late (measured: the switch reads back "x11" and the app still
// runs on Wayland). So a start on a Wayland desktop without the switch starts
// itself again with it. The installed app's launcher already passes it
// (electron-builder.yml: linux.executableArgs), so this second start is only
// for the ways of starting that do not go through the launcher.
//
// AFTERPLAY_OZONE chooses otherwise ("wayland", or "auto" for whatever the
// desktop is): the door left open for native Wayland as it grows these pieces.

const SWITCH = 'ozone-platform';

type DisplayFacts = {
  readonly platform: NodeJS.Platform;
  /** Whether the process was started with `--ozone-platform=…`. */
  readonly hasSwitch: boolean;
  readonly env: Readonly<Record<string, string | undefined>>;
  /** A test drives this process: it cannot be swapped for another one. */
  readonly isE2E: boolean;
};

/**
 * The argument to start again with, or null when this start is already right:
 * not Linux, the switch is there, the desktop is not Wayland, a test is
 * driving, or the person asked for the desktop's own backend.
 */
export const displaySwitchToAdd = (facts: DisplayFacts): string | null => {
  if (facts.platform !== 'linux' || facts.hasSwitch || facts.isE2E) return null;
  const wanted = facts.env.AFTERPLAY_OZONE?.trim() || 'x11';
  if (wanted === 'auto') return null;
  const onWayland =
    facts.env.XDG_SESSION_TYPE === 'wayland' || Boolean(facts.env.WAYLAND_DISPLAY?.trim());
  // On an X11 desktop Chromium already picks X11 by itself.
  if (!onWayland && wanted === 'x11') return null;
  return `--${SWITCH}=${wanted}`;
};

/**
 * Starts the app again with the right display backend when this start has the
 * wrong one. true = this process must do nothing else and leave.
 */
export const restartOnRightDisplay = (): boolean => {
  const extra = displaySwitchToAdd({
    platform: process.platform,
    hasSwitch: app.commandLine.hasSwitch(SWITCH),
    env: process.env,
    isE2E: isE2E(),
  });
  if (extra === null) return false;
  app.relaunch({ args: [...process.argv.slice(1), extra] });
  return true;
};
