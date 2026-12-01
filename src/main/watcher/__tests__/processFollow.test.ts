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
