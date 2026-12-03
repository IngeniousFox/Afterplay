import { existsSync, statSync } from 'node:fs';
import { findExecutableOwner } from '../db/v2/queries/sessions';
import type { QueryContext } from '../db/v2/queries/common';
import { programFileWord } from '../../shared/platformWords';

const isFile = (path: string): boolean => {
  try {
    return existsSync(path) && statSync(path).isFile();
  } catch {
    return false;
  }
};

/**
 * Why this executable can't be registered as an emulator on this PC, or null
 * (EMU-H1, AJU-H2, EMU-H3). A path with nothing there would never be detected;
 * one already linked to a game or to another emulator would make one process
 * count twice.
 */
export const emulatorPathProblem = (
  ctx: QueryContext,
  executablePath: string,
  exists: (path: string) => boolean = isFile,
  platform: string = process.platform,
): string | null => {
  const path = executablePath.trim();
  // «.exe» on Windows, «executable» on Linux.
  const program = programFileWord(platform);
  if (!exists(path)) {
    return `There's no file at this path on this PC, so Afterplay could never see it running. Check the path, or pick the emulator's ${program} with Browse.`;
  }
  const owner = findExecutableOwner(ctx, path);
  if (owner?.kind === 'game') {
    return `This ${program} is already linked to the game "${owner.name}". One program can't be both a game and an emulator: the same play time would count twice.`;
  }
  if (owner?.kind === 'emulator') {
    return `This ${program} is already registered as the emulator "${owner.name}".`;
  }
  return null;
};
