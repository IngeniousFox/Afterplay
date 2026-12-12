import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  findProtons,
  findSteamAppId,
  isWindowsProgram,
  planWindowsLaunch,
  prefixFromFolder,
  prefixHolding,
  readAppManifest,
  savePrefixOf,
  steamLibraryOf,
  steamRunUrl,
  withLaunchOptions,
} from '../linuxLaunch';
import { parseLaunchOptions } from '../../../shared/linuxLaunch';

const OWN = '/home/me/.config/Afterplay/prefixes/game-1';
const STEAM = '/home/me/.local/share/Steam';
const LOOSE = '/home/me/Games/Lantern Hollow/Lantern.exe';
const INSIDE = `${STEAM}/steamapps/compatdata/900001/pfx/drive_c/Program Files/Lantern/Lantern.exe`;

describe('what counts as a Windows game', () => {
  it('goes by the extension, in any case', () => {
    assert.equal(isWindowsProgram('/games/Game.EXE'), true);
    assert.equal(isWindowsProgram('/games/setup.msi'), true);
    assert.equal(isWindowsProgram('/games/game.x86_64'), false);
    assert.equal(isWindowsProgram('/games/exe/game'), false);
  });
});

describe('the prefix a game already lives in', () => {
  it('is the folder that holds its drive_c', () => {
    assert.equal(prefixHolding(INSIDE), `${STEAM}/steamapps/compatdata/900001/pfx`);
    assert.equal(prefixHolding('/home/me/.wine/drive_c/Games/a.exe'), '/home/me/.wine');
  });

  it('is nothing for a game kept in an ordinary folder', () => {
    assert.equal(prefixHolding(LOOSE), null);
  });
});

describe('the prefix a game’s saves are in', () => {
  const onDisk =
    (...folders: string[]) =>
    (path: string): boolean =>
      folders.includes(path);

  it('is the one its .exe lives in', () => {
    const held = `${STEAM}/steamapps/compatdata/900001/pfx`;
    assert.equal(savePrefixOf(INSIDE, OWN, onDisk(`${held}/drive_c`)), held);
  });

  it('is the one Afterplay gave it, a level down when Proton made it', () => {
    assert.equal(savePrefixOf(LOOSE, OWN, onDisk(`${OWN}/drive_c`)), OWN);
    assert.equal(savePrefixOf(LOOSE, OWN, onDisk(`${OWN}/pfx/drive_c`)), `${OWN}/pfx`);
    // umu leaves a `pfx` link back to the folder: the folder itself wins.
    assert.equal(savePrefixOf(LOOSE, OWN, onDisk(`${OWN}/pfx/drive_c`, `${OWN}/drive_c`)), OWN);
  });

  it('is nothing before the first Play, or for a native game', () => {
    assert.equal(savePrefixOf(LOOSE, OWN, onDisk()), null);
    assert.equal(savePrefixOf('/games/native.x86_64', OWN, onDisk(`${OWN}/drive_c`)), null);
  });
});

