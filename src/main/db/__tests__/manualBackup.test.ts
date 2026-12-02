import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { manualBackupFileName } from '../manualBackup';

// AJU-H10: the manual copy's name uses the automatic copies' stamp, in local
// time and to the minute, and never overwrites one made in the same minute.

describe('manualBackupFileName', () => {
  const at = new Date(2026, 11, 1, 23, 22, 59, 779);

  it('local time, to the minute, without milliseconds', () => {
    assert.equal(
      manualBackupFileName(at, () => false),
      'Afterplay2-manual-2026-12-01_23-22.db',
    );
  });

  it('adds -2, -3… when the name is taken', () => {
    const taken = new Set([
      'Afterplay2-manual-2026-12-01_23-22.db',
      'Afterplay2-manual-2026-12-01_23-22-2.db',
    ]);
    assert.equal(
      manualBackupFileName(at, (name) => taken.has(name)),
      'Afterplay2-manual-2026-12-01_23-22-3.db',
    );
  });

  it('is never taken for an automatic copy (those are Afterplay2-<stamp>.db)', () => {
    assert.doesNotMatch(
      manualBackupFileName(at, () => false),
      /^Afterplay2-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}\.db$/,
    );
  });
});
