import { existsSync, readdirSync } from 'node:fs';
import { posix } from 'node:path';
import { readFileIdentity, type FileIdentity } from './processMatch';

// A PATH AS IT IS ON A LINUX DISK. The library has kept every executable path
// in lower case (it was written for Windows, whose disks ignore case), and Wine
// accepts any case too: a Windows game started as "C:\GAMES\GAME.EXE" runs
// from ".../drive_c/Games/Game.exe". A Linux disk only answers to the exact
// name, so before reading a folder, asking a file's identity or comparing
// with the path of a process, the watcher looks for the file that path names
// ignoring case. Nothing here throws.

/** The names in a folder, or null when it cannot be read. */
export type ListFolder = (folder: string) => readonly string[] | null;

const listFolder: ListFolder = (folder) => {
  try {
    return readdirSync(folder);
  } catch {
    return null;
  }
};

/**
 * The path on disk that `path` names when case is ignored, or null when there
 * is none. The exact name wins at every step; among other spellings, the
 * first one that leads to the whole path. Only absolute paths.
 */
export const findIgnoringCase = (path: string, list: ListFolder = listFolder): string | null => {
  const absolute = posix.normalize(path);
  if (!absolute.startsWith('/')) return null;
  const parts = absolute.split('/').filter((part) => part !== '');
  const walk = (folder: string, index: number): string | null => {
    if (index === parts.length) return folder;
    const wanted = parts[index] ?? '';
    const entries = list(folder);
    if (!entries) return null;
    const lower = wanted.toLowerCase();
    const names = [
      ...entries.filter((name) => name === wanted),
      ...entries.filter((name) => name !== wanted && name.toLowerCase() === lower),
    ];
    for (const name of names) {
      const found = walk(posix.join(folder, name), index + 1);
      if (found !== null) return found;
    }
    return null;
  };
  return walk('/', 0);
};

// How long an answer is kept. The watcher asks for every target in every cycle
// (5 s); a game installed or moved shows up within a minute.
const DISK_PATH_TTL_MS = 60_000;
const MAX_REMEMBERED = 5_000;

export type DiskPathDeps = {
  readonly exists?: (path: string) => boolean;
  readonly list?: ListFolder;
  readonly now?: () => number;
};

/**
 * `path` as it is on disk: itself when it exists, else the file it names
 * ignoring case, else itself (nothing better is known). With memory.
 */
export const makeDiskPath = (deps: DiskPathDeps = {}): ((path: string) => string) => {
  const exists = deps.exists ?? existsSync;
  const list = deps.list ?? listFolder;
  const now = deps.now ?? Date.now;
  const known = new Map<string, { readonly found: string; readonly at: number }>();
  return (path) => {
    const cached = known.get(path);
    if (cached && now() - cached.at <= DISK_PATH_TTL_MS) return cached.found;
    const found = exists(path) ? path : (findIgnoringCase(path, list) ?? path);
    // The paths asked about are the targets and the processes of their
    // folders: a few hundred. The bound only guards against a leak.
    if (known.size >= MAX_REMEMBERED) known.clear();
    known.set(path, { found, at: now() });
    return found;
  };
};

/** The one the watcher uses on Linux. */
export const diskPathOnLinux = makeDiskPath();

/** A file's identity on Linux, found ignoring case when the path is not exact. */
export const readFileIdentityOnLinux: FileIdentity = (path) =>
  readFileIdentity(path) ?? readFileIdentity(diskPathOnLinux(path));
