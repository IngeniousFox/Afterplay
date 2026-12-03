import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  baseNameOf,
  isWineLoader,
  listLinuxProcesses,
  parseBootTime,
  parseCmdline,
  parseEnviron,
  parseStat,
  readLinuxDetails,
  resolveWineProgram,
  winePrefixOf,
  type ProcSource,
} from '../linuxProcesses';

// A made-up /proc. The Proton process is the one measured in afterplay-linux
// on 2026-12-03 (GE-Proton11-16, `proton run ./FalsoProton.exe`).
const PROTON = '/home/jugador/.local/share/Steam/compatibilitytools.d/GE-Proton11-16-x86_64/files';
const COMPAT = '/home/jugador/.local/share/Steam/steamapps/compatdata/900001';

const statLine = (pid: number, name: string, ppid: number, startTicks: number): string => {
  const after = ['S', String(ppid), ...Array<string>(17).fill('0'), String(startTicks), '0'];
  return `${pid} (${name}) ${after.join(' ')}\n`;
};

const nul = (...parts: string[]): Buffer => Buffer.from(`${parts.join('\0')}\0`);

const fakeProc = (
  files: Record<string, Buffer | string>,
  links: Record<string, string>,
  folders: Record<string, string> = {},
): ProcSource => ({
  pids: () =>
    Promise.resolve(
      Array.from(
        new Set(
          Object.keys(files)
            .map((path) => Number(/^\/proc\/(\d+)\//.exec(path)?.[1]))
            .filter((pid) => Number.isSafeInteger(pid)),
        ),
      ),
    ),
  file: (path) => {
    const found = files[path];
    if (found === undefined) return Promise.resolve(null);
    return Promise.resolve(typeof found === 'string' ? Buffer.from(found) : found);
  },
  link: (path) => Promise.resolve(links[path] ?? null),
  realFolder: (path) => Promise.resolve(folders[path] ?? null),
});

const machine = fakeProc(
  {
    '/proc/stat': 'cpu  1 2 3\nbtime 1796288000\nprocesses 9\n',
    // A native game.
    '/proc/400/stat': statLine(400, 'Native Game (x64)', 1, 5000),
    '/proc/400/cmdline': nul('/home/jugador/Juegos/Nativo/nativo.x86_64'),
    // The Windows game under Proton.
    '/proc/11116/stat': statLine(11116, 'FalsoProton.exe', 11058, 123456),
    '/proc/11116/cmdline': nul('./FalsoProton.exe'),
    '/proc/11116/environ': nul('HOME=/home/jugador', `STEAM_COMPAT_DATA_PATH=${COMPAT}`),
    // Proton's own helper, also a Wine program.
    '/proc/11058/stat': statLine(11058, 'steam.exe', 11050, 123400),
    '/proc/11058/cmdline': nul('c:\\windows\\system32\\steam.exe', './FalsoProton.exe'),
    '/proc/11058/environ': nul(`STEAM_COMPAT_DATA_PATH=${COMPAT}`),
    // A kernel thread: no executable, no command line.
    '/proc/2/stat': statLine(2, 'kthreadd', 0, 1),
    '/proc/2/cmdline': Buffer.alloc(0),
  },
  {
    '/proc/400/exe': '/home/jugador/Juegos/Nativo/nativo.x86_64',
    '/proc/11116/exe': `${PROTON}/lib/wine/i386-unix/wine64-preloader`,
    '/proc/11116/cwd': '/home/jugador/Juegos/FalsoProton',
    '/proc/11058/exe': `${PROTON}/lib/wine/x86_64-unix/wine-preloader`,
    '/proc/11058/cwd': '/home/jugador/Juegos/FalsoProton',
  },
  { [`${COMPAT}/pfx/dosdevices/c:`]: `${COMPAT}/pfx/drive_c` },
);

describe('the pieces of /proc', () => {
  it('takes the last part of a path with either slash', () => {
    assert.equal(baseNameOf('C:\\Games\\Some Game\\Game.exe'), 'Game.exe');
    assert.equal(baseNameOf('./Game.exe'), 'Game.exe');
    assert.equal(baseNameOf('Game.exe'), 'Game.exe');
  });

  it("knows Wine's loader by any of its names, and nothing else", () => {
    assert.equal(isWineLoader('/usr/lib/wine/wine64-preloader'), true);
    assert.equal(isWineLoader('/opt/proton/files/bin/wine-preloader'), true);
    assert.equal(isWineLoader('/usr/bin/wine'), true);
    assert.equal(isWineLoader('/usr/bin/wine64 (deleted)'), true);
    assert.equal(isWineLoader('/usr/bin/wineserver'), false);
    assert.equal(isWineLoader('/home/me/Games/winery.x86_64'), false);
  });

  it('splits a command line and keeps an empty argument in the middle', () => {
    assert.deepEqual(parseCmdline(nul('a', '', 'b c')), ['a', '', 'b c']);
    assert.deepEqual(parseCmdline(Buffer.alloc(0)), []);
  });

  it('reads the parent and the start from a name with spaces and parentheses', () => {
    assert.deepEqual(parseStat(statLine(400, 'Native Game (x64)', 7, 5000)), {
      name: 'Native Game (x64)',
      ppid: 7,
      startTicks: 5000,
    });
    assert.equal(parseStat('garbage'), null);
  });

  it('reads when the PC started', () => {
    assert.equal(parseBootTime('cpu 1\nbtime 1796288000\n'), 1796288000000);
    assert.equal(parseBootTime('cpu 1\n'), null);
  });

  it('finds the prefix: WINEPREFIX first, then the Proton folder', () => {
    const environ = parseEnviron(
      nul('A=1', 'WINEPREFIX=/home/me/.wine', `STEAM_COMPAT_DATA_PATH=${COMPAT}`),
    );
    assert.equal(winePrefixOf(environ), '/home/me/.wine');
    assert.equal(
      winePrefixOf(parseEnviron(nul(`STEAM_COMPAT_DATA_PATH=${COMPAT}`))),
      `${COMPAT}/pfx`,
    );
    assert.equal(winePrefixOf(parseEnviron(nul('A=1'))), null);
  });
});

describe('where a Wine program is on disk', () => {
  const realFolder = machine.realFolder;

  it('resolves a program started by a relative path from its folder', async () => {
    assert.equal(
      await resolveWineProgram(
        './Game.exe',
        { cwd: '/home/me/Games/Game', prefix: null },
        realFolder,
      ),
      '/home/me/Games/Game/Game.exe',
    );
  });

  it('maps C: through the prefix and Z: to the root', async () => {
    const where = { cwd: '/', prefix: `${COMPAT}/pfx` };
    assert.equal(
      await resolveWineProgram('C:\\Program Files\\Game\\Game.exe', where, realFolder),
      `${COMPAT}/pfx/drive_c/Program Files/Game/Game.exe`,
    );
    // The prefix has no link for z: here, and Wine's default still holds.
    assert.equal(
      await resolveWineProgram('Z:\\home\\me\\Games\\Game.exe', where, realFolder),
      '/home/me/Games/Game.exe',
    );
  });

  it('does not guess a drive it cannot map', async () => {
    assert.equal(
      await resolveWineProgram('C:\\Game.exe', { cwd: '/', prefix: null }, realFolder),
      null,
    );
    assert.equal(
      await resolveWineProgram('Game.exe', { cwd: null, prefix: null }, realFolder),
      null,
    );
  });
});

describe('the list of processes', () => {
  it('names a Windows game by its .exe and a native one by its file', async () => {
    const listed = await listLinuxProcesses(machine);
    const byPid = new Map(listed.map((entry) => [entry.pid, entry]));
    assert.deepEqual(byPid.get(11116), { pid: 11116, name: 'FalsoProton.exe', ppid: 11058 });
    assert.deepEqual(byPid.get(11058), { pid: 11058, name: 'steam.exe', ppid: 11050 });
    assert.deepEqual(byPid.get(400), { pid: 400, name: 'nativo.x86_64', ppid: 1 });
    assert.deepEqual(byPid.get(2), { pid: 2, name: 'kthreadd', ppid: 0 });
  });
});

describe('the details of the candidates', () => {
  it('gives the game file, the parent and the birth of a Proton game', async () => {
    const details = await readLinuxDetails([11116, 11058, 400, 999], machine);
    assert.deepEqual(details.get(11116), {
      path: '/home/jugador/Juegos/FalsoProton/FalsoProton.exe',
      parentPid: 11058,
      createdAtMs: 1796288000000 + 1234560,
    });
    assert.equal(details.get(11058)?.path, `${COMPAT}/pfx/drive_c/windows/system32/steam.exe`);
    assert.equal(details.get(400)?.path, '/home/jugador/Juegos/Nativo/nativo.x86_64');
    // A pid that is gone is in the map, as null.
    assert.equal(details.has(999), true);
    assert.equal(details.get(999), null);
  });
});
