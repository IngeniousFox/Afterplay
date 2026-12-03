import { readdir, readFile, readlink, realpath } from 'node:fs/promises';
import { posix } from 'node:path';
import type { ProcessDetails, ProcessDetailsMap } from './processPaths';

// THE PROCESSES OF A LINUX PC, READ FROM /proc, the way the watcher needs them.
//
// Two things make Linux different from Windows here, and both come from Wine
// (and so from Proton, which is Wine):
//
// - A Windows game does not run as its own file. The kernel runs Wine's loader
//   (`wine64-preloader`, `wine-preloader`, `wine`, `wine64`) and the loader
//   maps the .exe in. So /proc/<pid>/exe says "wine64-preloader" for every
//   Windows game on the PC, and a list made from it (ps-list's) never shows
//   the game's name. Wine does rewrite the command line: its first argument is
//   the program as it was started ("./Game.exe", "Z:\home\me\Game.exe",
//   "C:\Games\Game.exe"). That is where the name comes from.
// - The path of that program is a Windows path inside a prefix. `C:` is
//   `<prefix>/dosdevices/c:` (a link to `drive_c`), `Z:` is `/`. The prefix is
//   in the process's own environment: WINEPREFIX, or under Proton
//   STEAM_COMPAT_DATA_PATH + "/pfx".
//
// A native game is simply its own file: /proc/<pid>/exe is the game.
//
// A SCRIPT is not: /proc/<pid>/exe of "start.sh" is /usr/bin/bash. Games on
// Linux are very often started by one ("start.sh" runs or `exec`s the real
// binary), and the library may hold that script as the game's program. So a
// shell or Python running a script is named after the script, with the
// script's path, the way Windows names a program after its own file.
//
// THE PARENT. The watcher follows what a game's launcher starts from the
// game's folder, and on Windows a child whose launcher has gone keeps that
// launcher's pid as its parent (now dead): an orphan, which counts. Linux
// moves an orphan to a "reaper" instead (pid 1, or the user's `systemd
// --user`), which is alive and would look like a stranger that launched it.
// A process whose parent is a reaper is reported with no parent (0 / null),
// which is what Windows says of an orphan. Wine goes further: it starts every
// Windows program with a double fork, so the Linux parent of a Windows
// program is never the Windows program that started it. A Wine program is
// reported with no parent either: only its folder decides.
//
// Nothing here throws: a process can die between two reads, and one that
// belongs to another user cannot be read at all.

/** What this file reads from the system; the tests pass a made-up /proc. */
export type ProcSource = {
  readonly pids: () => Promise<number[]>;
  /** A file under /proc, whole. null when it cannot be read. */
  readonly file: (path: string) => Promise<Buffer | null>;
  /** Where a link under /proc points. null when it cannot be read. */
  readonly link: (path: string) => Promise<string | null>;
  /** The real path of a folder on disk. null when it does not exist. */
  readonly realFolder: (path: string) => Promise<string | null>;
  /** The names in a folder under /proc (its open files). null when unreadable. */
  readonly entries?: (path: string) => Promise<string[] | null>;
};

const quiet = async <T>(read: () => Promise<T>): Promise<T | null> => {
  try {
    return await read();
  } catch {
    return null;
  }
};

export const systemProc: ProcSource = {
  pids: async () => {
    const entries = (await quiet(() => readdir('/proc'))) ?? [];
    return entries.filter((name) => /^\d+$/.test(name)).map(Number);
  },
  file: (path) => quiet(() => readFile(path)),
  link: (path) => quiet(() => readlink(path)),
  realFolder: (path) => quiet(() => realpath(path)),
  entries: (path) => quiet(() => readdir(path)),
};

/** The last part of a path written with either kind of slash. */
export const baseNameOf = (path: string): string => path.split(/[\\/]/).pop() ?? '';

/** Is this executable Wine's loader (so the real program is in the command line)? */
export const isWineLoader = (exePath: string): boolean =>
  /^wine(64)?(-preloader)?$/.test(baseNameOf(exePath.replace(/ \(deleted\)$/, '')));

/** The arguments of /proc/<pid>/cmdline (separated by NUL bytes). */
export const parseCmdline = (raw: Buffer): string[] => {
  const parts = raw.toString('utf8').split('\0');
  // A trailing NUL is the normal ending, not an empty last argument.
  if (parts.at(-1) === '') parts.pop();
  return parts;
};

/** The variables of /proc/<pid>/environ this file cares about. */
export const parseEnviron = (raw: Buffer): Map<string, string> => {
  const found = new Map<string, string>();
  for (const entry of raw.toString('utf8').split('\0')) {
    const eq = entry.indexOf('=');
    if (eq <= 0) continue;
    const key = entry.slice(0, eq);
    if (key === 'WINEPREFIX' || key === 'STEAM_COMPAT_DATA_PATH') {
      found.set(key, entry.slice(eq + 1));
    }
  }
  return found;
};

