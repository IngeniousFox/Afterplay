import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  QUIT_ARG,
  QUIT_FOR_UPDATE_ARG,
  quitRequestIn,
  settleSessionsForQuit,
  type QuitSessionsWatcher,
} from './quitRequest';

const watcherSpy = (): QuitSessionsWatcher & { calls: string[] } => {
  const calls: string[] = [];
  return {
    calls,
    stop: () => calls.push('stop'),
    closeAllForQuit: () => {
      calls.push('close');
      return 1;
    },
  };
};

describe('quit requests from the installer (INS-H3)', () => {
  it('reads the installer and uninstaller arguments among Chromium switches', () => {
    const exe = 'C:\\Users\\x\\AppData\\Local\\Programs\\Afterplay\\Afterplay.exe';
    assert.equal(
      quitRequestIn([exe, '--allow-file-access-from-files', QUIT_FOR_UPDATE_ARG]),
      'quit-for-update',
    );
    assert.equal(quitRequestIn([exe, QUIT_ARG]), 'quit');
    assert.equal(quitRequestIn([exe]), null);
    assert.equal(quitRequestIn([exe, '--bigpicture']), null);
    // A plain «--quit» is not ours: only the prefixed names count.
    assert.equal(quitRequestIn([exe, '--quit']), null);
  });

  it('an update leaves sessions open for the next start to adopt', () => {
    const watcher = watcherSpy();
    settleSessionsForQuit(true, watcher, new Date());
    assert.deepEqual(watcher.calls, ['stop']);
  });

  it('uninstalling (or Quit) closes them now', () => {
    const watcher = watcherSpy();
    settleSessionsForQuit(false, watcher, new Date());
    assert.deepEqual(watcher.calls, ['close']);
  });

  it('without a watcher there is nothing to settle', () => {
    assert.doesNotThrow(() => settleSessionsForQuit(true, null, new Date()));
  });
});
