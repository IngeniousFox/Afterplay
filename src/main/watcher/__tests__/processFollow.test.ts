import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import type { WatchTarget } from '../../db/v2/queries/sessions';
import { ProcessTracker, type ListedProcess } from '../processFollow';
import { normalizeExePath } from '../processMatch';
import type { ProcessDetails, ProcessDetailsMap } from '../processPaths';

// EL BARRIDO DEL TRACKER con el sistema de mentira entero: la lista de
// procesos, la consulta de sus datos, la identidad de los ficheros y la ruta
// larga de un nombre corto 8.3. Lo que el ciclo del watcher (watcher.test.ts)
// no puede imitar sin un disco con nombres cortos de verdad.

type FakeProcess = ListedProcess & { path: string | null; createdAtMs: number | null };

let processes: FakeProcess[] = [];
const queries: number[][] = [];

// Ruta (normalizada) -> fichero. Lo que no está aquí no existe.
const files = new Map<string, string>();
// Ruta corta (normalizada) -> larga, como la daría Windows.
const longNames = new Map<string, string>();

const listed = (): ListedProcess[] => processes.map(({ pid, name, ppid }) => ({ pid, name, ppid }));

const makeTracker = (folderExes: Map<string, Map<string, string[]>>): ProcessTracker =>
  new ProcessTracker({
    readDetails: async (pids): Promise<ProcessDetailsMap> => {
      queries.push([...pids]);
      return new Map(
        pids.map((pid): [number, ProcessDetails | null] => {
          const proc = processes.find((candidate) => candidate.pid === pid);
          return [
            pid,
            proc
              ? { path: proc.path, parentPid: proc.ppid || null, createdAtMs: proc.createdAtMs }
              : null,
          ];
        }),
      );
    },
    folderIndex: { get: (folder) => folderExes.get(folder) ?? null, touch: () => {} },
    fileIdentity: () => (path) => files.get(normalizeExePath(path)) ?? null,
    isExecutableBusy: () => false,
    longPath: (path) => longNames.get(normalizeExePath(path)) ?? path,
  });

const gameTarget = (exePath: string): WatchTarget => ({
  key: 'game:1',
  kind: 'game',
  refId: '1',
  title: 'Juego',
  exeName: exePath.slice(exePath.lastIndexOf('\\') + 1).toLowerCase(),
  exePath: exePath.toLowerCase(),
  installDirectory: null,
});

beforeEach(() => {
  processes = [];
  queries.length = 0;
  files.clear();
  longNames.clear();
});