/** The Wine prefix a process runs in, from its environment. null = not said. */
export const winePrefixOf = (environ: ReadonlyMap<string, string>): string | null => {
  const explicit = environ.get('WINEPREFIX')?.trim();
  if (explicit) return explicit;
  const compat = environ.get('STEAM_COMPAT_DATA_PATH')?.trim();
  return compat ? posix.join(compat, 'pfx') : null;
};

// /proc/<pid>/stat: "pid (name) state ppid ... starttime ...". The name can
// hold spaces and parentheses, so everything is counted from the LAST ")".
// After it: state is field 0, ppid field 1, starttime field 19.
export type ProcStat = {
  readonly name: string;
  readonly ppid: number;
  readonly startTicks: number;
};

export const parseStat = (raw: string): ProcStat | null => {
  const open = raw.indexOf('(');
  const close = raw.lastIndexOf(')');
  if (open < 0 || close < open) return null;
  const fields = raw.slice(close + 2).split(' ');
  const ppid = Number(fields[1]);
  const startTicks = Number(fields[19]);
  if (!Number.isSafeInteger(ppid)) return null;
  return {
    name: raw.slice(open + 1, close),
    ppid,
    startTicks: Number.isFinite(startTicks) ? startTicks : Number.NaN,
  };
};

/** When the PC started (ms since 1970), from the "btime" line of /proc/stat. */
export const parseBootTime = (raw: string): number | null => {
  const seconds = Number(/^btime (\d+)$/m.exec(raw)?.[1]);
  return Number.isSafeInteger(seconds) && seconds > 0 ? seconds * 1000 : null;
};

// The kernel reports start times to programs in hundredths of a second
// (USER_HZ), whatever its own tick is.
const TICKS_PER_SECOND = 100;

/**
 * The file on disk a Wine program is, from how it appears in its command line.
 * `C:\…` and the other drive letters go through the prefix's `dosdevices`;
 * without a prefix only `Z:` can be answered (Wine maps it to `/`). A path
 * that is not a Windows one is taken from the folder the process runs in.
 * null = cannot be known.
 */
export const resolveWineProgram = async (
  program: string,
  where: { readonly cwd: string | null; readonly prefix: string | null },
  realFolder: ProcSource['realFolder'],
): Promise<string | null> => {
  const drive = /^([a-zA-Z]):[\\/]*(.*)$/.exec(program);
  if (drive) {
    const letter = (drive[1] ?? '').toLowerCase();
    const rest = (drive[2] ?? '').replace(/\\/g, '/');
    const root = where.prefix
      ? await realFolder(posix.join(where.prefix, 'dosdevices', `${letter}:`))
      : null;
    if (root) return posix.join(root, rest);
    return letter === 'z' ? posix.join('/', rest) : null;
  }
  const unix = program.replace(/\\/g, '/');
  if (unix.startsWith('/')) return posix.normalize(unix);
  return where.cwd ? posix.join(where.cwd, unix) : null;
};

/** Is this executable a shell or Python, which may be running a script? */
export const isScriptInterpreter = (exePath: string): boolean =>
  /^(sh|bash|dash|zsh|ksh|mksh|python[0-9.]*)$/.test(
    baseNameOf(exePath.replace(/ \(deleted\)$/, '')),
  );

/**
 * The script an interpreter is running, from its arguments (the first one is
 * the interpreter itself); null when there is none: an interactive shell,
 * code given with -c, a Python module (-m), or a script read from stdin.
 */
export const scriptArgument = (args: readonly string[]): string | null => {
  for (let index = 1; index < args.length; index += 1) {
    const arg = args[index] ?? '';
    if (arg === '--') {
      const next = args[index + 1];
      return next ? next : null;
    }
    if (arg === '-') return null;
    if (arg.startsWith('--')) continue;
    if (arg.startsWith('-')) {
      if (/^-[a-zA-Z]*[cm][a-zA-Z]*$/.test(arg)) return null;
      continue;
    }
    return arg === '' ? null : arg;
  }
  return null;
};

/**
 * Where a script is on disk. The interpreter usually keeps it open (bash on
 * fd 255, dash on fd 10): that file is exact even after the script changed
 * folder (`cd "$(dirname "$0")"`, the first line of many). Otherwise, an
 * absolute path as written, or a relative one from the folder it runs in.
 */
const scriptPathOf = async (
  pid: number,
  script: string,
  proc: ProcSource,
): Promise<string | null> => {
  if (script.startsWith('/')) return posix.normalize(script);
  const tail = posix.normalize(script);
  if (!tail.startsWith('../')) {
    for (const fd of (await proc.entries?.(`/proc/${pid}/fd`)) ?? []) {
      const open = await proc.link(`/proc/${pid}/fd/${fd}`);
      if (open?.endsWith(`/${tail}`)) return open;
    }
  }
  const cwd = await proc.link(`/proc/${pid}/cwd`);
  return cwd ? posix.join(cwd, tail) : null;
};

