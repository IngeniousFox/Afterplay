import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import type { WatchTarget } from '../../db/v2/queries/sessions';
import {
  expandShortPath,
  isSameExecutable,
  isShortExeName,
  makeFileIdentity,
  matchCandidates,
  normalizeExePath,
  normalizeExePathFor,
  onePerProcess,
  type FileIdentity,
} from '../processMatch';
import { parseCimOutput, parseJournalTime, parseResumeTimes } from '../processPaths';

// La Fase 2 del barrido (processMatch.ts) sin procesos ni disco: la identidad
// de fichero y el candado de la Fase 2b son de mentira, así que aquí se prueba
// la REGLA. El ciclo entero, con el disco de verdad, está en watcher.test.ts.

const target = (exePath: string, key = 'game:1'): WatchTarget => ({
  key,
  kind: 'game',
  refId: key.slice('game:'.length),
  title: key,
  exeName: exePath.split('\\').at(-1)?.toLowerCase() ?? '',
  exePath: exePath.toLowerCase(),
});

// Un disco de mentira: cada ruta (normalizada) apunta a un fichero.
const fakeDisk = (files: Record<string, string>): FileIdentity => {
  const byPath = new Map(
    Object.entries(files).map(([path, id]) => [normalizeExePath(path), id] as const),
  );
  return (path) => byPath.get(normalizeExePath(path)) ?? null;
};

const neverBusy = (): boolean => false;

// EMU-H3: the same process seen as a game and as an emulator (the same .exe
// registered as both) is the game's only — never two sessions for one pid.
describe('onePerProcess', () => {
  const exe = 'C:\\Juegos\\Tidewatch\\Tidewatch.exe';
  const emu: WatchTarget = { ...target(exe, 'emu:9'), kind: 'emulator', refId: '9' };

  it('a game and an emulator on the same pid: the game keeps it', () => {
    for (const order of [
      [
        ['emu:9', { pid: 9496, target: emu }],
        ['game:1', { pid: 9496, target: target(exe) }],
      ],
      [
        ['game:1', { pid: 9496, target: target(exe) }],
        ['emu:9', { pid: 9496, target: emu }],
      ],
    ] as const) {
      const kept = onePerProcess(new Map(order));
      assert.deepEqual([...kept.keys()], ['game:1']);
    }
  });

  it('different pids are untouched', () => {
    const kept = onePerProcess(
      new Map([
        ['game:1', { pid: 1, target: target(exe) }],
        ['emu:9', { pid: 2, target: emu }],
      ]),
    );
    assert.deepEqual([...kept.keys()].sort(), ['emu:9', 'game:1']);
  });
});

describe('normalizeExePath', () => {
  it('iguala barras, mayusculas, "." y ".." y separadores repetidos', () => {
    assert.equal(
      normalizeExePath('C:/Juegos//Lantern Hollow/./bin/../LanternHollow.EXE'),
      'c:\\juegos\\lantern hollow\\lanternhollow.exe',
    );
  });

  it('quita el prefijo de ruta larga, tambien el de red', () => {
    assert.equal(normalizeExePath('\\\\?\\C:\\Juegos\\a.exe'), 'c:\\juegos\\a.exe');
    assert.equal(normalizeExePath('\\??\\C:\\Juegos\\a.exe'), 'c:\\juegos\\a.exe');
    assert.equal(normalizeExePath('\\\\?\\UNC\\nas\\juegos\\a.exe'), '\\\\nas\\juegos\\a.exe');
  });

  it('conserva acentos y kanji, en minusculas', () => {
    assert.equal(normalizeExePath('E:\\ÑANDÚ ゲーム\\Juego.exe'), 'e:\\ñandú ゲーム\\juego.exe');
  });
});

describe('Linux paths (posix style)', () => {
  it('normalizes "." and ".." and repeated or trailing slashes, keeping the case', () => {
    assert.equal(
      normalizeExePathFor('/home/Me//Juegos/./Nativo/../Nativo/Game.x86_64/', 'posix'),
      '/home/Me/Juegos/Nativo/Game.x86_64',
    );
    assert.equal(normalizeExePathFor('/', 'posix'), '/');
  });

  it('another case is another file; the same file through a link matches by identity', () => {
    const disk: FileIdentity = (path) =>
      ({
        '/opt/Game/Game.x86_64': 'dev:1',
        '/home/me/Game': 'dev:1',
        '/opt/Game/game.x86_64': 'dev:2',
      })[path] ?? null;
    assert.equal(
      isSameExecutable('/opt/Game/./Game.x86_64', '/opt/Game/Game.x86_64', disk, 'posix'),
      true,
    );
    assert.equal(
      isSameExecutable('/opt/Game/game.x86_64', '/opt/Game/Game.x86_64', disk, 'posix'),
      false,
    );
    assert.equal(isSameExecutable('/home/me/Game', '/opt/Game/Game.x86_64', disk, 'posix'), true);
    // The Windows style, as always, ignores the case.
    assert.equal(
      isSameExecutable('/opt/Game/game.x86_64', '/opt/Game/Game.x86_64', () => null, 'windows'),
      true,
    );
  });
});

