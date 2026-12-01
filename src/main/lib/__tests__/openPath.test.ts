import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it, mock } from 'node:test';

// QUÉ BLINDA: Play no deja el botón en «Launching…» para siempre (HOM-H6). Un
// .exe vacío o que no es un programa no se abre (Windows sacaría su propio
// cuadro y shell.openPath no respondería hasta cerrarlo); si Windows no
// responde a tiempo se deja de esperar con un mensaje llano; un programa de
// verdad se abre como siempre y un error de Windows llega tal cual.
//
// QUÉ ES REAL Y QUÉ ES DOBLE: ficheros reales en una carpeta temporal y el
// módulo de verdad. Doblado: electron (no hay shell aquí) y, por llamada, la
// función que abre (`openPath`), para contar si se llamó y cuánto tarda.

mock.module('electron', {
  namedExports: { shell: { openPath: async (): Promise<string> => 'no shell in tests' } },
});

type OpenPathModule = typeof import('../openPath');
let launchProgram: OpenPathModule['launchProgram'];
let LAUNCH_TOO_SLOW = '';
let NOT_A_PROGRAM = '';

let dir = '';
const file = (name: string, bytes: Buffer | string): string => {
  const path = join(dir, name);
  writeFileSync(path, bytes);
  return path;
};

describe('launchProgram', () => {
  before(async () => {
    ({ launchProgram, LAUNCH_TOO_SLOW, NOT_A_PROGRAM } = await import('../openPath'));
    dir = mkdtempSync(join(tmpdir(), 'afterplay-launch-'));
  });
  after(() => rmSync(dir, { recursive: true, force: true }));

  it('un .exe de 0 bytes no se abre: lo dice sin esperar a Windows', async () => {
    let calls = 0;
    const result = await launchProgram(file('Empty.exe', ''), {
      openPath: async () => {
        calls += 1;
        return '';
      },
    });
    assert.deepEqual(result, { ok: false, reason: 'error', message: NOT_A_PROGRAM });
    assert.equal(calls, 0);
  });

  it('un .exe que no empieza por MZ tampoco', async () => {
    const result = await launchProgram(file('Text.exe', 'hello'), { openPath: async () => '' });
    assert.deepEqual(result, { ok: false, reason: 'error', message: NOT_A_PROGRAM });
  });

  it('un programa se abre, y un error de Windows llega tal cual', async () => {
    const program = file('Game.exe', Buffer.from([0x4d, 0x5a, 0x90, 0x00]));
    const opened: string[] = [];
    assert.deepEqual(
      await launchProgram(program, {
        openPath: async (target) => {
          opened.push(target);
          return '';
        },
      }),
      { ok: true },
    );
    assert.deepEqual(opened, [program]);
    assert.deepEqual(await launchProgram(program, { openPath: async () => 'Access is denied.' }), {
      ok: false,
      reason: 'error',
      message: 'Access is denied.',
    });
  });

  it('si Windows no responde a tiempo, se deja de esperar', async () => {
    const program = file('Slow.exe', Buffer.from([0x4d, 0x5a]));
    const started = Date.now();
    const result = await launchProgram(program, {
      openPath: () => new Promise<string>(() => {}),
      timeoutMs: 30,
    });
    assert.deepEqual(result, { ok: false, reason: 'error', message: LAUNCH_TOO_SLOW });
    assert.ok(Date.now() - started < 2_000);
  });

  it('lo que no es .exe lo decide Windows; lo que no existe, «missing»', async () => {
    const shortcut = file('Game.lnk', '');
    assert.deepEqual(await launchProgram(shortcut, { openPath: async () => '' }), { ok: true });
    assert.deepEqual(await launchProgram(join(dir, 'Gone.exe'), { openPath: async () => '' }), {
      ok: false,
      reason: 'missing',
    });
  });
});
