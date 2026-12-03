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
// screen is never seen as locked, as before.
//
// THE MONITOR MUST NOT OUTLIVE AFTERPLAY, however Afterplay ends (a crash, a
// kill, the session ending) — not only on a Quit that reaches 'will-quit'. A
// killed parent does not take its children along on Linux, so the tool runs
// under a small `sh` wrapper (monitorScript) whose stdin is a pipe from
// Afterplay: when Afterplay ends for any reason the pipe reaches end of file,
// and the wrapper kills the tool and waits for it (no zombie). The wrapper
// also leaves the output pipe to the tool alone, so the tool's own death is
// seen here as the end of its output.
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

/** A word for `sh`, quoted so that nothing in it is interpreted. */
export const shellQuote = (word: string): string => `'${word.replace(/'/g, `'\\''`)}'`;

/**
 * The `sh -c` script that runs one tool and ties its life to Afterplay's:
 * - a missing tool ends it at once with 127 (the next tool is tried);
 * - fd 1 (the pipe to Afterplay) is moved to fd 3 and given only to the tool,
 *   so when the tool dies the pipe closes and Afterplay sees it;
 * - `cat` waits for the end of stdin: Afterplay's death or a stop on purpose;
 *   then the tool is killed and waited for, so no zombie stays behind.
 */
export const monitorScript = (tool: string, args: readonly string[]): string =>
  [
    `command -v ${shellQuote(tool)} >/dev/null 2>&1 || exit 127`,
    'exec 3>&1 1>/dev/null',
    `${[tool, ...args].map(shellQuote).join(' ')} >&3 2>/dev/null </dev/null &`,
    'M=$!',
    'exec 3>&-',
    'cat >/dev/null',
    'kill "$M" 2>/dev/null',
    'wait "$M"',
  ].join('\n');

export type MonitorCommand = { readonly command: string; readonly args: readonly string[] };

/** The tools to try, in order: both interfaces at once, then the desktop's own. */
export const monitorCommands = (currentDesktop: string | undefined): MonitorCommand[] => {
  const gnome = /gnome|unity|ubuntu|budgie|cinnamon|pantheon/i.test(currentDesktop ?? '');
  const tools: [string, string[]][] = [
    [
      'dbus-monitor',
      [
        '--session',
        "type='signal',interface='org.gnome.ScreenSaver',member='ActiveChanged'",
        "type='signal',interface='org.freedesktop.ScreenSaver',member='ActiveChanged'",
      ],
    ],
    [
      'gdbus',
      [
        'monitor',
        '--session',
        '--dest',
        gnome ? 'org.gnome.ScreenSaver' : 'org.freedesktop.ScreenSaver',
      ],
    ],
  ];
  return tools.map(([tool, args]) => ({ command: 'sh', args: ['-c', monitorScript(tool, args)] }));
};

export type SpawnMonitor = (command: string, args: readonly string[]) => ChildProcess;

// stdin: the pipe whose end tells the wrapper to stop. `detached` puts the
// wrapper and its tool in a process group of their own, so a stop on purpose
// can signal both at once (stopLinuxScreenLockMonitor).
const spawnMonitor: SpawnMonitor = (command, args) =>
  spawnChild(command, [...args], { stdio: ['pipe', 'pipe', 'ignore'], detached: true });

// Ends a wrapper on purpose: end of stdin (the wrapper kills its tool), and a
// SIGTERM to the whole group in case the wrapper does not get to it.
const halt = (child: ChildProcess): void => {
  try {
    child.stdin?.end();
  } catch {
    // Already closed.
  }
  if (child.exitCode !== null || child.signalCode !== null) return;
  try {
    if (child.pid !== undefined) process.kill(-child.pid, 'SIGTERM');
    else child.kill();
  } catch {
    try {
      child.kill();
    } catch {
      // Already gone.
    }
  }
};

let current: ChildProcess | null = null;
let stopped = false;

/**
 * Starts listening (once). `onChange` is called with the new state each time
 * it changes. Never throws; a missing tool (or `sh`) only leaves the feature
 * off.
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
    // Writing nothing ever: a closed pipe must not become an unhandled error.
    child.stdin?.on('error', () => {});
    const parse = makeScreenLockParser();
    let buffered = '';
    let spoke = false;
    let ended = false;

    // The tool is gone: its output closed, the wrapper exited, or it could
    // not start at all. Handled once, whichever comes first.
    const end = (failedToStart: boolean): void => {
      if (ended) return;
      ended = true;
      halt(child);
      if (current !== child) return;
      current = null;
      if (stopped) return;
      // One that never said a word (missing tool, no session bus, no such
      // name) leaves room for the next tool; one that ran and stopped is
      // just reported.
      if (failedToStart || (!spoke && index + 1 < commands.length)) {
        tryNext(index + 1);
        return;
      }
      console.log('[watcher] [lock] the D-Bus monitor stopped');
      // Never stay paused because the messenger died.
      if (lockedNow) {
        lockedNow = false;
        report(false);
      }
    };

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
    child.stdout?.on('close', () => end(false));
    // `sh` itself missing fails here (ENOENT), asynchronously.
    child.on('error', () => end(true));
    child.on('exit', () => end(false));
  };
  tryNext(0);
};

/** Ends the monitor (on quit). Safe to call more than once or without a start. */
export const stopLinuxScreenLockMonitor = (): void => {
  stopped = true;
  const child = current;
  current = null;
  if (child) halt(child);
};

/** For the tests: back to the state of a fresh start. */
export const resetLinuxScreenLockForTests = (): void => {
  stopLinuxScreenLockMonitor();
  stopped = false;
  lockedNow = false;
};