describe('the last wake in the Linux journal', () => {
  it('takes the time of the last line', () => {
    assert.equal(
      parseJournalTime(
        "1764800000.123456 pc systemd-sleep[1234]: System returned from sleep operation 'suspend'.\n",
      ),
      1764800000123,
    );
    assert.equal(parseJournalTime(''), null);
    assert.equal(parseJournalTime('-- No entries --\n'), null);
  });
});

describe('isSameExecutable', () => {
  it('la misma ruta escrita de otra forma casa sin tocar el disco', () => {
    let asked = false;
    const disk: FileIdentity = () => {
      asked = true;
      return null;
    };
    assert.equal(isSameExecutable('c:/games/x/GAME.exe', 'C:\\Games\\X\\game.exe', disk), true);
    assert.equal(asked, false);
  });

  it('una unidad subst o un nombre 8.3 casan por identidad del fichero', () => {
    const disk = fakeDisk({
      'C:\\Juegos\\Lantern Hollow\\LanternHollow.exe': 'vol1:42',
      'Z:\\Lantern Hollow\\LanternHollow.exe': 'vol1:42',
      'C:\\Juegos\\LANTER~1\\LANTER~1.EXE': 'vol1:42',
    });
    const configured = 'c:\\juegos\\lantern hollow\\lanternhollow.exe';
    assert.equal(isSameExecutable('Z:\\Lantern Hollow\\LanternHollow.exe', configured, disk), true);
    assert.equal(isSameExecutable('C:\\Juegos\\LANTER~1\\LANTER~1.EXE', configured, disk), true);
  });

  it('el mismo nombre en otra carpeta es otro fichero', () => {
    const disk = fakeDisk({ 'C:\\A\\game.exe': 'vol1:1', 'C:\\B\\game.exe': 'vol1:2' });
    assert.equal(isSameExecutable('C:\\B\\game.exe', 'c:\\a\\game.exe', disk), false);
  });

  it('si no se sabe que fichero es ninguno de los dos, no casa', () => {
    assert.equal(
      isSameExecutable('Z:\\x\\game.exe', 'c:\\a\\game.exe', () => null),
      false,
    );
  });
});

describe('makeFileIdentity', () => {
  it('pregunta al disco una sola vez por fichero en el mismo barrido', () => {
    const asked: string[] = [];
    const identity = makeFileIdentity((path) => {
      asked.push(path);
      return 'id';
    });
    identity('C:\\A\\game.exe');
    identity('c:/a/GAME.exe');
    assert.deepEqual(asked, ['C:\\A\\game.exe']);
  });
});

describe('matchCandidates', () => {
  const lantern = target('C:\\Juegos\\Lantern Hollow\\LanternHollow.exe');

  it('con la ruta legible decide ella sola: la Fase 2b ni se mira', () => {
    let busyAsked = false;
    const running = matchCandidates(
      [{ pid: 10, target: lantern }],
      new Map([[10, 'D:\\Otros\\LanternHollow.exe']]),
      {
        fileIdentity: () => null,
        isExecutableBusy: () => {
          busyAsked = true;
          return true;
        },
      },
    );
    assert.equal(running.size, 0);
    assert.equal(busyAsked, false);
  });

  it('con la ruta ilegible cae a la Fase 2b, y solo cuenta si el fichero esta en uso', () => {
    const candidates = [{ pid: 11, target: lantern }];
    const paths = new Map<number, string | null>([[11, null]]);
    assert.equal(
      matchCandidates(candidates, paths, { fileIdentity: () => null, isExecutableBusy: neverBusy })
        .size,
      0,
    );
    const running = matchCandidates(candidates, paths, {
      fileIdentity: () => null,
      isExecutableBusy: (path) => path === lantern.exePath,
    });
    assert.deepEqual(running.get('game:1'), { pid: 11, target: lantern });
  });

  it('un pid que falta en la respuesta cuenta como ruta ilegible', () => {
    const running = matchCandidates([{ pid: 12, target: lantern }], new Map(), {
      fileIdentity: () => null,
      isExecutableBusy: () => true,
    });
    assert.equal(running.get('game:1')?.pid, 12);
  });

  it('entre gemelos se queda con el que es: el primero que casa', () => {
    const twinTarget = target('C:\\Juegos\\Dos iguales A\\game.exe');
    const candidates = [
      { pid: 20, target: twinTarget },
      { pid: 21, target: twinTarget },
      { pid: 22, target: twinTarget },
    ];
    const paths = new Map<number, string | null>([
      [20, 'C:\\Juegos\\Dos iguales B\\game.exe'],
      [21, 'C:\\Juegos\\Dos iguales A\\game.exe'],
      [22, 'C:\\Juegos\\Dos iguales A\\game.exe'],
    ]);
    const running = matchCandidates(candidates, paths, {
      fileIdentity: () => null,
      isExecutableBusy: neverBusy,
    });
    assert.equal(running.get('game:1')?.pid, 21);
  });

  it('un mismo proceso puede ser dos objetivos si apuntan al mismo fichero', () => {
    const a = target('C:\\Emu\\retroarch.exe', 'game:a');
    const b = target('C:\\Emu\\retroarch.exe', 'game:b');
    const running = matchCandidates(
      [
        { pid: 30, target: a },
        { pid: 30, target: b },
      ],
      new Map([[30, 'C:\\Emu\\RetroArch.exe']]),
      { fileIdentity: () => null, isExecutableBusy: neverBusy },
    );
    assert.deepEqual([...running.keys()].sort(), ['game:a', 'game:b']);
  });
});

