import { readdirSync } from 'node:fs';

// SAVES OF A WINDOWS GAME ON LINUX. Under Wine or Proton a game writes its
// saves inside its prefix: `<prefix>/drive_c/users/<user>/AppData/Roaming/…`.
// Two things follow:
//
//   · What is stored and synced must still be the Windows template
//     (`<winAppData>/Game`), not a Linux path with a prefix in it: the same row
//     has to work on a Windows PC and on another Linux one.
//   · The save engine (ludusavi) understands those templates by itself when it
//     is told which prefix to look in (`--wine-prefix`), so on Linux they are
//     handed over as they are instead of being expanded here.
//
// Everything here is pure (paths in, paths out) except `prefixUser`, which
// reads one folder.

const slashes = (value: string): string => value.replace(/\\/g, '/').replace(/\/+$/, '');

// Most specific first: LocalLow before Local.
const WINDOWS_FOLDERS: readonly (readonly [token: string, folder: string])[] = [
  ['<winLocalAppDataLow>', 'AppData/LocalLow'],
  ['<winLocalAppData>', 'AppData/Local'],
  ['<winAppData>', 'AppData/Roaming'],
  ['<winDocuments>', 'Documents'],
  ['<winSavedGames>', 'Saved Games'],
];

const INSIDE_PREFIX = /^.+\/drive_c\/users\/([^/]+)(?:\/(.*))?$/i;

/**
 * The Windows template of a folder that is inside a prefix
 * (`…/drive_c/users/steamuser/AppData/Roaming/Game` → `<winAppData>/Game`).
 * null for a folder that is not in a user's folder of a prefix.
 */
export const tokenizeWinePath = (absolutePath: string): string | null => {
  const match = INSIDE_PREFIX.exec(slashes(absolutePath));
  if (!match || match[1].toLowerCase() === 'public') return null;
  const rest = match[2] ?? '';
  for (const [token, folder] of WINDOWS_FOLDERS) {
    if (rest.toLowerCase() === folder.toLowerCase()) return token;
    if (rest.toLowerCase().startsWith(`${folder.toLowerCase()}/`)) {
      return `${token}${rest.slice(folder.length)}`;
    }
  }
  return rest ? `<home>/${rest}` : '<home>';
};

/**
 * A stored template as the save engine wants it on Linux: its own
 * placeholders untouched (it resolves them, in the prefix too), ours rewritten
 * to one it knows. null when the path has no placeholder and is used as is.
 */
export const wineTemplate = (tokenized: string): string | null => {
  if (tokenized.startsWith('<winSavedGames>')) {
    return slashes(`<home>/Saved Games${tokenized.slice('<winSavedGames>'.length)}`);
  }
  return /^<(win[A-Za-z]+|home)>/.test(tokenized) ? slashes(tokenized) : null;
};

/** A path of a Windows PC ("C:/Users/ana", "D:"). */
export const isWindowsPath = (path: string): boolean => /^[a-z]:(\/|$)/i.test(slashes(path));

/**
 * Where a copy made on Windows lands inside a prefix: the user folder of the
 * PC that made it becomes the prefix's, and the rest of its C: drive becomes
 * `drive_c`. In that order: the engine applies them one after the other, and
 * the user folder is the more specific of the two.
 */
export const prefixRedirects = (
  windowsHome: string,
  prefix: string,
  user: string,
): { source: string; target: string }[] => {
  const root = slashes(prefix);
  return [
    { source: slashes(windowsHome), target: `${root}/drive_c/users/${user}` },
    { source: 'C:', target: `${root}/drive_c` },
  ];
};

/**
 * The files of a Windows-made copy that have no place in a prefix: the ones on
 * a drive other than C:, which only that PC had.
 */
export const outsidePrefix = (files: readonly string[]): string[] =>
  files.filter((file) => isWindowsPath(file) && !/^c:/i.test(slashes(file)));

export type BackupPrefix = { readonly prefix: string; readonly user: string | null };

const IN_DRIVE_C = /^(.+)\/drive_c(?:\/|$)/i;

/**
 * The prefix a copy's files were in on the Linux PC that made it, and the
 * Windows user they were under. null for a copy with no file inside a prefix
 * (made on Windows, or of a native game).
 */
export const prefixOfBackup = (files: readonly string[]): BackupPrefix | null => {
  const paths = files.map(slashes);
  const inside = paths.map((path) => IN_DRIVE_C.exec(path)).find((match) => match !== null);
  if (!inside) return null;
  const users = paths.map((path) => INSIDE_PREFIX.exec(path)?.[1] ?? null);
  const user = users.find((name) => name !== null && name.toLowerCase() !== 'public') ?? null;
  return { prefix: inside[1], user };
};

/**
 * Where a copy made inside a prefix lands on a Windows PC: the reverse of
 * `prefixRedirects`. The prefix's user folder becomes this PC's, and the rest
 * of its `drive_c` becomes C:.
 */
export const prefixToWindows = (
  origin: BackupPrefix,
  windowsHome: string,
): { source: string; target: string }[] => [
  ...(origin.user
    ? [
        {
          source: `${origin.prefix}/drive_c/users/${origin.user}`,
          target: slashes(windowsHome),
        },
      ]
    : []),
  { source: `${origin.prefix}/drive_c`, target: 'C:' },
];

/**
 * Where a copy made inside a prefix lands on another Linux PC, whose prefix for
 * the game is somewhere else or has another user. Nothing when it is the same.
 */
export const prefixToPrefix = (
  origin: BackupPrefix,
  prefix: string,
  user: string,
): { source: string; target: string }[] => {
  const root = slashes(prefix);
  if (origin.prefix === root && (origin.user === null || origin.user === user)) return [];
  return [
    ...(origin.user
      ? [
          {
            source: `${origin.prefix}/drive_c/users/${origin.user}`,
            target: `${root}/drive_c/users/${user}`,
          },
        ]
      : []),
    { source: `${origin.prefix}/drive_c`, target: `${root}/drive_c` },
  ];
};

/** The Windows user of a prefix: Proton's is always "steamuser", Wine's is the Linux one. */
export const prefixUser = (prefix: string): string | null => {
  try {
    const users = readdirSync(`${slashes(prefix)}/drive_c/users`).filter(
      (name) => name.toLowerCase() !== 'public',
    );
    return users.includes('steamuser') ? 'steamuser' : (users[0] ?? null);
  } catch {
    return null;
  }
};

/**
 * Where a stored template really is inside a prefix, to show it to the person.
 * null when it is not a Windows template.
 */
export const expandInPrefix = (tokenized: string, prefix: string, user: string): string | null => {
  const home = `${slashes(prefix)}/drive_c/users/${user}`;
  for (const [token, folder] of WINDOWS_FOLDERS) {
    if (tokenized.startsWith(token)) {
      return slashes(`${home}/${folder}${tokenized.slice(token.length)}`);
    }
  }
  return null;
};
