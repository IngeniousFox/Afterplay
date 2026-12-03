import { spawn } from 'node:child_process';
import { accessSync, constants, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { posix } from 'node:path';
import type { LaunchExecutableResult } from '../../shared/types';

// PLAY ON LINUX. On Windows a game is a file the system knows how to open; on
// Linux that is only true of a native game. A Windows game (.exe) needs
// something to run it, and "open with whatever is associated" (xdg-open) ends
// in an archive manager, in a bare Wine without the game's prefix, or nowhere.
// So Afterplay starts the game itself, with the first of these the PC has:
//
//   1. umu-run (umu-launcher): Proton outside Steam, inside Valve's runtime.
//      What Lutris, Heroic and Bottles use.
//   2. A Proton found on disk (Steam's own or one in compatibilitytools.d),
//      called directly.
//   3. Wine.
//
// THE PREFIX (the "Windows" a game sees, where its saves end up) is the one the
// game already lives in when its .exe is inside one (…/drive_c/…): a game
// installed into a prefix runs in that prefix. Otherwise each game gets its
// own, kept by Afterplay under `prefixRoot/<gameId>`, so two games never share
// registry or saves and the saves of each have a known place.
//
// The decision (`planLinuxLaunch`) is pure and tested; `launchOnLinux` only
// looks at the disk and starts what was decided.

// Linux paths whatever system this file is read on (the tests run on Windows too).
const { delimiter, dirname, join } = posix;

export type LinuxRunner =
  | { readonly kind: 'umu'; readonly command: string; readonly proton: string | null }
  | { readonly kind: 'proton'; readonly proton: string }
  | { readonly kind: 'wine'; readonly command: string };

export type LaunchPlan = {
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: string;
  /** Added on top of the app's own environment. */
  readonly env: Readonly<Record<string, string>>;
};

export const NO_WINDOWS_RUNNER =
  'This is a Windows game and this PC has nothing to run it with. Install umu-launcher, Proton (through Steam) or Wine, then press Play again.';
export const NOT_EXECUTABLE =
  'This file isn’t marked as a program. Allow it to run (Properties → Executable as Program, or chmod +x) and press Play again.';

export const isWindowsProgram = (path: string): boolean => /\.(exe|bat|msi)$/i.test(path);

/**
 * The prefix an .exe already lives in: the folder that holds its `drive_c`.
 * null when the file is not inside one.
 */
export const prefixHolding = (exePath: string): string | null => {
  const marker = exePath.toLowerCase().lastIndexOf('/drive_c/');
  return marker <= 0 ? null : exePath.slice(0, marker);
};

/**
 * The prefix a Windows game's saves are in: the one its .exe lives in, or the
 * one Afterplay gave it. Proton alone keeps its own a level down, in `pfx`;
 * umu leaves a `pfx` link pointing back at the folder, so the folder itself is
 * tried first. null for a native game, or while no such prefix exists on disk.
 */
export const savePrefixOf = (
  exePath: string,
  ownPrefix: string,
  exists: (path: string) => boolean = existsSync,
): string | null => {
  if (!isWindowsProgram(exePath)) return null;
  const own = ownPrefix.replace(/\\/g, '/');
  const held = prefixHolding(exePath);
  const candidates = held === null ? [own, join(own, 'pfx')] : [held];
  return candidates.find((prefix) => exists(join(prefix, 'drive_c'))) ?? null;
};

/** What to start, and how, for a Windows game with the runner the PC has. */
export const planWindowsLaunch = (
  exePath: string,
  runner: LinuxRunner,
  ownPrefix: string,
  steamRoot: string,
): LaunchPlan => {
  const cwd = dirname(exePath);
  const held = prefixHolding(exePath);
  if (runner.kind === 'wine') {
    return {
      command: runner.command,
      args: [exePath],
      cwd,
      env: { WINEPREFIX: held ?? ownPrefix },
    };
  }
  // Proton keeps its prefix in `<data>/pfx`: a game found inside `…/pfx` gets
  // the folder above as its data folder, so Proton lands on the same prefix.
  const data = held === null ? ownPrefix : /\/pfx$/i.test(held) ? dirname(held) : held;
  if (runner.kind === 'proton') {
    return {
      command: 'python3',
      args: [join(runner.proton, 'proton'), 'run', exePath],
      cwd,
      env: { STEAM_COMPAT_DATA_PATH: data, STEAM_COMPAT_CLIENT_INSTALL_PATH: steamRoot },
    };
  }
  return {
    command: runner.command,
    args: [exePath],
    cwd,
    env: {
      WINEPREFIX: data,
      // umu asks for an id to look up per-game fixes; this one means "none".
      GAMEID: 'umu-default',
      ...(runner.proton ? { PROTONPATH: runner.proton } : {}),
    },
  };
};

// ── Looking at the PC ──────────────────────────────────────────────────────

const onPath = (name: string, pathVar: string): string | null => {
  for (const folder of pathVar.split(delimiter)) {
    if (folder === '') continue;
    const candidate = join(folder, name);
    try {
      accessSync(candidate, constants.X_OK);
      return candidate;
    } catch {
      // Not here.
    }
  }
  return null;
};

const steamRoots = (home: string): string[] => [
  join(home, '.local', 'share', 'Steam'),
  join(home, '.steam', 'root'),
  join(home, '.steam', 'steam'),
  join(home, '.var', 'app', 'com.valvesoftware.Steam', 'data', 'Steam'),
];

const subfolders = (folder: string): string[] => {
  try {
    return readdirSync(folder).map((name) => join(folder, name));
  } catch {
    return [];
  }
};

// Proton versions sort as text once their numbers are compared as numbers
// ("GE-Proton11-16" after "GE-Proton9-27", "Proton 10.0" after "Proton 9.0").
const byVersion = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

/** Every Proton on this PC, newest first: the ones added by hand before Steam's own. */
export const findProtons = (home: string = homedir()): string[] => {
  const added: string[] = [];
  const steams: string[] = [];
  for (const root of steamRoots(home)) {
    added.push(...subfolders(join(root, 'compatibilitytools.d')));
    steams.push(
      ...subfolders(join(root, 'steamapps', 'common')).filter((path) =>
        /\/Proton[^/]*$/.test(path),
      ),
    );
  }
  const usable = (paths: string[]): string[] =>
    paths
      .filter((path) => existsSync(join(path, 'proton')))
      .sort((a, b) => byVersion.compare(b, a));
  return Array.from(new Set([...usable(added), ...usable(steams)]));
};

export const findRunner = (
  home: string = homedir(),
  pathVar: string = process.env.PATH ?? '',
): LinuxRunner | null => {
  const proton = findProtons(home)[0] ?? null;
  const umu = onPath('umu-run', pathVar);
  if (umu) return { kind: 'umu', command: umu, proton };
  if (proton && onPath('python3', pathVar)) return { kind: 'proton', proton };
  const wine = onPath('wine', pathVar);
  return wine ? { kind: 'wine', command: wine } : null;
};

const isExecutableFile = (path: string): boolean => {
  try {
    accessSync(path, constants.X_OK);
    return statSync(path).isFile();
  } catch {
    return false;
  }
};

// Starts it and lets go: the game is not Afterplay's child to wait for, and it
// must outlive the app. The answer is "it started" or the system's reason why
// not (the program is missing, no permission).
const start = (plan: LaunchPlan): Promise<LaunchExecutableResult> =>
  new Promise((resolve) => {
    const child = spawn(plan.command, [...plan.args], {
      cwd: plan.cwd,
      env: { ...process.env, ...plan.env },
      detached: true,
      stdio: 'ignore',
    });
    child.once('error', (error) => resolve({ ok: false, reason: 'error', message: error.message }));
    child.once('spawn', () => {
      child.unref();
      resolve({ ok: true });
    });
  });

export type LinuxLaunchOptions = {
  /** Where Afterplay keeps the prefix of a game that has none of its own. */
  readonly ownPrefix: string;
  /** Anything that is neither a Windows game nor a program: the system opens it. */
  readonly openWithSystem: (path: string) => Promise<LaunchExecutableResult>;
};

/** Play, on Linux. The file is known to exist. */
export const launchOnLinux = async (
  path: string,
  { ownPrefix, openWithSystem }: LinuxLaunchOptions,
): Promise<LaunchExecutableResult> => {
  if (isWindowsProgram(path)) {
    const runner = findRunner();
    if (!runner) return { ok: false, reason: 'error', message: NO_WINDOWS_RUNNER };
    const home = homedir();
    const steamRoot =
      steamRoots(home).find((root) => existsSync(root)) ?? steamRoots(home)[0] ?? home;
    const plan = planWindowsLaunch(path, runner, ownPrefix, steamRoot);
    // Proton and umu expect their data folder to be there already.
    const data = plan.env.STEAM_COMPAT_DATA_PATH ?? plan.env.WINEPREFIX;
    if (data) mkdirSync(data, { recursive: true });
    return start(plan);
  }
  if (isExecutableFile(path))
    return start({ command: path, args: [], cwd: dirname(path), env: {} });
  // A native game whose file lost its permission (copied from a zip, a disk
  // that does not keep them) would open in a text editor or do nothing.
  if (/\.(x86_64|x86|sh|appimage|bin)$/i.test(path)) {
    return { ok: false, reason: 'error', message: NOT_EXECUTABLE };
  }
  return openWithSystem(path);
};
