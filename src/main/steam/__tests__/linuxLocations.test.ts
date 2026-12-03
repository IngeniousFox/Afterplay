import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { emuBasesFor, emuCandidateFiles, linuxNativeEmuLocations } from '../emu/locations';
import { linuxSteamRoots } from '../localSchema';

// Steam and its emulators on Linux: where they are, never a relative path.

const PREFIX = '/home/jugador/.local/share/Steam/steamapps/compatdata/900001/pfx';
const steamuser = (): string => 'steamuser';

describe('linuxSteamRoots', () => {
  it('the native client first, its links, then the Flatpak one', () => {
    const roots = linuxSteamRoots('/home/jugador');
    assert.equal(roots[0], '/home/jugador/.local/share/Steam');
    assert.ok(roots.includes('/home/jugador/.steam/root'));
    assert.ok(roots.includes('/home/jugador/.steam/steam'));
    assert.ok(roots.includes('/home/jugador/.var/app/com.valvesoftware.Steam/data/Steam'));
    assert.equal(new Set(roots).size, roots.length);
  });

  it('honours XDG_DATA_HOME and tries nothing without a home', () => {
    assert.equal(linuxSteamRoots('/home/j', '/data/j')[0], '/data/j/Steam');
    assert.deepEqual(linuxSteamRoots(''), []);
  });
});

describe("emulator folders inside a Windows game's prefix", () => {
  it("maps %APPDATA% and the rest to the prefix's user", () => {
    const bases = emuBasesFor('linux', PREFIX, steamuser);
    assert.equal(bases?.appData, `${PREFIX}/drive_c/users/steamuser/AppData/Roaming`);
    assert.equal(bases?.localAppData, `${PREFIX}/drive_c/users/steamuser/AppData/Local`);
    assert.equal(bases?.programData, `${PREFIX}/drive_c/ProgramData`);
    assert.equal(bases?.publicDocs, `${PREFIX}/drive_c/users/Public/Documents`);
    assert.equal(bases?.documents, `${PREFIX}/drive_c/users/steamuser/Documents`);
  });

  it('no prefix, a relative one or one without a user: no Windows folders at all', () => {
    assert.equal(emuBasesFor('linux', undefined, steamuser), null);
    assert.equal(emuBasesFor('linux', 'relative/pfx', steamuser), null);
    assert.equal(
      emuBasesFor('linux', PREFIX, () => null),
      null,
    );
  });

  it('every candidate file is absolute, with or without a prefix', () => {
    const withPrefix = emuCandidateFiles(480, '/home/jugador/Juegos/X/Game.exe', {
      platform: 'linux',
      winePrefix: PREFIX,
      userOfPrefix: steamuser,
      linuxNative: [],
    });
    assert.ok(
      withPrefix.some(
        (file) =>
          file.emu === 'Goldberg' &&
          file.filePath ===
            `${PREFIX}/drive_c/users/steamuser/AppData/Roaming/Goldberg SteamEmu Saves/480/achievements.json`,
      ),
    );
    assert.ok(
      withPrefix.some(
        (file) =>
          file.emu === 'EMPRESS' &&
          file.filePath ===
            `${PREFIX}/drive_c/users/Public/Documents/EMPRESS/480/remote/480/achievements.json`,
      ),
    );
    assert.ok(
      withPrefix.some(
        (file) => file.filePath === '/home/jugador/Juegos/X/SteamData/user_stats.ini',
      ),
    );

    const native = emuCandidateFiles(480, 'relative/Game', {
      platform: 'linux',
      winePrefix: undefined,
      linuxNative: linuxNativeEmuLocations('linux', undefined, '/home/jugador'),
    });
    assert.deepEqual(
      native.map((file) => file.filePath),
      [
        '/home/jugador/.local/share/Goldberg SteamEmu Saves/480/achievements.json',
        '/home/jugador/.local/share/GSE Saves/480/achievements.json',
      ],
    );
    for (const file of [...withPrefix, ...native]) {
      assert.ok(file.filePath.startsWith('/'), file.filePath);
    }
  });

  it('the native Goldberg folders exist only on Linux, and only with a home', () => {
    assert.deepEqual(linuxNativeEmuLocations('win32', undefined, '/home/j'), []);
    assert.deepEqual(linuxNativeEmuLocations('linux', undefined, ''), []);
    assert.equal(
      linuxNativeEmuLocations('linux', '/data/j', '/home/j')[0]?.base,
      '/data/j/Goldberg SteamEmu Saves',
    );
  });
});
