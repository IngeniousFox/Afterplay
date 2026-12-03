import { spawn } from 'node:child_process';
import {
  accessSync,
  constants,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
} from 'node:fs';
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

// ── Steam's own games ──────────────────────────────────────────────────────
//
// A game installed by Steam (`…/steamapps/common/<folder>/…`) is Steam's to
// start. Started from here with our own Proton it would get a prefix of ours,
// apart from the one Steam keeps for it (`steamapps/compatdata/<appid>/pfx`):
// the game would not see the saves made through Steam, nor Steam the ones made
// through Afterplay. And many refuse to run unless Steam started them. So Play
// asks Steam (`steam://rungameid/<appid>`), native games included, and the
// saves are looked for in Steam's prefix.
//
// Which game a folder is comes from Steam's own records, the
// `appmanifest_<appid>.acf` next to `common/`, not from what the person typed.

export type SteamLibraryGame = { readonly steamapps: string; readonly installDir: string };

/** The Steam library and folder an executable is installed in, or null. */
export const steamLibraryOf = (exePath: string): SteamLibraryGame | null => {
  const match = /^(.+\/steamapps)\/common\/([^/]+)\//i.exec(exePath.replace(/\\/g, '/'));
  return match ? { steamapps: match[1], installDir: match[2] } : null;
};

/** The app id and folder an `appmanifest_*.acf` is about, or null when it says neither. */
export const readAppManifest = (text: string): { appId: string; installDir: string } | null => {
  const value = (key: string): string | null =>
    new RegExp(`"${key}"\\s+"([^"]*)"`, 'i').exec(text)?.[1] ?? null;
  const appId = value('appid');
  const installDir = value('installdir');
  return appId && /^\d+$/.test(appId) && installDir ? { appId, installDir } : null;
};

/** The Steam app id of the game installed in that folder of that library, or null. */
export const findSteamAppId = (
  game: SteamLibraryGame,
  list: (folder: string) => string[] = (folder) => readdirSync(folder),
  read: (file: string) => string = (file) => readFileSync(file, 'utf-8'),
): string | null => {
  let names: string[];
  try {
    names = list(game.steamapps);
  } catch {
    return null;
  }
  for (const name of names) {
    if (!/^appmanifest_\d+\.acf$/i.test(name)) continue;
    try {
      const manifest = readAppManifest(read(join(game.steamapps, name)));
      // Linux folders tell case apart; Steam writes the folder as it made it.
      if (manifest && manifest.installDir === game.installDir) return manifest.appId;
    } catch {
      // A manifest that cannot be read says nothing.
    }
  }
  return null;
};

/** The address that asks Steam to start a game. */
export const steamRunUrl = (appId: string): string => `steam://rungameid/${appId}`;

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
  steamAppIdOf: (game: SteamLibraryGame) => string | null = findSteamAppId,
): string | null => {
  if (!isWindowsProgram(exePath)) return null;
  // A game Steam installed keeps its saves in the prefix Steam gave it.
  const inSteam = steamLibraryOf(exePath);
  const steamAppId = inSteam ? steamAppIdOf(inSteam) : null;
  if (inSteam && steamAppId) {
    const prefix = join(inSteam.steamapps, 'compatdata', steamAppId, 'pfx');
    return exists(join(prefix, 'drive_c')) ? prefix : null;
  }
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
  /** Hands an address (`steam://…`) to whatever the system has for it. */
  readonly openUrl: (url: string) => Promise<LaunchExecutableResult>;
  /** The Steam app id Afterplay has for the game, for when Steam's records don't say. */
  readonly steamAppId?: number | null;
};

/** Play, on Linux. The file is known to exist. */
export const launchOnLinux = async (
  path: string,
  { ownPrefix, openWithSystem, openUrl, steamAppId }: LinuxLaunchOptions,
): Promise<LaunchExecutableResult> => {
  // A game in a Steam library is Steam's to start, whatever kind of file it is.
  const inSteam = steamLibraryOf(path);
  if (inSteam) {
    const appId = findSteamAppId(inSteam) ?? (steamAppId ? String(steamAppId) : null);
    if (appId) {
      const steam = onPath('steam', process.env.PATH ?? '');
      // Without `steam` on the PATH (the Flatpak one) its address still works.
      return steam
        ? start({ command: steam, args: [steamRunUrl(appId)], cwd: homedir(), env: {} })
        : openUrl(steamRunUrl(appId));
    }
  }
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
