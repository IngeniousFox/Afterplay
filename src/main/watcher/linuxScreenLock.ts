import { spawn as spawnChild, type ChildProcess } from 'node:child_process';
import { describeError } from '../lib/safeLog';

// THE LOCKED SCREEN ON LINUX. On Windows a locked session pauses what is being
// timed (SPEC-2 §7.2: time behind the lock screen is not time played), through
// Electron's 'lock-screen'/'unlock-screen' events and its idle state
// 'locked' (watcher.ts, isScreenLocked). Electron has neither on Linux.
//
// What Linux desktops do have is the screen saver's D-Bus signal
// `ActiveChanged(bool)` on the SESSION bus, sent by whatever draws the lock
// screen when it comes up and when it goes away:
//
// - GNOME (Ubuntu 24.04, Wayland or X11): gnome-shell's shield, as
//   `org.gnome.ScreenSaver.ActiveChanged` on /org/gnome/ScreenSaver.
// - KDE Plasma (and other desktops following freedesktop.org): kscreenlocker,
//   as `org.freedesktop.ScreenSaver.ActiveChanged` on /ScreenSaver.
//
// Why this and not logind's `Lock`/`Unlock` (system bus): those are REQUESTS
// to lock (`loginctl lock-session`), not news that the screen is locked, and
// GNOME locks from Super+L or on idle without ever sending them. logind's
// `LockedHint` property does follow the real state, but on the system bus and
// as a generic PropertiesChanged of every session; the screen saver's signal
// is the source those hints are set from, on the bus that is already this
// user's.
//
// One `dbus-monitor` (package dbus-bin, installed with every desktop) listens
// to both interfaces. Without it, `gdbus monitor` (libglib2.0-bin, part of
// GNOME) listens to the one this desktop uses. Without either, nothing: the
// screen is never seen as locked, as before. The child is killed on quit
// (stopLinuxScreenLockMonitor).
//
// GNOME's shield also comes up when the screen blanks for being idle, a few
// seconds before it locks (or instead, if locking is turned off). A game in
// the foreground keeps the screen from blanking, so in practice that is the
// lock too.

let lockedNow = false;

/** What the desktop last said: is the screen locked now? (false = never said) */
export const isLinuxScreenLocked = (): boolean => lockedNow;

/**
 * Reads the monitor's output one line at a time and answers, for the line
 * that completes a signal, whether the screen is now locked (true) or not
 * (false); null for every other line. Understands both tools:
 *
 * dbus-monitor (a header line, then the argument, indented):
 *   signal time=1764800000.1 sender=:1.30 -> destination=(null destination) serial=987
 *     path=/org/gnome/ScreenSaver; interface=org.gnome.ScreenSaver; member=ActiveChanged
 *      boolean true
 *
 * gdbus monitor (one line):
 *   /org/gnome/ScreenSaver: org.gnome.ScreenSaver.ActiveChanged (true,)
 */
export const makeScreenLockParser = (): ((line: string) => boolean | null) => {
  let inSignal = false;
  return (line) => {
    const gdbus = /\.ScreenSaver\.ActiveChanged \((true|false),?\)/.exec(line);
    if (gdbus) {
      inSignal = false;
      return gdbus[1] === 'true';
    }
    // A line that does not start with spaces opens a new message.
    if (!/^\s/.test(line)) {
      inSignal =
        /^signal\b/.test(line) &&
        /interface=org\.(gnome|freedesktop)\.ScreenSaver; member=ActiveChanged\b/.test(line);
      return null;
    }
    if (!inSignal) return null;
    const value = /^\s*boolean (true|false)\s*$/.exec(line);
    if (!value) return null;
    inSignal = false;
    return value[1] === 'true';
  };
};

export type SpawnMonitor = (command: string, args: readonly string[]) => ChildProcess;

const spawnMonitor: SpawnMonitor = (command, args) =>
  spawnChild(command, [...args], { stdio: ['ignore', 'pipe', 'ignore'] });

