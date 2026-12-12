import { app } from 'electron';
import { join } from 'node:path';
import { appCtx } from '../db/v2/appDb';
import { getLocalInstall } from '../db/v2/queries/library';
import { getConfigValue, setConfigValue } from '../config/store';
import { DEFAULT_LINUX_LAUNCH, type LinuxLaunchSettings } from '../../shared/linuxLaunch';
import { realpathSync } from 'node:fs';
import {
  findSteamAppId,
  isWindowsProgram,
  prefixFromFolder,
  prefixHolding,
  savePrefixOf,
  steamLibraryOf,
} from './linuxLaunch';

// Where a game's prefix is on this PC (Linux only). One answer for the two
// places that need it: Play, which starts the game in it, and the saves, which
// are looked for inside it.

/** The prefix Afterplay keeps for a game that does not live in one of its own. */
export const ownPrefixFor = (gameId: string): string =>
  join(app.getPath('userData'), 'prefixes', gameId);

/**
 * The prefix a game's saves are in, or undefined: not on Linux, not installed
 * here, not a Windows game, or never started yet (no prefix on disk).
 */
export const winePrefixForGame = (gameId: string): string | undefined => {
  if (process.platform !== 'linux') return undefined;
  const exePath = getLocalInstall(appCtx(), gameId)?.executablePath;
  if (!exePath) return undefined;
  return (
    savePrefixOf(
      exePath,
      ownPrefixFor(gameId),
      undefined,
      undefined,
      linuxLaunchOf(gameId).prefix,
    ) ?? undefined
  );
};

/** How this PC starts a game: what was chosen in Edit game, or the defaults. */
export const linuxLaunchOf = (gameId: string): LinuxLaunchSettings => ({
  ...DEFAULT_LINUX_LAUNCH,
  ...getConfigValue('linuxLaunch')[gameId],
});

export const setLinuxLaunch = (gameId: string, settings: LinuxLaunchSettings): void => {
  const others = { ...getConfigValue('linuxLaunch') };
  delete others[gameId];
  const next: LinuxLaunchSettings = {
    runner: settings.runner,
    options: settings.options.trim(),
    prefix: settings.prefix?.trim() ? prefixFromFolder(settings.prefix) : null,
  };
  const chosen = next.runner !== null || next.options !== '' || next.prefix !== null;
  setConfigValue('linuxLaunch', chosen ? { ...others, [gameId]: next } : others);
};

const samePlace = (a: string, b: string): boolean => {
  try {
    return realpathSync(a) === realpathSync(b);
  } catch {
    return a === b;
  }
};

/**
 * A save folder picked inside another "Windows" than the game's: the game moves
 * to that one, so that what is played and what is backed up are the same save.
 * (Only the Windows template of the folder is stored, and it would otherwise be
 * read back inside the prefix the game had.) Returns the prefix it moved to, or
 * null when nothing changed.
 */
export const adoptPrefixOfFolder = (gameId: string, folder: string): string | null => {
  if (process.platform !== 'linux') return null;
  const exePath = getLocalInstall(appCtx(), gameId)?.executablePath;
  if (!exePath || !isWindowsProgram(exePath)) return null;
  // Steam decides where its own games live.
  const inSteam = steamLibraryOf(exePath);
  if (inSteam && findSteamAppId(inSteam)) return null;
  const prefix = prefixHolding(`${folder}/`);
  if (prefix === null) return null;
  const current = winePrefixForGame(gameId);
  if (current !== undefined && samePlace(current, prefix)) return null;
  setLinuxLaunch(gameId, { ...linuxLaunchOf(gameId), prefix });
  return prefix;
};
