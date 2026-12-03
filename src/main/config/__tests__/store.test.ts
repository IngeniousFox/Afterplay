import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';

// El fichero de ajustes ilegible o sin poder guardarse (RES-H6, RES-H7). Carpetas
// temporales; `electron` se sustituye por un userData de mentira.
//   npx tsx --test --experimental-test-module-mocks src/main/config/__tests__/store.test.ts

let userData = '';
mock.module('electron', { namedExports: { app: { getPath: () => userData } } });

let store: typeof import('../store');
before(async () => {
  store = await import('../store');
});

const configPath = (): string => join(userData, 'config.json');

beforeEach(() => {
  userData = mkdtempSync(join(tmpdir(), 'afterplay-test-'));
  store.resetConfigStoreForTests();
});
afterEach(() => {
  try {
    chmodSync(configPath(), 0o666);
  } catch {
    // no había fichero
  }
  rmSync(userData, { recursive: true, force: true });
});
after(() => mock.reset());

describe('config.json ilegible (RES-H6)', () => {
  it('se aparta con fecha ANTES de escribir los de serie, y se avisa una vez', () => {
    writeFileSync(configPath(), '{ esto no es json');
    assert.equal(store.getConfigValue('timeFormat'), '24h');
    store.setConfigValue('timeFormat', '12h');

    const aside = readdirSync(userData).filter((name) =>
      name.startsWith('config.json.unreadable-'),
    );
    assert.equal(aside.length, 1, 'el fichero dañado se ha perdido');
    assert.equal(readFileSync(join(userData, aside[0]), 'utf-8'), '{ esto no es json');
    assert.equal(JSON.parse(readFileSync(configPath(), 'utf-8')).timeFormat, '12h');

    const notices = store.takeConfigNotices();
    assert.equal(notices.length, 1);
    assert.equal(notices[0].title, 'Your settings file couldn’t be read');
    assert.ok(notices[0].description.includes(aside[0]));
    assert.deepEqual(store.takeConfigNotices(), [], 'se entrega una sola vez');
  });

  it('sin fichero (primer arranque) no hay aviso', () => {
    store.getConfigValue('timeFormat');
    store.setConfigValue('timeFormat', '12h');
    assert.deepEqual(store.takeConfigNotices(), []);
  });
});

describe('config.json en solo lectura (RES-H7)', { skip: process.platform !== 'win32' }, () => {
  it('guardar no lanza, el valor vale hasta cerrar y se avisa una vez con el motivo', () => {
    writeFileSync(configPath(), JSON.stringify({ timeFormat: '24h' }));
    chmodSync(configPath(), 0o444);
    let pinged = 0;
    store.onConfigNotice(() => pinged++);

    assert.doesNotThrow(() => store.setConfigValue('timeFormat', '12h'));
    assert.doesNotThrow(() =>
      store.setConfigValue('windowBounds', { x: 1, y: 2, width: 1000, height: 700 }),
    );
    assert.equal(store.getConfigValue('timeFormat'), '12h', 'el ajuste vale en esta sesión');

    const notices = store.takeConfigNotices();
    assert.equal(notices.length, 1, 'un solo aviso por muchos guardados');
    assert.equal(pinged, 1);
    assert.equal(notices[0].title, 'Your settings couldn’t be saved');
    assert.match(notices[0].description, /read-only/);
    assert.doesNotMatch(notices[0].description, /EPERM|rename|Error/);
    assert.equal(JSON.parse(readFileSync(configPath(), 'utf-8')).timeFormat, '24h');
  });
});

describe('configWriteReason', () => {
  it('una frase por motivo, sin el código', () => {
    assert.match(store.configWriteReason({ code: 'EPERM' }), /read-only/);
    assert.equal(store.configWriteReason({ code: 'ENOSPC' }), 'The disk is full');
    assert.match(store.configWriteReason(new Error('x')), /problem writing/);
  });

  it('names Windows only on Windows (Linux port)', () => {
    assert.equal(
      store.configWriteReason({ code: 'EACCES' }, 'win32'),
      'Windows doesn’t allow changes to the settings file (it may be read-only)',
    );
    assert.equal(
      store.configWriteReason(new Error('x'), 'win32'),
      'Windows reported a problem writing the settings file',
    );
    assert.equal(
      store.configWriteReason({ code: 'EACCES' }, 'linux'),
      'This PC doesn’t allow changes to the settings file (it may be read-only)',
    );
    assert.equal(
      store.configWriteReason(new Error('x'), 'linux'),
      'This PC reported a problem writing the settings file',
    );
  });
});
