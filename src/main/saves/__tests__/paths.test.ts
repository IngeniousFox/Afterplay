import assert from 'node:assert/strict';
import { after, before, describe, it, mock } from 'node:test';

// PAR-H9: restore destinations that must be refused, the same way the root of
// a drive, Windows and Afterplay's own folder already are. Invented paths.

mock.module('electron', {
  namedExports: {
    app: {
      getPath: () => 'C:/Users/ana/AppData/Roaming/Afterplay',
      getAppPath: () => 'C:/Users/ana/AppData/Local/Programs/Afterplay/resources/app.asar',
    },
  },
});

type Paths = typeof import('../paths');
let paths: Paths;

before(async () => {
  paths = await import('../paths');
});
after(() => mock.reset());

describe('longPathName (PAR-H11)', () => {
  it('leaves a path without a short alias untouched', () => {
    assert.equal(paths.longPathName('D:/Juegos/Partidas'), 'D:/Juegos/Partidas');
  });

  it('keeps an alias it cannot resolve as it came', () => {
    assert.equal(paths.longPathName('Z:/NOEXIS~1/x'), 'Z:/NOEXIS~1/x');
  });
});

describe('forbiddenTargetReason', () => {
  // The Windows rules, whatever system runs the test (Linux has its own:
  // pathsLinuxGuard.test.ts).
  const onWindows = (target: string): string | null => paths.forbiddenTargetReason(target, 'win32');

  it('refuses Program Files on any drive, not only C:', () => {
    for (const target of [
      'C:\\Program Files\\x',
      'G:\\Program Files\\x',
      'g:/program files (x86)/juego',
      'D:/Program Files',
    ]) {
      assert.equal(onWindows(target), "You can't restore into Windows system folders.", target);
    }
  });

  it('refuses network folders, admin shares included', () => {
    for (const target of [
      '\\\\localhost\\c$\\Prueba\\unc',
      '\\\\nas\\partidas',
      '//nas/partidas',
    ]) {
      assert.match(onWindows(target) ?? '', /network folder/, target);
    }
  });

  it('a long-path prefix does not hide a protected folder', () => {
    assert.equal(
      onWindows('\\\\?\\G:\\Program Files\\x'),
      "You can't restore into Windows system folders.",
    );
  });

  it('keeps the existing rules', () => {
    assert.match(onWindows('D:') ?? '', /root of a drive/);
    assert.match(onWindows('C:/Windows/System32') ?? '', /system folders/);
    assert.match(
      onWindows('C:/Users/ana/AppData/Roaming/Afterplay/x') ?? '',
      /Afterplay's own folder/,
    );
  });

  it('allows ordinary folders, including ones whose name only starts like Program Files', () => {
    for (const target of ['D:/Juegos/Partidas', 'G:/Program Files Backup/x', 'C:/Prueba/otra']) {
      assert.equal(onWindows(target), null, target);
    }
  });
});

describe('deriveLocations', () => {
  it('keeps a Windows location as it always was', () => {
    assert.deepEqual(
      paths.deriveLocations(['D:/Juegos/Lantern/saves/a.sav', 'D:/Juegos/Lantern/saves/b.sav']),
      ['D:/Juegos/Lantern/saves'],
    );
  });

  it('keeps the leading slash of a Linux one', () => {
    const folder =
      '/home/me/.config/Afterplay/prefixes/g/drive_c/users/steamuser/AppData/Roaming/L';
    assert.deepEqual(paths.deriveLocations([`${folder}/a.sav`, `${folder}/b.sav`]), [folder]);
  });
});
