import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { posix } from 'node:path';
import { HIDDEN_LAUNCH_ARG } from './loginItem';

// "Start with the system" on Linux. Electron's setLoginItemSettings does
// nothing there; the desktop way is an entry in the XDG autostart folder
// (freedesktop Desktop Application Autostart Specification), which GNOME, KDE
// and the other desktops start at sign-in. Like the Windows login item, it
// passes HIDDEN_LAUNCH_ARG so the start stays in the tray (loginItem.ts), and
// it lives outside the data folder: e2e runs and dev profiles never get here
// (ipc/settings.ts stops them first).

export const AUTOSTART_FILE_NAME = 'afterplay.desktop';

/** The part of `process.env` that matters here. */
export interface AutostartEnv {
  readonly [name: string]: string | undefined;
  readonly XDG_CONFIG_HOME?: string;
  /** Set by the AppImage runtime to the .AppImage file being run. */
  readonly APPIMAGE?: string;
}

/**
 * `$XDG_CONFIG_HOME/autostart/afterplay.desktop`, or `~/.config/…` when it is
 * unset or not absolute (the spec says to ignore a relative one).
 */
export const autostartFilePath = (env: AutostartEnv, home: string): string => {
  const configured = env.XDG_CONFIG_HOME;
  const base =
    configured && posix.isAbsolute(configured) ? configured : posix.join(home, '.config');
  return posix.join(base, 'autostart', AUTOSTART_FILE_NAME);
};

/**
 * What the sign-in should run. An AppImage runs from a temporary mount that
 * is gone after the session, so the entry points at the .AppImage file
 * itself; any other package runs its own executable. `--no-sandbox` is kept
 * when this process needed it to start (the Chromium sandbox helper is not
 * always usable on Linux): without it the sign-in start would fail.
 */
export const autostartCommand = (
  execPath: string,
  env: AutostartEnv,
  argv: readonly string[],
): string[] => [
  env.APPIMAGE && env.APPIMAGE.trim() !== '' ? env.APPIMAGE : execPath,
  HIDDEN_LAUNCH_ARG,
  ...(argv.includes('--no-sandbox') ? ['--no-sandbox'] : []),
];

// Characters that make the Exec spec require quoting an argument.
const NEEDS_QUOTES = /[\s"'\\><~|&;$*?#()`]/;

/**
 * The Exec value for a command, as the Desktop Entry spec wants it: arguments
 * with reserved characters double-quoted with `"`, `` ` ``, `$` and `\`
 * escaped inside, `%` doubled (field codes), and then every backslash escaped
 * once more because the value is itself a desktop-file string.
 */
export const desktopExec = (command: readonly string[]): string => {
  const quoted = command.map((arg) => {
    if (/[\r\n]/.test(arg)) throw new Error('A start command cannot contain a line break.');
    const percent = arg.replace(/%/g, '%%');
    if (percent !== '' && !NEEDS_QUOTES.test(percent)) return percent;
    return `"${percent.replace(/(["`$\\])/g, '\\$1')}"`;
  });
  return quoted.join(' ').replace(/\\/g, '\\\\');
};

export const autostartDesktopEntry = (name: string, command: readonly string[]): string =>
  [
    '[Desktop Entry]',
    'Type=Application',
    'Version=1.0',
    `Name=${name.replace(/[\r\n]/g, ' ')}`,
    'Comment=Starts in the tray when you sign in, so every session is caught',
    `Exec=${desktopExec(command)}`,
    'Terminal=false',
    'X-GNOME-Autostart-enabled=true',
    '',
  ].join('\n');

export interface AutostartFs {
  readonly exists: (path: string) => boolean;
  readonly mkdir: (dir: string) => void;
  readonly writeFile: (path: string, text: string) => void;
  readonly remove: (path: string) => void;
}

/** The setting as the system sees it: the entry is there or it is not. */
export const isAutostartEnabled = (path: string, fs: AutostartFs): boolean => fs.exists(path);

/** Writes (or rewrites, so a moved app is picked up) or removes the entry. */
export const setAutostart = (
  enabled: boolean,
  path: string,
  entry: () => string,
  fs: AutostartFs,
): void => {
  if (!enabled) {
    if (fs.exists(path)) fs.remove(path);
    return;
  }
  fs.mkdir(posix.dirname(path));
  fs.writeFile(path, entry());
};

// ── This process ─────────────────────────────────────────────────────────

const realFs: AutostartFs = {
  exists: (path) => existsSync(path),
  mkdir: (dir) => mkdirSync(dir, { recursive: true }),
  writeFile: (path, text) => writeFileSync(path, text, { encoding: 'utf-8', mode: 0o644 }),
  remove: (path) => rmSync(path, { force: true }),
};

const thisAutostartFile = (): string => autostartFilePath(process.env, homedir());

export const isLinuxOpenAtLogin = (): boolean => isAutostartEnabled(thisAutostartFile(), realFs);

export const setLinuxOpenAtLogin = (enabled: boolean, appName: string): void =>
  setAutostart(
    enabled,
    thisAutostartFile(),
    () =>
      autostartDesktopEntry(appName, autostartCommand(process.execPath, process.env, process.argv)),
    realFs,
  );
