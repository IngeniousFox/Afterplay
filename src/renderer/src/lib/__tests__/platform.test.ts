import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  appPlatform,
  executablePlaceholder,
  installFolderPlaceholder,
  openInFileManagerLabel,
  programFileWord,
  startAtLoginLabel,
} from '../platform';

// The interface words that depend on the OS (Linux port). Windows keeps its
// wording exactly; Linux never names Windows, Explorer or a C: drive.
//   npx tsx --test src/renderer/src/lib/__tests__/platform.test.ts

describe('platform words', () => {
  it('without the preload bridge, Windows is assumed', () => {
    assert.equal(appPlatform(), 'win32');
  });

  it('Windows: the wording as it always was', () => {
    assert.equal(startAtLoginLabel('win32'), 'Start with Windows');
    assert.equal(executablePlaceholder('win32'), 'C:\\Games\\…\\game.exe');
    assert.equal(installFolderPlaceholder('win32'), 'C:\\Games\\…');
    assert.equal(openInFileManagerLabel('win32'), 'Open in Explorer');
    assert.equal(programFileWord('win32'), '.exe');
  });

  it('Linux: no Windows, Explorer, drive letter or .exe', () => {
    const words = [
      startAtLoginLabel('linux'),
      executablePlaceholder('linux'),
      installFolderPlaceholder('linux'),
      openInFileManagerLabel('linux'),
      programFileWord('linux'),
    ];
    for (const word of words) assert.doesNotMatch(word, /Windows|Explorer|C:|\.exe/, word);
    assert.equal(programFileWord('linux'), 'executable');
  });
});