// What is known of one process after looking at its executable: the name the
// watcher compares (the game's .exe under Wine, the script a shell runs, the
// file otherwise) and how it was started.
type Identity = {
  readonly exe: string | null;
  readonly wineProgram: string | null;
  readonly script: string | null;
};

const identityOf = async (pid: number, proc: ProcSource): Promise<Identity> => {
  const exe = await proc.link(`/proc/${pid}/exe`);
  const wine = exe !== null && isWineLoader(exe);
  const interpreter = exe !== null && !wine && isScriptInterpreter(exe);
  if (!wine && !interpreter) return { exe, wineProgram: null, script: null };
  const raw = await proc.file(`/proc/${pid}/cmdline`);
  const args = raw ? parseCmdline(raw) : [];
  if (interpreter) return { exe, wineProgram: null, script: scriptArgument(args) };
  const program = args[0] ?? '';
  return { exe, wineProgram: program.trim() === '' ? null : program, script: null };
};

// A kernel thread or another user's process has no readable executable: the
// kernel's own short name (15 characters at most) is all there is.
const nameOf = (identity: Identity, stat: ProcStat): string => {
  const { exe, wineProgram, script } = identity;
  if (wineProgram) return baseNameOf(wineProgram);
  if (script) return baseNameOf(script);
  return exe ? baseNameOf(exe) : stat.name;
};

// The processes that adopt orphans, by their kernel name (besides pid 1): the
// user's service manager, `systemd --user`, a subreaper on every systemd
// desktop.
const REAPER_NAMES: ReadonlySet<string> = new Set(['systemd']);

/**
 * The parent the watcher is told about; 0 = none (see the header): a Wine
 * program, or a process whose parent is pid 1 or a reaper.
 */
export const reportedParent = (
  ppid: number,
  isWineProgram: boolean,
  parentName: string | null,
): number => {
  if (isWineProgram || ppid <= 1) return 0;
  return parentName !== null && REAPER_NAMES.has(parentName) ? 0 : ppid;
};

export type LinuxProcess = { readonly pid: number; readonly name: string; readonly ppid: number };

/** Every process of the PC: pid, parent and the name the watcher matches on. */
export const listLinuxProcesses = async (
  proc: ProcSource = systemProc,
): Promise<LinuxProcess[]> => {
  const pids = await proc.pids();
  const read = await Promise.all(
    pids.map(async (pid) => {
      const rawStat = await proc.file(`/proc/${pid}/stat`);
      const stat = rawStat ? parseStat(rawStat.toString('utf8')) : null;
      if (!stat) return null;
      return { pid, stat, identity: await identityOf(pid, proc) };
    }),
  );
  const found = read.filter((entry) => entry !== null);
  const kernelNames = new Map(found.map(({ pid, stat }) => [pid, stat.name]));
  return found.map(({ pid, stat, identity }) => ({
    pid,
    name: nameOf(identity, stat),
    ppid: reportedParent(
      stat.ppid,
      identity.wineProgram !== null,
      kernelNames.get(stat.ppid) ?? null,
    ),
  }));
};

/** Phase 2 for Linux: executable, parent and birth of the candidates asked for. */
export const readLinuxDetails = async (
  pids: readonly number[],
  proc: ProcSource = systemProc,
): Promise<ProcessDetailsMap> => {
  const rawBoot = await proc.file('/proc/stat');
  const bootMs = rawBoot ? parseBootTime(rawBoot.toString('utf8')) : null;
  return new Map(
    await Promise.all(
      pids.map(async (pid): Promise<[number, ProcessDetails | null]> => {
        const rawStat = await proc.file(`/proc/${pid}/stat`);
        const stat = rawStat ? parseStat(rawStat.toString('utf8')) : null;
        // No stat: the process died between the list and this question.
        if (!stat) return [pid, null];

        const { exe, wineProgram, script } = await identityOf(pid, proc);
        let path = exe;
        if (script !== null) path = await scriptPathOf(pid, script, proc);
        if (wineProgram !== null) {
          const rawEnviron = await proc.file(`/proc/${pid}/environ`);
          path = await resolveWineProgram(
            wineProgram,
            {
              cwd: await proc.link(`/proc/${pid}/cwd`),
              prefix: rawEnviron ? winePrefixOf(parseEnviron(rawEnviron)) : null,
            },
            proc.realFolder,
          );
        }
        const createdAtMs =
          bootMs !== null && Number.isFinite(stat.startTicks)
            ? Math.round(bootMs + (stat.startTicks * 1000) / TICKS_PER_SECOND)
            : null;
        const rawParent = stat.ppid > 1 ? await proc.file(`/proc/${stat.ppid}/stat`) : null;
        const parentName = rawParent ? (parseStat(rawParent.toString('utf8'))?.name ?? null) : null;
        const parentPid = reportedParent(stat.ppid, wineProgram !== null, parentName);
        return [pid, { path, parentPid: parentPid > 0 ? parentPid : null, createdAtMs }];
      }),
    ),
  );
};
