// HOW A GAME IS STARTED ON LINUX, per game and per PC: which Proton (or Wine)
// runs it, the launch options and the "Windows" (prefix) it lives in. It stays
// in this PC's config.json and never syncs: they are paths and programs of this
// machine.

export type LinuxLaunchSettings = {
  /** null: Afterplay picks. WINE_RUNNER: Wine. Otherwise, the folder of a Proton. */
  readonly runner: string | null;
  /** As in Steam: `VARIABLE=value wrapper %command% -argument`. */
  readonly options: string;
  /** The prefix chosen for the game, or null for the one it has by itself. */
  readonly prefix: string | null;
};

export const WINE_RUNNER = 'wine';

export const DEFAULT_LINUX_LAUNCH: LinuxLaunchSettings = {
  runner: null,
  options: '',
  prefix: null,
};

export type LinuxRunnerChoice = { readonly value: string; readonly label: string };

/** What the editor needs to know about this PC and the game's file. */
export type LinuxLaunchInfo = {
  /** Who starts the file: Steam its own games, Proton or Wine a Windows one. */
  readonly kind: 'steam' | 'windows' | 'native';
  readonly runners: readonly LinuxRunnerChoice[];
  /** The one used when none is chosen, or null when the PC has none. */
  readonly automatic: string | null;
};

export type LaunchOptions = {
  readonly env: Readonly<Record<string, string>>;
  /** Programs the game is started through (`gamemoderun`, `mangohud`…). */
  readonly wrapper: readonly string[];
  /** Arguments for the game itself. */
  readonly args: readonly string[];
};

export type ParsedLaunchOptions =
  | { readonly ok: true; readonly options: LaunchOptions }
  | { readonly ok: false; readonly problem: string };

const COMMAND = '%command%';
const VARIABLE = /^([A-Za-z_][A-Za-z0-9_]*)=([\s\S]*)$/;

/** Words the way a shell splits them, quotes and backslashes included. null: a quote left open. */
const splitWords = (text: string): string[] | null => {
  const words: string[] = [];
  let word: string | null = null;
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];
    if (quote !== null) {
      if (char === quote) quote = null;
      else if (quote === '"' && char === '\\' && (next === '"' || next === '\\')) {
        word += next;
        i += 1;
      } else word += char;
    } else if (char === '"' || char === "'") {
      quote = char;
      word ??= '';
    } else if (char === '\\' && next !== undefined) {
      word = (word ?? '') + next;
      i += 1;
    } else if (/\s/.test(char)) {
      if (word !== null) words.push(word);
      word = null;
    } else {
      word = (word ?? '') + char;
    }
  }
  if (quote !== null) return null;
  if (word !== null) words.push(word);
  return words;
};

/**
 * Steam's launch options. With `%command%`: variables and wrappers before it,
 * the game's arguments after it. Without it everything is for the game, except
 * variables at the start, which can only be meant as such.
 */
export const parseLaunchOptions = (text: string): ParsedLaunchOptions => {
  const words = splitWords(text);
  if (words === null) return { ok: false, problem: 'A quote is opened and never closed.' };
  const at = words.indexOf(COMMAND);
  if (at !== -1 && words.indexOf(COMMAND, at + 1) !== -1) {
    return { ok: false, problem: `${COMMAND} can only appear once.` };
  }
  const env: Record<string, string> = {};
  let start = 0;
  for (; start < (at === -1 ? words.length : at); start += 1) {
    const variable = VARIABLE.exec(words[start]);
    if (!variable) break;
    env[variable[1]] = variable[2];
  }
  return {
    ok: true,
    options: {
      env,
      wrapper: at === -1 ? [] : words.slice(start, at),
      args: words.slice(at === -1 ? start : at + 1),
    },
  };
};
