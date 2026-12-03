import { app } from 'electron';
import { join } from 'node:path';
import { appCtx } from '../db/v2/appDb';
import { getLocalInstall } from '../db/v2/queries/library';
import { savePrefixOf } from './linuxLaunch';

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
  return savePrefixOf(exePath, ownPrefixFor(gameId)) ?? undefined;
};
