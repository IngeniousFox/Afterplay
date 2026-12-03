import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import {
  BackgroundFolderIndex,
  DEFAULT_SCAN_LIMITS,
  gameFolderOf,
  isHelperExeName,
  mayBeNativeProgram,
  scanFolderExes,
  type FolderExes,
} from '../gameFolders';
import { normalizeExePath, normalizeExePathFor } from '../processMatch';

// La carpeta de un juego y el índice de sus .exe (H-003). La decisión de qué
// procesos cuentan está en watcher.test.ts; aquí, de dónde salen los nombres.

describe('gameFolderOf: que carpeta es la del juego', () => {
  it('por defecto, la del .exe vinculado, normalizada', () => {
    assert.equal(
      gameFolderOf('C:\\Juegos\\Brassline\\Launcher.exe', null),
      'c:\\juegos\\brassline',
    );
  });

  it('la de instalacion si contiene al .exe y queda como mucho dos niveles por encima', () => {
    assert.equal(
      gameFolderOf('C:\\Juegos\\Brassline\\launcher\\x64\\Launcher.exe', 'C:\\Juegos\\Brassline\\'),
      'c:\\juegos\\brassline',
    );
    // Tres niveles: ya no es la carpeta de un juego.
    assert.equal(
      gameFolderOf('C:\\Juegos\\Brassline\\a\\b\\c\\Launcher.exe', 'C:\\Juegos\\Brassline'),
      'c:\\juegos\\brassline\\a\\b\\c',
    );
  });

  it('una de instalacion que no contiene al .exe, o que es una raiz, no se usa', () => {
    assert.equal(
      gameFolderOf('C:\\Juegos\\Brassline\\Launcher.exe', 'D:\\Otra'),
      'c:\\juegos\\brassline',
    );
    assert.equal(gameFolderOf('C:\\Juegos\\Launcher.exe', 'C:\\'), 'c:\\juegos');
  });

  it('una de instalacion que contiene el .exe de OTRO juego no se usa', () => {
    assert.equal(
      gameFolderOf('C:\\Juegos\\Brassline\\Launcher.exe', 'C:\\Juegos', [
        'c:\\juegos\\tidewatch\\tidewatch.exe',
      ]),
      'c:\\juegos\\brassline',
    );
  });

  it('un .exe en la raiz de una unidad no sigue a nadie', () => {
    assert.equal(gameFolderOf('C:\\Launcher.exe', null), null);
  });
});

describe('gameFolderOf on Linux: with its case and forward slashes', () => {
  it('the folder of the program, or the install folder above it', () => {
    assert.equal(
      gameFolderOf('/home/jugador/Juegos/Nativo Falso/start.sh', null, [], 'posix'),
      '/home/jugador/Juegos/Nativo Falso',
    );
    assert.equal(
      gameFolderOf(
        '/home/jugador/Juegos/Nativo Falso/bin/x64/Game.x86_64',
        '/home/jugador/Juegos/Nativo Falso/',
        [],
        'posix',
      ),
      '/home/jugador/Juegos/Nativo Falso',
    );
    // Another case is another folder on Linux: not the install folder.
    assert.equal(
      gameFolderOf(
        '/home/jugador/Juegos/Nativo Falso/bin/Game.x86_64',
        '/home/jugador/juegos/nativo falso',
        [],
        'posix',
      ),
      '/home/jugador/Juegos/Nativo Falso/bin',
    );
    assert.equal(gameFolderOf('/Game.x86_64', null, [], 'posix'), null);
    assert.equal(
      gameFolderOf(
        '/home/jugador/Juegos/A/a.sh',
        '/home/jugador/Juegos',
        ['/home/jugador/Juegos/B/b'],
        'posix',
      ),
      '/home/jugador/Juegos/A',
    );
  });

  it('a native program is a name without extension or with one Linux games use', () => {
    for (const name of ['Game.x86_64', 'game', 'start.sh', 'Game.AppImage', 'run.bin']) {
      assert.equal(mayBeNativeProgram(name), true, name);
    }
    for (const name of ['UnityPlayer.so', 'level1.pak', 'readme.txt', 'data.unity3d']) {
      assert.equal(mayBeNativeProgram(name), false, name);
    }
  });
});

describe('isHelperExeName', () => {
  it('fuera los gestores de fallos, desinstaladores e instaladores de requisitos', () => {
    for (const name of [
      'unitycrashhandler64.exe',
      'crashpad_handler.exe',
      'unins000.exe',
      'vc_redist.x64.exe',
      'dxsetup.exe',
      'ueprereqsetup_x64.exe',
    ]) {
      assert.equal(isHelperExeName(name), true, name);
    }
    assert.equal(isHelperExeName('brassline-win64.exe'), false);
  });
});

