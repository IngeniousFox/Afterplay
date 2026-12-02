import type { CloudFolder } from '../../../shared/types';
import { pluralize } from '../../../shared/format';

// HOW A BUCKET FOLDER IS NAMED IN SETTINGS → SAVES (AJU-H11, PAR-H11).
//
// The folder's key is an internal number (the save key). It was the only
// label of a folder the library doesn't know — «Not in your library (save key
// 104857)» — and the name in «Delete 1 version of 104857». Now the label is
// the game's title, or the name the bucket records for it, or a plain «A game
// this PC doesn't know» followed by what is known: who uploaded it and how
// many versions it holds.

export const UNKNOWN_GAME_LABEL = "A game this PC doesn't know";

export const cloudFolderTitle = (
  folder: Pick<CloudFolder, 'gameTitle' | 'gameDeleted' | 'bucketName'>,
): string => {
  if (folder.gameTitle) return `${folder.gameTitle}${folder.gameDeleted ? ' (deleted)' : ''}`;
  if (folder.bucketName) return folder.bucketName;
  return UNKNOWN_GAME_LABEL;
};

/** What else is known about a folder the library can't name, or null. */
export const cloudFolderDetail = (
  folder: Pick<CloudFolder, 'gameTitle' | 'bucketName' | 'machineName' | 'backupCount'>,
): string | null => {
  if (folder.gameTitle) return null;
  const from = folder.machineName
    ? `from ${folder.machineName}`
    : 'from a PC the bucket doesn’t name';
  const known = folder.bucketName ? 'not in your library' : null;
  return [known, `${pluralize(folder.backupCount, 'version')} ${from}`].filter(Boolean).join(' · ');
};
