import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  baseNameOf,
  isScriptInterpreter,
  isWineLoader,
  listLinuxProcesses,
  parseBootTime,
  parseCmdline,
  parseEnviron,
  parseStat,
  readLinuxDetails,
  reportedParent,
  resolveWineProgram,
  scriptArgument,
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
    // Wine programs and orphans (parent pid 1) are reported without a parent.
    assert.deepEqual(byPid.get(11116), { pid: 11116, name: 'FalsoProton.exe', ppid: 0 });
    assert.deepEqual(byPid.get(11058), { pid: 11058, name: 'steam.exe', ppid: 0 });
    assert.deepEqual(byPid.get(400), { pid: 400, name: 'nativo.x86_64', ppid: 0 });
    assert.deepEqual(byPid.get(2), { pid: 2, name: 'kthreadd', ppid: 0 });
  });
});

describe('the details of the candidates', () => {
  it('gives the game file, the parent and the birth of a Proton game', async () => {
    const details = await readLinuxDetails([11116, 11058, 400, 999], machine);
    assert.deepEqual(details.get(11116), {
      path: '/home/jugador/Juegos/FalsoProton/FalsoProton.exe',
      // Wine starts every program with a double fork: no parent to believe.
      parentPid: null,
      createdAtMs: 1796288000000 + 1234560,
    });
    assert.equal(details.get(11058)?.path, `${COMPAT}/pfx/drive_c/windows/system32/steam.exe`);
    assert.equal(details.get(400)?.path, '/home/jugador/Juegos/Nativo/nativo.x86_64');
    // A pid that is gone is in the map, as null.
    assert.equal(details.has(999), true);
    assert.equal(details.get(999), null);
  });
});

describe('scripts and parents', () => {
  const GAME = '/home/jugador/Juegos/Nativo Falso';
  // A desktop: the user's service manager (systemd --user), a terminal's
  // shell, a launch script that changed folder, its game, a Python script, an
  // interactive shell and `sh -c`.
  const desktop = fakeProc(
    {
      '/proc/stat': 'btime 1796288000\n',
      '/proc/900/stat': statLine(900, 'systemd', 1, 100),
      '/proc/901/stat': statLine(901, 'bash', 900, 200),
      '/proc/901/cmdline': nul('bash'),
      '/proc/910/stat': statLine(910, 'start.sh', 901, 300),
      '/proc/910/cmdline': nul('/bin/bash', './Juegos/Nativo Falso/start.sh', '--fullscreen'),
      '/proc/911/stat': statLine(911, 'Game.x86_64', 910, 310),
      '/proc/912/stat': statLine(912, 'Game.x86_64', 900, 320),
      '/proc/920/stat': statLine(920, 'python3', 901, 400),
      '/proc/920/cmdline': nul('python3', '-u', 'run_game.py'),
      '/proc/930/stat': statLine(930, 'sh', 901, 500),
      '/proc/930/cmdline': nul('sh', '-c', 'echo hi'),
    },
    {
      '/proc/900/exe': '/usr/lib/systemd/systemd',
      '/proc/901/exe': '/usr/bin/bash',
      '/proc/910/exe': '/usr/bin/bash',
      // The script did `cd "$(dirname "$0")"`: its folder no longer explains
      // the relative path it was started with, but bash keeps it open.
      '/proc/910/cwd': GAME,
      '/proc/910/fd/0': '/dev/null',
      '/proc/910/fd/255': `${GAME}/start.sh`,
      '/proc/911/exe': `${GAME}/Game.x86_64`,
      '/proc/912/exe': `${GAME}/Game.x86_64`,
      '/proc/920/exe': '/usr/bin/python3.12',
      '/proc/920/cwd': '/home/jugador/Juegos/Py',
      '/proc/930/exe': '/usr/bin/dash',
    },
  );
  const withFds: ProcSource = {
    ...desktop,
    entries: (path) => Promise.resolve(path === '/proc/910/fd' ? ['0', '255'] : null),
  };

  it('knows the interpreters and the script they run', () => {
    assert.equal(isScriptInterpreter('/usr/bin/bash'), true);
    assert.equal(isScriptInterpreter('/usr/bin/dash'), true);
    assert.equal(isScriptInterpreter('/usr/bin/python3.12'), true);
    assert.equal(isScriptInterpreter('/home/me/Games/bashful'), false);
    assert.equal(scriptArgument(['bash', './start.sh', '-x']), './start.sh');
    assert.equal(scriptArgument(['/bin/sh', '-e', 'run.sh']), 'run.sh');
    assert.equal(scriptArgument(['bash', '--norc', '--', '-weird.sh']), '-weird.sh');
    assert.equal(scriptArgument(['bash']), null);
    assert.equal(scriptArgument(['sh', '-c', 'echo hi']), null);
    assert.equal(scriptArgument(['bash', '-lc', 'game']), null);
    assert.equal(scriptArgument(['python3', '-m', 'http.server']), null);
    assert.equal(scriptArgument(['bash', '-']), null);
  });

  it('reports no parent for Wine programs and for orphans adopted by a reaper', () => {
    assert.equal(reportedParent(910, false, 'bash'), 910);
    assert.equal(reportedParent(910, true, 'bash'), 0);
    assert.equal(reportedParent(1, false, 'systemd'), 0);
    assert.equal(reportedParent(900, false, 'systemd'), 0);
  });

  it('names a running script after itself, and keeps the parents that are real', async () => {
    const listed = new Map((await listLinuxProcesses(withFds)).map((entry) => [entry.pid, entry]));
    assert.deepEqual(listed.get(910), { pid: 910, name: 'start.sh', ppid: 901 });
    assert.deepEqual(listed.get(911), { pid: 911, name: 'Game.x86_64', ppid: 910 });
    // Its launcher left and systemd --user adopted it: an orphan, as on Windows.
    assert.deepEqual(listed.get(912), { pid: 912, name: 'Game.x86_64', ppid: 0 });
    assert.equal(listed.get(920)?.name, 'run_game.py');
    assert.equal(listed.get(901)?.name, 'bash');
    assert.equal(listed.get(930)?.name, 'dash');
  });

  it("finds the script's file through the interpreter's open files, else its folder", async () => {
    const details = await readLinuxDetails([910, 911, 912, 920], withFds);
    assert.deepEqual(details.get(910), {
      path: `${GAME}/start.sh`,
      parentPid: 901,
      createdAtMs: 1796288000000 + 3000,
    });
    assert.equal(details.get(911)?.parentPid, 910);
    assert.equal(details.get(912)?.parentPid, null);
    assert.equal(details.get(920)?.path, '/home/jugador/Juegos/Py/run_game.py');
    // Without the open files, the folder it runs in is all there is.
    const blind = await readLinuxDetails([910], desktop);
    assert.equal(blind.get(910)?.path, `${GAME}/Juegos/Nativo Falso/start.sh`);
  });
});