describe('a game Steam installed', () => {
  const LIBRARY = `${STEAM}/steamapps`;
  const GAME = `${LIBRARY}/common/Lantern Hollow/bin/Lantern.exe`;
  const MANIFEST = [
    '"AppState"',
    '{',
    '\t"appid"\t\t"900001"',
    '\t"name"\t\t"Lantern Hollow"',
    '\t"installdir"\t\t"Lantern Hollow"',
    '}',
  ].join('\n');
  const records = {
    list: (): string[] => [
      'appmanifest_900001.acf',
      'appmanifest_900002.acf',
      'libraryfolders.vdf',
    ],
    read: (file: string): string =>
      file.endsWith('900001.acf') ? MANIFEST : MANIFEST.replace(/Lantern Hollow"$/m, 'Other"'),
  };

  it('is told by where it lives', () => {
    assert.deepEqual(steamLibraryOf(GAME), { steamapps: LIBRARY, installDir: 'Lantern Hollow' });
    assert.equal(steamLibraryOf(LOOSE), null);
    assert.equal(steamLibraryOf(INSIDE), null);
  });

  it('gets its app id from Steam’s own record of that folder', () => {
    assert.deepEqual(readAppManifest(MANIFEST), { appId: '900001', installDir: 'Lantern Hollow' });
    assert.equal(readAppManifest('"AppState" { }'), null);
    const game = { steamapps: LIBRARY, installDir: 'Lantern Hollow' };
    assert.equal(findSteamAppId(game, records.list, records.read), '900001');
    assert.equal(
      findSteamAppId({ ...game, installDir: 'Unknown' }, records.list, records.read),
      null,
    );
    assert.equal(
      findSteamAppId(game, () => {
        throw new Error('no such folder');
      }),
      null,
    );
  });

  it('is started by asking Steam', () => {
    assert.equal(steamRunUrl('900001'), 'steam://rungameid/900001');
  });

  it('keeps its saves in the prefix Steam gave it, once Steam has made it', () => {
    const prefix = `${LIBRARY}/compatdata/900001/pfx`;
    const idOf = (): string => '900001';
    assert.equal(
      savePrefixOf(GAME, OWN, (path) => path === `${prefix}/drive_c`, idOf),
      prefix,
    );
    // Never played through Steam yet: no prefix, and never Afterplay's own.
    assert.equal(
      savePrefixOf(GAME, OWN, (path) => path === `${OWN}/drive_c`, idOf),
      null,
    );
  });
});

describe('how a Windows game is started', () => {
  it('with umu: the game’s own prefix, the Proton found and the neutral id', () => {
    const plan = planWindowsLaunch(
      LOOSE,
      { kind: 'umu', command: '/usr/bin/umu-run', proton: '/protons/GE-Proton11-16' },
      OWN,
      STEAM,
    );
    assert.deepEqual(plan, {
      command: '/usr/bin/umu-run',
      args: [LOOSE],
      cwd: '/home/me/Games/Lantern Hollow',
      env: { WINEPREFIX: OWN, GAMEID: 'umu-default', PROTONPATH: '/protons/GE-Proton11-16' },
    });
  });

  it('with umu and no Proton on disk, lets umu bring its own', () => {
    const plan = planWindowsLaunch(
      LOOSE,
      { kind: 'umu', command: 'umu-run', proton: null },
      OWN,
      STEAM,
    );
    assert.equal('PROTONPATH' in plan.env, false);
  });

  it('with Proton alone: its script through python, and the data folder it expects', () => {
    const plan = planWindowsLaunch(
      LOOSE,
      { kind: 'proton', proton: '/protons/Proton 10.0' },
      OWN,
      STEAM,
    );
    assert.deepEqual(plan, {
      command: 'python3',
      args: ['/protons/Proton 10.0/proton', 'run', LOOSE],
      cwd: '/home/me/Games/Lantern Hollow',
      env: { STEAM_COMPAT_DATA_PATH: OWN, STEAM_COMPAT_CLIENT_INSTALL_PATH: STEAM },
    });
  });

  it('a game installed inside a Proton prefix runs in that prefix', () => {
    const plan = planWindowsLaunch(INSIDE, { kind: 'proton', proton: '/protons/p' }, OWN, STEAM);
    assert.equal(plan.env.STEAM_COMPAT_DATA_PATH, `${STEAM}/steamapps/compatdata/900001`);
  });

  it('with Wine: the prefix the game lives in, or its own', () => {
    const wine = { kind: 'wine', command: '/usr/bin/wine' } as const;
    assert.equal(planWindowsLaunch(LOOSE, wine, OWN, STEAM).env.WINEPREFIX, OWN);
    assert.equal(
      planWindowsLaunch('/home/me/.wine/drive_c/Games/a.exe', wine, OWN, STEAM).env.WINEPREFIX,
      '/home/me/.wine',
    );
  });
});

describe('the Protons of a PC', () => {
  it('lists the ones that really are a Proton, newest first, added ones before Steam’s', () => {
    const home = mkdtempSync(join(tmpdir(), 'afterplay-test-protons-'));
    try {
      const steam = join(home, '.local', 'share', 'Steam');
      const make = (folder: string, withScript = true): void => {
        mkdirSync(folder, { recursive: true });
        if (withScript) writeFileSync(join(folder, 'proton'), '');
      };
      make(join(steam, 'compatibilitytools.d', 'GE-Proton9-27'));
      make(join(steam, 'compatibilitytools.d', 'GE-Proton11-16'));
      make(join(steam, 'compatibilitytools.d', 'not-a-proton'), false);
      make(join(steam, 'steamapps', 'common', 'Proton 10.0'));
      make(join(steam, 'steamapps', 'common', 'Some Game'));
      const names = findProtons(home.replace(/\\/g, '/')).map((path) => path.split('/').pop());
      assert.deepEqual(names, ['GE-Proton11-16', 'GE-Proton9-27', 'Proton 10.0']);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });
});

describe('what the person chose for a game', () => {
  const GE = `${STEAM}/compatibilitytools.d/Proton-GE`;
  const COMPAT = `${STEAM}/steamapps/compatdata/4250197903`;

  it('the prefix chosen wins over the game’s own, for Play and for the saves', () => {
    const plan = planWindowsLaunch(
      LOOSE,
      { kind: 'proton', proton: GE },
      OWN,
      STEAM,
      `${COMPAT}/pfx`,
    );
    assert.equal(plan.env.STEAM_COMPAT_DATA_PATH, COMPAT);
    const exists = (path: string): boolean =>
      [`${COMPAT}/pfx/drive_c`, `${OWN}/pfx/drive_c`].includes(path);
    assert.equal(
      savePrefixOf(LOOSE, OWN, exists, () => null, `${COMPAT}/pfx`),
      `${COMPAT}/pfx`,
    );
  });

  it('a folder stands for the prefix it holds or is inside of', () => {
    const exists = (path: string): boolean => path === `${COMPAT}/pfx/drive_c`;
    assert.equal(prefixFromFolder(`${COMPAT}/`, exists), `${COMPAT}/pfx`);
    assert.equal(prefixFromFolder(`${COMPAT}/pfx/drive_c/users/a/Saves`, exists), `${COMPAT}/pfx`);
    assert.equal(prefixFromFolder(`${COMPAT}/pfx/drive_c`, exists), `${COMPAT}/pfx`);
    assert.equal(prefixFromFolder('/home/me/new', exists), '/home/me/new');
  });

  it('launch options go around the command Afterplay starts', () => {
    const parsed = parseLaunchOptions(
      'PROTON_LOG=1 WINEDLLOVERRIDES="dxgi=n,b" gamemoderun %command% -name "Ana B"',
    );
    assert.ok(parsed.ok);
    const plan = withLaunchOptions(
      planWindowsLaunch(LOOSE, { kind: 'proton', proton: GE }, OWN, STEAM),
      parsed.options,
    );
    assert.equal(plan.command, 'gamemoderun');
    assert.deepEqual(plan.args, ['python3', `${GE}/proton`, 'run', LOOSE, '-name', 'Ana B']);
    assert.equal(plan.env.PROTON_LOG, '1');
    assert.equal(plan.env.WINEDLLOVERRIDES, 'dxgi=n,b');
    assert.equal(plan.env.STEAM_COMPAT_DATA_PATH, OWN);
  });

  it('without %command% they are the game’s arguments, as in Steam', () => {
    assert.deepEqual(parseLaunchOptions('DXVK_HUD=fps -windowed A=b'), {
      ok: true,
      options: { env: { DXVK_HUD: 'fps' }, wrapper: [], args: ['-windowed', 'A=b'] },
    });
    assert.deepEqual(parseLaunchOptions('  '), {
      ok: true,
      options: { env: {}, wrapper: [], args: [] },
    });
  });

  it('an open quote or a repeated %command% is said, not guessed', () => {
    assert.equal(parseLaunchOptions('-name "Ana').ok, false);
    assert.equal(parseLaunchOptions('%command% %command%').ok, false);
  });
});