describe('nombres cortos 8.3 (H-012)', () => {
  const DIR = 'C:\\Juegos\\Lantern Hollow';
  const SHORT_DIR = 'C:\\Juegos\\LANTER~1';
  const EXE = `${DIR}\\LanternHollow.exe`;
  const SHORT_EXE = `${SHORT_DIR}\\LANTER~1.EXE`;

  beforeEach(() => {
    files.set(normalizeExePath(EXE), 'lantern');
    files.set(normalizeExePath(SHORT_EXE), 'lantern');
    longNames.set(normalizeExePath(SHORT_EXE), EXE);
  });

  it('el .exe vinculado listado con su nombre corto cuenta como el juego', async () => {
    const tracker = makeTracker(new Map());
    const target = gameTarget(EXE);
    processes.push({ pid: 10, name: 'LANTER~1.EXE', ppid: 0, path: SHORT_EXE, createdAtMs: 500 });

    const running = await tracker.scan([target], listed());

    assert.equal(running.get(target.key)?.pid, 10);
    assert.equal(running.get(target.key)?.startedAtMs, 500);
    // Y sigue contando sin volver a consultarlo.
    const again = await tracker.scan([target], listed());
    assert.equal(again.get(target.key)?.pid, 10);
    assert.deepEqual(queries, [[10]]);
  });

  it('uno con nombre corto que es otro fichero: una consulta y ninguna mas', async () => {
    const tracker = makeTracker(new Map());
    const target = gameTarget(EXE);
    files.set('c:\\otros\\progra~1.exe', 'otro');
    processes.push({
      pid: 20,
      name: 'PROGRA~1.EXE',
      ppid: 0,
      path: 'C:\\Otros\\PROGRA~1.EXE',
      createdAtMs: 1,
    });

    for (let i = 0; i < 3; i += 1) {
      assert.equal((await tracker.scan([target], listed())).size, 0);
    }
    assert.deepEqual(queries, [[20]]);
  });

  it('sin nombres cortos ni coincidencias no se consulta nada', async () => {
    const tracker = makeTracker(new Map());
    processes.push({ pid: 30, name: 'explorer.exe', ppid: 0, path: null, createdAtMs: 1 });

    await tracker.scan([gameTarget(EXE)], listed());

    assert.deepEqual(queries, []);
  });

  it('lo que el lanzador abre desde la carpeta, listado con nombre corto, cuenta', async () => {
    const launcher = `${DIR}\\Launcher.exe`;
    const child = `${DIR}\\bin\\HearthlineLento.exe`;
    const shortChild = `${SHORT_DIR}\\bin\\HEARTH~1.EXE`;
    longNames.set(normalizeExePath(shortChild), child);
    const tracker = makeTracker(
      new Map([
        [
          normalizeExePath(DIR),
          new Map([
            ['launcher.exe', [normalizeExePath(launcher)]],
            ['hearthlinelento.exe', [normalizeExePath(child)]],
          ]),
        ],
      ]),
    );
    const target = gameTarget(launcher);
    // El lanzador ya no está; su hijo corre con el nombre corto.
    processes.push({ pid: 41, name: 'HEARTH~1.EXE', ppid: 40, path: shortChild, createdAtMs: 9 });

    const running = await tracker.scan([target], listed());

    assert.equal(running.get(target.key)?.pid, 41);
  });

  it('uno con nombre corto fuera de la carpeta no cuenta como seguidor, y no se vuelve a consultar', async () => {
    const launcher = `${DIR}\\Launcher.exe`;
    const tracker = makeTracker(
      new Map([[normalizeExePath(DIR), new Map([['launcher.exe', [normalizeExePath(launcher)]]])]]),
    );
    const target = gameTarget(launcher);
    processes.push({
      pid: 51,
      name: 'OTRO~1.EXE',
      ppid: 50,
      path: 'C:\\Otros\\OTRO~1.EXE',
      createdAtMs: 9,
    });

    for (let i = 0; i < 3; i += 1) {
      assert.equal((await tracker.scan([target], listed())).size, 0);
    }
    assert.deepEqual(queries, [[51]]);
  });
});

