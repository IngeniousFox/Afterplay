import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CloudFolder, RestoreResult } from '../../../../shared/types';
import { cloudFolderDetail, cloudFolderTitle, UNKNOWN_GAME_LABEL } from '../cloudInventoryText';
import { plainIpcError } from '../ipcError';
import { restoreOutcome } from '../restoreOutcome';
import { activityText, unchangedText } from '../savesActivityText';

// What the Saves screens say (PAR-H1, PAR-H4, PAR-H5, PAR-H7, PAR-H11,
// AJU-H11). Invented data.

const gameId = 'g1' as never;

describe('activityText (PAR-H1)', () => {
  it('«Backed up just now» only when a new version reached the cloud', () => {
    assert.equal(
      activityText({ gameId, phase: 'done', uploaded: 1, foundFiles: true }, '24h').label,
      'Backed up just now',
    );
  });

  it('nothing changed: says so, with the date of the last backup, and no success check', () => {
    const text = activityText(
      {
        gameId,
        phase: 'done',
        uploaded: 0,
        foundFiles: true,
        lastBackupAt: new Date(2024, 3, 17, 21, 5).toISOString(),
      },
      '24h',
    );
    assert.equal(text.kind, 'neutral');
    assert.match(text.label, /^Nothing changed since the last backup \(17 Apr 2024/);
    assert.doesNotMatch(text.label, /just now/);
  });

  it('cloud backup off: never a backup', () => {
    const text = activityText({ gameId, phase: 'skipped' }, '24h');
    assert.equal(text.label, 'Cloud backup is off for this game — nothing was backed up.');
  });

  it('no files: the full sentence (PAR-H11)', () => {
    assert.equal(
      activityText({ gameId, phase: 'done', uploaded: 0, foundFiles: false }, '24h').label,
      'No save files found where Afterplay is looking — nothing was backed up.',
    );
  });

  it('a failure carries its reason (PAR-H2)', () => {
    const reason =
      "Couldn't read slot1.sav: another program is using it. Nothing was backed up. Try again after closing the game.";
    const text = activityText({ gameId, phase: 'failed', message: reason }, '24h');
    assert.equal(text.kind, 'warning');
    assert.equal(text.detail, reason);
  });

  it('unchangedText without a date stays a plain sentence', () => {
    assert.equal(unchangedText(null, '24h'), 'Nothing changed since the last backup.');
  });
});

const result = (patch: Partial<RestoreResult>): RestoreResult => ({
  mode: 'custom-path',
  files: [{ target: 'C:/Prueba/solo-lectura/slot1.sav', source: 'C:/x/slot1.sav', bytes: 10 }],
  registryKeys: [],
  totalBytes: 10,
  locations: [],
  registrySkipped: false,
  removedFiles: [],
  notWritten: [],
  notRemoved: [],
  warnings: [],
  ...patch,
});

describe('restoreOutcome (PAR-H4, PAR-H5)', () => {
  it('«Done» only when everything is on disk', () => {
    const outcome = restoreOutcome(result({}));
    assert.equal(outcome.tone, 'done');
    assert.equal(outcome.headline, 'Done — 1 file restored.');
  });

  it('a folder that could not be written: nothing was restored, and where', () => {
    const outcome = restoreOutcome(result({ notWritten: ['C:/Prueba/solo-lectura/slot1.sav'] }));
    assert.equal(outcome.tone, 'failed');
    assert.equal(
      outcome.headline,
      "Nothing was restored: Afterplay couldn't write into C:/Prueba/solo-lectura.",
    );
    assert.doesNotMatch(outcome.headline, /Done/);
  });

  it('a leftover that could not be deleted is named, and the result is not «exactly as»', () => {
    const outcome = restoreOutcome(
      result({ removedFiles: ['C:/s/a.sav'], notRemoved: ['C:/s/extra.sav'] }),
    );
    assert.equal(outcome.tone, 'partial');
    assert.equal(outcome.headline, 'Done — 1 file restored and 1 leftover save file deleted.');
    assert.match(outcome.details[0], /Couldn't delete 1 leftover save file \(extra\.sav\)/);
  });

  it('counts the files an exact restore deleted (PAR-H11)', () => {
    const outcome = restoreOutcome(result({ removedFiles: ['C:/s/a.sav', 'C:/s/b.sav'] }));
    assert.equal(outcome.headline, 'Done — 1 file restored and 2 leftover save files deleted.');
  });
});

describe('plainIpcError (PAR-H7)', () => {
  it('drops the channel and the error class', () => {
    assert.equal(
      plainIpcError(
        new Error(
          "Error invoking remote method 'saves:restore': SavesUserError: The game is running right now. Close it, then restore. Nothing was changed.",
        ),
      ),
      'The game is running right now. Close it, then restore. Nothing was changed.',
    );
    assert.equal(
      plainIpcError(new Error("Error invoking remote method 'saves:x': Error: Pick a folder.")),
      'Pick a folder.',
    );
  });
});

const folder = (patch: Partial<CloudFolder>): CloudFolder => ({
  saveKey: '104857',
  machineId: 'm1',
  gameTitle: null,
  bucketName: null,
  machineName: null,
  gameId: null,
  gameDeleted: false,
  backupCount: 2,
  totalBytes: 10,
  unknownCount: 0,
  ...patch,
});

describe('cloud folder labels (AJU-H11, PAR-H11)', () => {
  it('never a bare save key', () => {
    for (const candidate of [
      folder({}),
      folder({ bucketName: 'Saltmarsh Tales' }),
      folder({ machineName: 'SALON' }),
    ]) {
      assert.doesNotMatch(cloudFolderTitle(candidate), /104857/);
      assert.doesNotMatch(cloudFolderDetail(candidate) ?? '', /104857/);
    }
  });

  it('the bucket name when the bucket knows it, otherwise the plain label plus what is known', () => {
    assert.equal(cloudFolderTitle(folder({ bucketName: 'Saltmarsh Tales' })), 'Saltmarsh Tales');
    assert.equal(cloudFolderTitle(folder({})), UNKNOWN_GAME_LABEL);
    assert.equal(cloudFolderDetail(folder({ machineName: 'SALON' })), '2 versions from SALON');
  });

  it('a library game keeps its title', () => {
    assert.equal(cloudFolderTitle(folder({ gameTitle: 'Tidewatch' })), 'Tidewatch');
    assert.equal(
      cloudFolderTitle(folder({ gameTitle: 'Tidewatch', gameDeleted: true })),
      'Tidewatch (deleted)',
    );
    assert.equal(cloudFolderDetail(folder({ gameTitle: 'Tidewatch' })), null);
  });
});