/** The tools to try, in order: both interfaces at once, then the desktop's own. */
export const monitorCommands = (
  currentDesktop: string | undefined,
): { command: string; args: string[] }[] => {
  const gnome = /gnome|unity|ubuntu|budgie|cinnamon|pantheon/i.test(currentDesktop ?? '');
  return [
    {
      command: 'dbus-monitor',
      args: [
        '--session',
        "type='signal',interface='org.gnome.ScreenSaver',member='ActiveChanged'",
        "type='signal',interface='org.freedesktop.ScreenSaver',member='ActiveChanged'",
      ],
    },
    {
      command: 'gdbus',
      args: gnome
        ? ['monitor', '--session', '--dest', 'org.gnome.ScreenSaver']
        : ['monitor', '--session', '--dest', 'org.freedesktop.ScreenSaver'],
    },
  ];
};

let current: ChildProcess | null = null;
let stopped = false;

/**
 * Starts listening (once). `onChange` is called with the new state each time
 * it changes. Never throws; a missing tool only leaves the feature off.
 */
export const startLinuxScreenLockMonitor = (
  onChange: (locked: boolean) => void,
  deps: { spawn?: SpawnMonitor; currentDesktop?: string } = {},
): void => {
  if (current || stopped) return;
  const spawn = deps.spawn ?? spawnMonitor;
  const commands = monitorCommands(deps.currentDesktop ?? process.env.XDG_CURRENT_DESKTOP);
  const report = (locked: boolean): void => {
    try {
      onChange(locked);
    } catch (error) {
      console.error('[watcher] [lock] the lock handler failed:', describeError(error));
    }
  };

  const tryNext = (index: number): void => {
    const next = commands[index];
    if (!next || stopped) {
      if (!next)
        console.log(
          '[watcher] [lock] no D-Bus monitor on this PC - locking the screen will not pause sessions',
        );
      return;
    }
    let child: ChildProcess;
    try {
      child = spawn(next.command, next.args);
    } catch {
      tryNext(index + 1);
      return;
    }
    current = child;
    const parse = makeScreenLockParser();
    let buffered = '';
    let spoke = false;
    child.stdout?.setEncoding('utf8');
    child.stdout?.on('data', (chunk: string) => {
      spoke = true;
      buffered += chunk;
      const lines = buffered.split('\n');
      buffered = lines.pop() ?? '';
      for (const line of lines) {
        const locked = parse(line);
        if (locked === null || locked === lockedNow) continue;
        lockedNow = locked;
        console.log(`[watcher] [lock] screen ${locked ? 'locked' : 'unlocked'}`);
        report(locked);
      }
    });
    // A missing tool fails here (ENOENT), asynchronously: the next one is tried.
    child.on('error', () => {
      if (current !== child) return;
      current = null;
      tryNext(index + 1);
    });
    child.on('exit', (code) => {
      if (current !== child) return;
      current = null;
      if (stopped) return;
      // One that started and died at once (no session bus, no such name) leaves
      // room for the next tool; one that ran and stopped is just reported.
      if (!spoke && index + 1 < commands.length) {
        tryNext(index + 1);
        return;
      }
      console.log(`[watcher] [lock] the D-Bus monitor stopped (code ${String(code)})`);
      // Never stay paused because the messenger died.
      if (lockedNow) {
        lockedNow = false;
        report(false);
      }
    });
  };
  tryNext(0);
};

/** Kills the monitor (on quit). Safe to call more than once or without a start. */
export const stopLinuxScreenLockMonitor = (): void => {
  stopped = true;
  const child = current;
  current = null;
  if (child && child.exitCode === null && child.signalCode === null) {
    try {
      child.kill();
    } catch {
      // Already gone.
    }
  }
};

/** For the tests: back to the state of a fresh start. */
export const resetLinuxScreenLockForTests = (): void => {
  stopLinuxScreenLockMonitor();
  stopped = false;
  lockedNow = false;
};
