import { app } from 'electron';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
  /**
   * The backend this process is on: the value of its `ozone-platform` switch.
   * Electron fills it in by itself from the desktop when nobody passed it
   * (measured on a Wayland desktop: "wayland"), so the switch being there says
   * nothing; its value does.
   */
  readonly current: string;
  readonly env: Readonly<Record<string, string | undefined>>;
  /** A test drives this process: it cannot be swapped for another one. */
  readonly isE2E: boolean;
};

/** Set on the start this module asks for, so one start never asks for another. */
export const RESTARTED_ENV = 'AFTERPLAY_DISPLAY_RESTARTED';

/**
 * The argument to start again with, or null when this start is already right:
 * not Linux, already on the wanted backend, the desktop is not Wayland, a test
 * is driving, the person asked for the desktop's own backend, or this already
 * is the second start.
 */
export const displaySwitchToAdd = (facts: DisplayFacts): string | null => {
  if (facts.platform !== 'linux' || facts.isE2E || facts.env[RESTARTED_ENV]) return null;
  const wanted = facts.env.AFTERPLAY_OZONE?.trim() || 'x11';
  if (wanted === 'auto' || wanted === facts.current) return null;
  const onWayland =
    facts.env.XDG_SESSION_TYPE === 'wayland' || Boolean(facts.env.WAYLAND_DISPLAY?.trim());
  // On an X11 desktop Chromium already picks X11 by itself.
  if (!onWayland && wanted === 'x11') return null;
  return `--${SWITCH}=${wanted}`;
};

/**
 * Whether the first start has to stay until the second one ends, instead of
 * leaving at once. Under `electron-vite dev` (it sets ELECTRON_RENDERER_URL)
 * the dev server lives as long as the Electron process it started: when that
 * first process left, electron-vite stopped Vite and the second start loaded a
 * dead localhost:5173 into a white window (measured on Ubuntu 26.04 under
 * Wayland: ERR_CONNECTION_RESET).
 */
export const restartWaitsForSecondStart = (
  env: Readonly<Record<string, string | undefined>>,
): boolean => Boolean(env.ELECTRON_RENDERER_URL?.trim());

/**
 * Starts the app again with the right display backend when this start has the
 * wrong one. true = this process must do nothing else: it leaves by itself,
 * at once or, under `electron-vite dev`, when the second start ends.
 */
export const restartOnRightDisplay = (): boolean => {
  const extra = displaySwitchToAdd({
    platform: process.platform,
    current: app.commandLine.getSwitchValue(SWITCH),
    env: process.env,
    isE2E: isE2E(),
  });
  if (extra === null) return false;
  process.env[RESTARTED_ENV] = '1';
  const args = process.argv.slice(1).filter((arg) => !arg.startsWith(`--${SWITCH}=`));
  // Started by hand and not with app.relaunch(): asked for this early, before
  // the app is ready, relaunch() left no app running (measured). The new
  // process keeps this one's console.
  if (restartWaitsForSecondStart(process.env)) {
    // This process paints nothing while it waits. Without this it started a
    // GPU process of its own on Wayland, which logged the Wayland-Vulkan error.
    app.disableHardwareAcceleration();
    // And its Chromium data (caches, cookies) goes elsewhere: sharing the
    // second start's folder, that one could not open its GPU cache
    // ("Persistent cache error: 1").
    app.setPath('sessionData', join(tmpdir(), 'afterplay-dev-display-restart'));
    // Same process group, so Ctrl+C in the dev terminal reaches both; this
    // one ends with the second start's exit code, and electron-vite with it.
    spawn(process.execPath, [...args, extra], {
      cwd: process.cwd(),
      env: process.env,
      stdio: 'inherit',
    }).on('exit', (code, signal) => app.exit(code ?? (signal ? 1 : 0)));
    return true;
  }
  // Anywhere else the new process outlives this one.
  spawn(process.execPath, [...args, extra], {
    cwd: process.cwd(),
    env: process.env,
    detached: true,
    stdio: 'inherit',
  }).unref();
  app.exit(0);
  return true;
};
