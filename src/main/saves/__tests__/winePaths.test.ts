import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  expandInPrefix,
  isWindowsPath,
  outsidePrefix,
  prefixOfBackup,
  prefixRedirects,
  prefixToPrefix,
  prefixToWindows,
  tokenizeWinePath,
  wineTemplate,
} from '../winePaths';

const PREFIX = '/home/me/.config/Afterplay/prefixes/game-1';
const USER = `${PREFIX}/drive_c/users/steamuser`;

describe('a save folder inside a prefix', () => {
  it('is stored as the Windows template it stands for', () => {
    assert.equal(
      tokenizeWinePath(`${USER}/AppData/Roaming/Lantern Hollow`),
      '<winAppData>/Lantern Hollow',
    );
    assert.equal(tokenizeWinePath(`${USER}/AppData/Local/Lantern`), '<winLocalAppData>/Lantern');
    assert.equal(
      tokenizeWinePath(`${USER}/AppData/LocalLow/Studio/Lantern`),
      '<winLocalAppDataLow>/Studio/Lantern',
    );
    assert.equal(tokenizeWinePath(`${USER}/Documents/My Games/L`), '<winDocuments>/My Games/L');
    assert.equal(tokenizeWinePath(`${USER}/Saved Games/L`), '<winSavedGames>/L');
    assert.equal(tokenizeWinePath(`${USER}/AppData/Roaming`), '<winAppData>');
  });

  it('falls back to the user folder for anything else under it', () => {
    assert.equal(tokenizeWinePath(`${USER}/Lantern/saves`), '<home>/Lantern/saves');
  });

  it('is left alone outside a user folder of a prefix', () => {
    assert.equal(tokenizeWinePath('/home/me/.local/share/Lantern'), null);
    assert.equal(tokenizeWinePath(`${PREFIX}/drive_c/users/Public/Documents/L`), null);
    assert.equal(tokenizeWinePath(`${PREFIX}/drive_c/Games/Lantern/saves`), null);
  });
});

describe('a stored template handed to the save engine on Linux', () => {
  it('keeps the placeholders the engine resolves by itself', () => {
    assert.equal(wineTemplate('<winAppData>/Lantern'), '<winAppData>/Lantern');
    assert.equal(wineTemplate('<home>/.local/share/Lantern'), '<home>/.local/share/Lantern');
  });

  it('rewrites the one that is only ours', () => {
    assert.equal(wineTemplate('<winSavedGames>/Lantern'), '<home>/Saved Games/Lantern');
  });

  it('has nothing to say about a plain path', () => {
    assert.equal(wineTemplate('/mnt/games/Lantern/saves'), null);
  });
});

describe('a stored template shown to the person', () => {
  it('is the real folder inside the game’s prefix', () => {
    assert.equal(
      expandInPrefix('<winAppData>/Lantern', PREFIX, 'steamuser'),
      `${USER}/AppData/Roaming/Lantern`,
    );
    assert.equal(
      expandInPrefix('<winLocalAppDataLow>/S/L', PREFIX, 'steamuser'),
      `${USER}/AppData/LocalLow/S/L`,
    );
    assert.equal(expandInPrefix('/mnt/games/saves', PREFIX, 'steamuser'), null);
  });
});

describe('a copy made on Windows, restored into a prefix', () => {
  it('sends the user folder to the prefix’s user, then the rest of C: to drive_c', () => {
    assert.deepEqual(prefixRedirects('C:\\Users\\ana', PREFIX, 'steamuser'), [
      { source: 'C:/Users/ana', target: USER },
      { source: 'C:', target: `${PREFIX}/drive_c` },
    ]);
  });

  it('has no place for files of another drive', () => {
    assert.deepEqual(
      outsidePrefix(['C:/Users/ana/AppData/Roaming/L/a.sav', 'D:/Saves/L/b.sav', '/home/me/c.sav']),
      ['D:/Saves/L/b.sav'],
    );
  });

  it('tells a Windows path from a Linux one', () => {
    assert.equal(isWindowsPath('C:/Users/ana'), true);
    assert.equal(isWindowsPath('d:'), true);
    assert.equal(isWindowsPath('/home/me'), false);
  });
});

describe('a copy a Linux PC made of a Windows game', () => {
  const files = [`${USER}/AppData/Roaming/Lantern/a.sav`, `${PREFIX}/drive_c/Games/Lantern/b.sav`];
  const origin = { prefix: PREFIX, user: 'steamuser' };

  it('says which prefix and user its files were under', () => {
    assert.deepEqual(prefixOfBackup(files), origin);
    assert.deepEqual(prefixOfBackup([`${PREFIX}/drive_c/Games/Lantern/b.sav`]), {
      prefix: PREFIX,
      user: null,
    });
    assert.equal(prefixOfBackup(['C:/Users/ana/AppData/Roaming/L/a.sav']), null);
    assert.equal(prefixOfBackup(['/home/me/.local/share/L/a.sav']), null);
  });

  it('lands on Windows in the user folder, and the rest on C:', () => {
    assert.deepEqual(prefixToWindows(origin, 'C:\\Users\\ana'), [
      { source: USER, target: 'C:/Users/ana' },
      { source: `${PREFIX}/drive_c`, target: 'C:' },
    ]);
  });

  it('lands on another Linux PC in that PC’s prefix for the game', () => {
    const other = '/home/you/.config/Afterplay/prefixes/game-1';
    assert.deepEqual(prefixToPrefix(origin, other, 'you'), [
      { source: USER, target: `${other}/drive_c/users/you` },
      { source: `${PREFIX}/drive_c`, target: `${other}/drive_c` },
    ]);
  });

  it('needs moving nowhere on the PC that made it', () => {
    assert.deepEqual(prefixToPrefix(origin, PREFIX, 'steamuser'), []);
  });
});
