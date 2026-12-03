import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { expandInPrefix, tokenizeWinePath, wineTemplate } from '../winePaths';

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