describe('parseCimOutput (la salida de Get-CimInstance)', () => {
  it('lee ruta, padre y nacimiento, con BOM y salto de linea, y da null a lo que no vino', () => {
    const details = parseCimOutput(
      '\uFEFF[{"pid":1,"ppid":40,"created":1796131619322,"path":"C:\\\\Juegos\\\\Ñandú ゲーム\\\\a.exe"},{"pid":2,"ppid":0,"created":null,"path":null}]\r\n',
      [1, 2, 3],
    );
    assert.deepEqual(
      [...details],
      [
        [1, { path: 'C:\\Juegos\\Ñandú ゲーム\\a.exe', parentPid: 40, createdAtMs: 1796131619322 }],
        // Vino, pero sin ruta legible (anti-cheat) ni padre: no es lo mismo
        // que no venir.
        [2, { path: null, parentPid: null, createdAtMs: null }],
        [3, null],
      ],
    );
  });

  it('acepta un objeto suelto, filas sin padre ni nacimiento y la salida vacia', () => {
    assert.deepEqual(parseCimOutput('{"pid":5,"path":"C:\\\\x.exe"}', [5]).get(5), {
      path: 'C:\\x.exe',
      parentPid: null,
      createdAtMs: null,
    });
    assert.deepEqual([...parseCimOutput('', [5])], [[5, null]]);
  });

  it('ignora pids que no se pidieron', () => {
    assert.deepEqual([...parseCimOutput('[{"pid":9,"path":"C:\\\\x.exe"}]', [5])], [[5, null]]);
  });
});

describe('parseResumeTimes (ultimo arranque y despertar de Windows)', () => {
  it('lee los dos, o null si no vinieron', () => {
    assert.deepEqual(parseResumeTimes('\uFEFF{"boot":1796023606795,"wake":null}\r\n'), {
      bootMs: 1796023606795,
      wakeMs: null,
    });
    assert.deepEqual(parseResumeTimes(''), { bootMs: null, wakeMs: null });
  });
});

// H-012: los nombres cortos 8.3. La regla del nombre es pura; la ruta larga la
// da el disco de verdad, y solo se puede probar si este genera nombres 8.3.
describe('nombres cortos 8.3', () => {
  it('reconoce un nombre corto por la tilde y los digitos antes de la extension', () => {
    assert.equal(isShortExeName('lanter~1.exe'), true);
    assert.equal(isShortExeName('HEARTH~12.EXE'), true);
    assert.equal(isShortExeName('lanternhollow.exe'), false);
    assert.equal(isShortExeName('juego~beta.exe'), false);
    assert.equal(isShortExeName('~1.exe.bak'), false);
  });

  it('expande una ruta corta a la larga y deja las demas tal cual', (context) => {
    // La carpeta temporal puede venir ya con un tramo corto (en GitHub,
    // C:\Users\RUNNER~1): la ruta real la da larga, la que se espera de vuelta.
    const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'afterplay-watcher-test-')));
    try {
      const dir = join(root, 'Lantern Hollow');
      mkdirSync(dir);
      const longExe = join(dir, 'LanternHollow.exe');
      writeFileSync(longExe, '');
      const shortExe = join(root, 'LANTER~1', 'LANTER~1.EXE');
      assert.equal(expandShortPath(longExe), longExe);
      assert.equal(expandShortPath('C:\\No\\Existe~1\\x.exe'), 'C:\\No\\Existe~1\\x.exe');
      if (!existsSync(shortExe)) {
        context.skip('este disco no genera nombres 8.3');
        return;
      }
      assert.equal(normalizeExePath(expandShortPath(shortExe)), normalizeExePath(longExe));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
