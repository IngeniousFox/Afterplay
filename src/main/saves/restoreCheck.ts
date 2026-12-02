import { existsSync, lstatSync } from 'node:fs';
import { sha1OfFile } from './contentHash';
import type { RestorePlanFile } from './contracts';
import { toSlashes } from './paths';

// WHAT A RESTORE REALLY LEFT ON DISK (PAR-H4, PAR-H5).
//
// The engine answers a restore with the list of files it meant to write, and
// it answered "1 file restored" for a folder Windows would not let it write
// into: the folder stayed empty. So after a real restore every file of the
// plan is checked on disk — present, and with the content the backup recorded
// (SHA-1, the same hash the engine keeps in mapping.yaml), or at least the
// recorded size when the index has no hash. The leftovers an exact restore
// was asked to delete are checked the same way: still there means not deleted.

const key = (path: string): string => toSlashes(path).toLowerCase();

/** The plan's files that are not on disk with the backup's content. */
export const unwrittenFiles = async (
  files: readonly RestorePlanFile[],
  // SHA-1 recorded for each ORIGINAL path of the version (the backup's index).
  hashByOriginal: ReadonlyMap<string, string | null>,
): Promise<string[]> => {
  const missing: string[] = [];
  for (const file of files) {
    const expected = file.source ? (hashByOriginal.get(key(file.source)) ?? null) : null;
    try {
      const stats = lstatSync(file.target);
      if (!stats.isFile()) {
        missing.push(file.target);
        continue;
      }
      if (expected) {
        if ((await sha1OfFile(file.target)).toLowerCase() !== expected.toLowerCase()) {
          missing.push(file.target);
        }
      } else if (file.bytes > 0 && stats.size !== file.bytes) {
        missing.push(file.target);
      }
    } catch {
      missing.push(file.target);
    }
  }
  return missing;
};

/** The leftovers that are still on disk after an exact restore tried to delete them. */
export const stillPresent = (paths: readonly string[]): string[] =>
  paths.filter((path) => {
    try {
      return existsSync(path);
    } catch {
      return true;
    }
  });

/** The version's files keyed by their original path, for unwrittenFiles. */
export const hashIndex = (
  entries: readonly { path: string; hash: string | null }[],
): Map<string, string | null> => new Map(entries.map((entry) => [key(entry.path), entry.hash]));