describe('scanFolderExes: los .exe de la carpeta, con topes', () => {
  let root: string;

  before(() => {
    root = mkdtempSync(join(tmpdir(), 'afterplay-watcher-test-'));
    mkdirSync(join(root, 'bin', 'win64', 'deep', 'deeper', 'deepest'), { recursive: true });
    writeFileSync(join(root, 'Launcher.exe'), '');
    writeFileSync(join(root, 'readme.txt'), '');
    writeFileSync(join(root, 'unins000.exe'), '');
    writeFileSync(join(root, 'bin', 'Game-Win64.exe'), '');
    writeFileSync(join(root, 'bin', 'win64', 'Game-Win64.exe'), '');
    writeFileSync(join(root, 'bin', 'win64', 'deep', 'deeper', 'deepest', 'Hidden.exe'), '');
  });

  after(() => rmSync(root, { recursive: true, force: true }));

  it('apunta cada nombre con todas sus rutas, sin ayudantes ni lo que no es .exe', async () => {
    const exes = await scanFolderExes(root);
    assert.deepEqual([...exes.keys()].sort(), ['game-win64.exe', 'launcher.exe']);
    assert.deepEqual(
      exes.get('game-win64.exe'),
      [join(root, 'bin', 'Game-Win64.exe'), join(root, 'bin', 'win64', 'Game-Win64.exe')].map(
        normalizeExePath,
      ),
    );
  });

  it('no baja mas de los niveles pedidos', async () => {
    const shallow = await scanFolderExes(root, {
      maxDepth: 1,
      maxDirectories: 100,
      maxExecutables: 100,
    });
    assert.deepEqual(shallow.get('game-win64.exe'), [
      normalizeExePath(join(root, 'bin', 'Game-Win64.exe')),
    ]);
    assert.equal(shallow.has('hidden.exe'), false);
  });

  it('para al tocar el tope de carpetas o de .exe', async () => {
    const oneDir = await scanFolderExes(root, {
      maxDepth: 10,
      maxDirectories: 1,
      maxExecutables: 100,
    });
    assert.deepEqual([...oneDir.keys()], ['launcher.exe']);
    const oneExe = await scanFolderExes(root, {
      maxDepth: 10,
      maxDirectories: 100,
      maxExecutables: 1,
    });
    assert.equal([...oneExe.values()].flat().length, 1);
  });

  it('una carpeta que no existe da un indice vacio, sin lanzar', async () => {
    assert.equal((await scanFolderExes(join(root, 'no-existe'))).size, 0);
  });

  it('on Linux, also the native programs (asked only for names that can be one)', async () => {
    writeFileSync(join(root, 'bin', 'Game.x86_64'), '');
    writeFileSync(join(root, 'start.sh'), '');
    writeFileSync(join(root, 'notes'), '');
    writeFileSync(join(root, 'bin', 'UnityPlayer.so'), '');
    const asked: string[] = [];
    const exes = await scanFolderExes(root, DEFAULT_SCAN_LIMITS, {
      style: 'posix',
      isNativeProgram: async (path) => {
        asked.push(path.slice(path.lastIndexOf('/') + 1));
        return !path.endsWith('notes');
      },
    });
    assert.deepEqual([...exes.keys()].sort(), [
      'game-win64.exe',
      'game.x86_64',
      'launcher.exe',
      'start.sh',
    ]);
    // Paths keep their case and use forward slashes below the folder.
    assert.deepEqual(exes.get('game.x86_64'), [`${normalizePosix(root)}/bin/Game.x86_64`]);
    assert.deepEqual(asked.sort(), ['Game.x86_64', 'notes', 'start.sh']);
  });
});

// The temp folder of this host as the posix style writes it (on Windows its
// backslashes stay: to posix they are just characters of a name).
const normalizePosix = (path: string): string => normalizeExePathFor(path, 'posix');

describe('BackgroundFolderIndex', () => {
  it('no espera a leer: la primera vez da null y lee en segundo plano, una carpeta cada vez', async () => {
    let now = 0;
    const reads: string[] = [];
    let running = 0;
    let maxRunning = 0;
    const index = new BackgroundFolderIndex(
      async (folder): Promise<FolderExes> => {
        running += 1;
        maxRunning = Math.max(maxRunning, running);
        reads.push(folder);
        await new Promise((resolve) => setTimeout(resolve, 1));
        running -= 1;
        return new Map([['a.exe', [`${folder}\\a.exe`]]]);
      },
      () => now,
    );

    assert.equal(index.get('c:\\a'), null);
    assert.equal(index.get('c:\\b'), null);
    assert.equal(index.get('c:\\a'), null, 'ya se esta leyendo: no se repite');
    await index.idle();
    assert.deepEqual(reads, ['c:\\a', 'c:\\b']);
    assert.equal(maxRunning, 1);
    assert.deepEqual(index.get('c:\\a')?.get('a.exe'), ['c:\\a\\a.exe']);

    // Vale media hora; touch la relee si tiene más de un minuto.
    now = 30_000;
    index.touch('c:\\a');
    index.get('c:\\a');
    await index.idle();
    assert.equal(reads.length, 2);
    now = 61_000;
    index.touch('c:\\a');
    await index.idle();
    assert.equal(reads.length, 3);
    now = 61_000 + 31 * 60_000;
    assert.ok(index.get('c:\\b'), 'mientras relee sigue dando la lectura vieja');
    await index.idle();
    assert.equal(reads.length, 4);
  });
});
