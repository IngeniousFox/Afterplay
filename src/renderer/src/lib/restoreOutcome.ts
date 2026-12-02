import type { RestoreResult } from '../../../shared/types';
import { pluralize } from '../../../shared/format';

// WHAT A FINISHED RESTORE SAYS (PAR-H4, PAR-H5, PAR-H11).
//
// The main checks the disk after the engine returns (restoreCheck.ts) and
// reports which files did not land and which leftovers are still there. The
// dialog says exactly that: «Done» only when everything is where it should be.

export type RestoreOutcome = {
  readonly tone: 'done' | 'partial' | 'failed';
  readonly headline: string;
  // Further sentences, each one complete.
  readonly details: readonly string[];
};

const nameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1) || path;
const dirOf = (path: string): string => path.slice(0, path.lastIndexOf('/')) || path;

const listNames = (paths: readonly string[]): string => {
  const names = paths.slice(0, 5).map(nameOf);
  const rest = paths.length - names.length;
  return rest > 0 ? `${names.join(', ')} and ${rest} more` : names.join(', ');
};

export const restoreOutcome = (result: RestoreResult): RestoreOutcome => {
  const total = result.files.length;
  const notWritten = result.notWritten ?? [];
  const notRemoved = result.notRemoved ?? [];
  const written = total - notWritten.length;
  const details: string[] = [];

  if (notRemoved.length > 0) {
    details.push(
      `Couldn't delete ${pluralize(notRemoved.length, 'leftover save file')} (${listNames(notRemoved)}), so the folder isn't exactly as in this version. Close whatever is using ${notRemoved.length === 1 ? 'it' : 'them'} and restore again.`,
    );
  }

  if (total > 0 && written === 0) {
    return {
      tone: 'failed',
      headline: `Nothing was restored: Afterplay couldn't write into ${dirOf(notWritten[0])}.`,
      details: [
        'Check that this folder can be written to, or pick another one. Your current files were not changed.',
        ...details,
      ],
    };
  }
  if (notWritten.length > 0) {
    return {
      tone: 'failed',
      headline: `Only ${written} of ${pluralize(total, 'file')} restored.`,
      details: [
        `These couldn't be written: ${listNames(notWritten)}. Close the game and anything else using them, then restore again.`,
        ...details,
      ],
    };
  }

  const removed = result.removedFiles.length;
  const headline =
    removed > 0
      ? `Done — ${pluralize(total, 'file')} restored and ${pluralize(removed, 'leftover save file')} deleted.`
      : `Done — ${pluralize(total, 'file')} restored.`;
  return { tone: notRemoved.length > 0 ? 'partial' : 'done', headline, details };
};