describe('Linux: paths with their case, scripts, exec and Wine children', () => {
  const DIR = '/home/jugador/Juegos/Nativo Falso';
  const SCRIPT = `${DIR}/start.sh`;
  const GAME = `${DIR}/bin/Game.x86_64`;
  // The library keeps the path in lower case; the disk does not.
  const onDisk = new Map([[SCRIPT.toLowerCase(), SCRIPT]]);
  const linuxFiles = new Map([
    [SCRIPT, 'script'],
    [GAME, 'game'],
    [`${DIR}/bin/game.x86_64`, 'another file'],
  ]);

  const makeLinuxTracker = (
    folderExes: Map<string, Map<string, string[]>>,
    ownPid?: number,
  ): ProcessTracker =>
    new ProcessTracker({
      ownPid,
      readDetails: async (pids): Promise<ProcessDetailsMap> => {
        queries.push([...pids]);
        return new Map(
          pids.map((pid): [number, ProcessDetails | null] => {
            const proc = processes.find((candidate) => candidate.pid === pid);
            return [
              pid,
              proc
                ? { path: proc.path, parentPid: proc.ppid || null, createdAtMs: proc.createdAtMs }
                : null,
            ];
          }),
        );
      },
      folderIndex: { get: (folder) => folderExes.get(folder) ?? null, touch: () => {} },
      fileIdentity: () => (path) => linuxFiles.get(path) ?? null,
      isExecutableBusy: () => false,
      longPath: (path) => path,
      pathStyle: 'posix',
      diskPath: (path) => onDisk.get(path) ?? path,
    });

  const linuxTarget: WatchTarget = {
    key: 'game:1',
    kind: 'game',
    refId: '1',
    title: 'Nativo Falso',
    exeName: 'start.sh',
    exePath: SCRIPT.toLowerCase(),
    installDirectory: null,
  };
  const folder = new Map([
    [
      DIR,
      new Map([
        ['start.sh', [SCRIPT]],
        ['game.x86_64', [GAME, `${DIR}/bin/game.x86_64`]],
        ['launcher.exe', [`${DIR}/Launcher.exe`]],
        ['game.exe', [`${DIR}/bin/Game.exe`]],
      ]),
    ],
  ]);

  it('the folder is the real one, read with its case', async () => {
    const asked: string[] = [];
    const tracker = makeLinuxTracker(new Map());
    const spy = new ProcessTracker({
      readDetails: async () => new Map(),
      folderIndex: {
        get: (dir) => {
          asked.push(dir);
          return null;
        },
        touch: () => {},
      },
      fileIdentity: () => () => null,
      isExecutableBusy: () => false,
      longPath: (path) => path,
      pathStyle: 'posix',
      diskPath: (path) => onDisk.get(path) ?? path,
    });
    await spy.scan([linuxTarget], []);
    assert.deepEqual(asked, [DIR]);
    // And the linked script, given in lower case, is matched with its real path.
    processes.push({ pid: 100, name: 'start.sh', ppid: 50, path: SCRIPT, createdAtMs: 1000 });
    assert.equal((await tracker.scan([linuxTarget], listed())).get('game:1')?.pid, 100);
  });

  it('two files that differ only in case are two files', async () => {
    const target = { ...linuxTarget, exeName: 'game.x86_64', exePath: GAME };
    const tracker = makeLinuxTracker(new Map());
    processes.push({
      pid: 110,
      name: 'game.x86_64',
      ppid: 50,
      path: `${DIR}/bin/game.x86_64`,
      createdAtMs: 1000,
    });
    assert.equal((await tracker.scan([target], listed())).size, 0);
  });

  it('a script that runs the game: the game, child of the script, counts', async () => {
    const tracker = makeLinuxTracker(folder);
    processes.push({ pid: 50, name: 'bash', ppid: 0, path: '/usr/bin/bash', createdAtMs: 1 });
    processes.push({ pid: 100, name: 'start.sh', ppid: 50, path: SCRIPT, createdAtMs: 1000 });
    await tracker.scan([linuxTarget], listed());
    processes.push({ pid: 101, name: 'Game.x86_64', ppid: 100, path: GAME, createdAtMs: 1010 });
    const running = await tracker.scan([linuxTarget], listed());
    assert.equal(running.get('game:1')?.pid, 100);
    // The script ends first and the game is adopted by systemd --user (0).
    processes = processes.filter((proc) => proc.pid !== 100);
    processes[processes.length - 1] = { ...processes[processes.length - 1]!, ppid: 0 };
    assert.equal((await tracker.scan([linuxTarget], listed())).get('game:1')?.pid, 101);
  });

  it('a script that ends with `exec ./Game`: the same process, under its new name, counts', async () => {
    const tracker = makeLinuxTracker(folder);
    processes.push({ pid: 50, name: 'bash', ppid: 0, path: '/usr/bin/bash', createdAtMs: 1 });
    processes.push({ pid: 100, name: 'start.sh', ppid: 50, path: SCRIPT, createdAtMs: 1000 });
    assert.equal((await tracker.scan([linuxTarget], listed())).get('game:1')?.pid, 100);
    // exec: same pid, same birth, the terminal's shell still alive as parent.
    processes[1] = { pid: 100, name: 'Game.x86_64', ppid: 50, path: GAME, createdAtMs: 1000 };
    const running = await tracker.scan([linuxTarget], listed());
    assert.equal(running.get('game:1')?.pid, 100);
    assert.equal(running.get('game:1')?.processCreatedAtMs, 1000);
  });

  it('Play + `exec`: the script was never seen, but its parent is Afterplay, so it counts', async () => {
    const AFTERPLAY = 7;
    processes.push({
      pid: AFTERPLAY,
      name: 'afterplay',
      ppid: 0,
      path: '/opt/Afterplay/afterplay',
      createdAtMs: 1,
    });
    // By the first scan the script is already the game.
    processes.push({
      pid: 140,
      name: 'Game.x86_64',
      ppid: AFTERPLAY,
      path: GAME,
      createdAtMs: 1000,
    });
    const running = await makeLinuxTracker(folder, AFTERPLAY).scan([linuxTarget], listed());
    assert.equal(running.get('game:1')?.pid, 140);
    assert.equal(running.get('game:1')?.startedAtMs, 1000);
    // Without the rule (Windows, or not said) a living parent is a stranger.
    assert.equal((await makeLinuxTracker(folder).scan([linuxTarget], listed())).size, 0);
  });

  it("a child of Afterplay outside the game's folder is not the game", async () => {
    const AFTERPLAY = 7;
    processes.push({
      pid: AFTERPLAY,
      name: 'afterplay',
      ppid: 0,
      path: '/opt/Afterplay/afterplay',
      createdAtMs: 1,
    });
    processes.push({
      pid: 150,
      name: 'Game.x86_64',
      ppid: AFTERPLAY,
      path: '/home/jugador/Otros/Game.x86_64',
      createdAtMs: 1000,
    });
    assert.equal((await makeLinuxTracker(folder, AFTERPLAY).scan([linuxTarget], listed())).size, 0);
  });

  it('something else from the folder started by a living stranger does not count', async () => {
    const tracker = makeLinuxTracker(folder);
    processes.push({ pid: 50, name: 'bash', ppid: 0, path: '/usr/bin/bash', createdAtMs: 1 });
    processes.push({ pid: 120, name: 'Game.x86_64', ppid: 50, path: GAME, createdAtMs: 1000 });
    assert.equal((await tracker.scan([linuxTarget], listed())).size, 0);
  });

  it('under Wine, the game a launcher started (reported without a parent) counts', async () => {
    const launcher: WatchTarget = {
      ...linuxTarget,
      exeName: 'launcher.exe',
      exePath: `${DIR}/Launcher.exe`,
    };
    linuxFiles.set(`${DIR}/Launcher.exe`, 'launcher');
    const tracker = makeLinuxTracker(folder);
    processes.push({
      pid: 130,
      name: 'Launcher.exe',
      ppid: 0,
      path: `${DIR}/Launcher.exe`,
      createdAtMs: 1000,
    });
    assert.equal((await tracker.scan([launcher], listed())).get('game:1')?.pid, 130);
    processes = [
      { pid: 131, name: 'Game.exe', ppid: 0, path: `${DIR}/bin/Game.exe`, createdAtMs: 1100 },
    ];
    assert.equal((await tracker.scan([launcher], listed())).get('game:1')?.pid, 131);
  });
});

describe('visto en la lista y desaparecido sin leer su ruta (V9-1, V10-1)', () => {
  const EXE = 'C:\\Juegos\\Cinder\\CinderOak.exe';

  it('apunta la última lista que lo traía y la primera que ya no', async () => {
    const tracker = makeTracker(new Map());
    const target = gameTarget(EXE);
    // Listado, pero la consulta ya no lo encuentra (sin ruta legible).
    processes.push({ pid: 31, name: 'CinderOak.exe', ppid: 0, path: null, createdAtMs: null });
    await tracker.scan([target], listed(), 1_000);
    assert.deepEqual(tracker.takeVanished(), []);
    // Sigue en la lista de los 1,5 s.
    await tracker.scan([target], listed(), 1_500);
    // Sale a los 2,05 s; el vistazo siguiente se aplazó hasta los 3,2 s.
    processes = [];
    await tracker.scan([target], listed(), 3_200);
    assert.deepEqual(tracker.takeVanished(), [
      { key: 'game:1', lastListedAtMs: 1_500, goneAtMs: 3_200 },
    ]);
  });
});
