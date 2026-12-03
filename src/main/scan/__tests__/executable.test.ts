import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { guessExecutables, isNativeProgram, mayBeNativeProgramName } from '../executable';

// Which programs a game folder proposes (scan/executable.ts): .exe on Windows,
// and on Linux also native programs (Linux port). Invented folders and files.
//   npx tsx --test src/main/scan/__tests__/executable.test.ts

const ELF = Buffer.from([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1, 0]);
const SCRIPT = Buffer.from('#!/bin/sh\nexec ./game.x86_64 "$@"\n');
const MZ = Buffer.from([0x4d, 0x5a, 0x90, 0]);

describe('mayBeNativeProgramName', () => {
  it('never on Windows', () => {
    for (const name of ['Celeste', 'Game.x86_64', 'start.sh']) {
      assert.equal(mayBeNativeProgramName(name, 'win32'), false, name);
    }
  });

  it('on Linux: no extension or a program extension, never a library or an .exe', () => {
    for (const name of [
      'Celeste',
      'Game.x86_64',
      'Game.x86',
      'start.sh',
      'Game.AppImage',
      'run.bin',
    ]) {
      assert.equal(mayBeNativeProgramName(name, 'linux'), true, name);
    }
    for (const name of [
      'UnityPlayer.so',
      'libsteam_api.so.6',
      'Game.exe',
      'data.pak',
      'x.dll',
      '.hidden.cfg',
    ]) {
      assert.equal(mayBeNativeProgramName(name, 'linux'), false, name);
    }
  });
});

describe('isNativeProgram', () => {
  it('needs an executable bit and an ELF or #! start', () => {
    assert.equal(isNativeProgram(0o755, ELF), true);
    assert.equal(isNativeProgram(0o700, SCRIPT), true);
    assert.equal(isNativeProgram(0o644, ELF), false, 'no executable bit');
    // An NTFS drive mounted with every file executable: data is still data.
    assert.equal(isNativeProgram(0o777, Buffer.from('LICENSE text')), false);
    assert.equal(isNativeProgram(0o777, MZ), false);
    assert.equal(isNativeProgram(0o777, Buffer.alloc(0)), false);
  });
});

describe('guessExecutables', () => {
  let root = '';
  let game = '';

  before(() => {
    root = mkdtempSync(join(tmpdir(), 'afterplay-test-'));
    game = join(root, 'Bomber Crew');
    mkdirSync(join(game, 'Linux'), { recursive: true });
    const file = (relPath: string, content: Buffer, mode = 0o644): void => {
      writeFileSync(join(game, relPath), content);
      chmodSync(join(game, relPath), mode);
    };
    file('BomberCrew.exe', Buffer.concat([MZ, Buffer.alloc(200_000)]));
    file('unins000.exe', Buffer.concat([MZ, Buffer.alloc(50_000)]));
    file('UnityCrashHandler64.exe', Buffer.concat([MZ, Buffer.alloc(50_000)]));
    file('Launcher.exe', Buffer.concat([MZ, Buffer.alloc(2_000)]));
    file('Linux/BomberCrew.x86_64', Buffer.concat([ELF, Buffer.alloc(100_000)]), 0o755);
    file('Linux/start.sh', SCRIPT, 0o755);
    file('Linux/UnityPlayer.so', Buffer.concat([ELF, Buffer.alloc(100_000)]), 0o755);
    file('Linux/chrome_crashpad_handler', Buffer.concat([ELF, Buffer.alloc(100_000)]), 0o755);
    file('Linux/README', Buffer.from('read me'), 0o755);
  });
  after(() => rmSync(root, { recursive: true, force: true }));

  it('Windows: only .exe, ranked as always', async () => {
    assert.deepEqual(await guessExecutables(game, 'Bomber Crew', 'win32'), [
      join(game, 'BomberCrew.exe'),
      join(game, 'Launcher.exe'),
    ]);
  });

  // Executable bits only exist on a POSIX file system.
  it(
    'Linux: native programs too, and the .exe for Proton',
    { skip: process.platform === 'win32' },
    async () => {
      // Same name and close in size: the native build goes first (+5), the
      // .exe stays right behind it. Crash handler, .so and README never show.
      assert.deepEqual(await guessExecutables(game, 'Bomber Crew', 'linux'), [
        join(game, 'Linux', 'BomberCrew.x86_64'),
        join(game, 'BomberCrew.exe'),
        join(game, 'Launcher.exe'),
        join(game, 'Linux', 'start.sh'),
      ]);
    },
  );
});
