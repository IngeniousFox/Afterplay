// QUÉ BLINDA (V19-7, V19-8): lo que se sabe de cada clave guardada vale para
// ESA clave; guardar olvida los rechazos (para volver a probar) pero no lo que
// funcionó; Anthropic se aprende de lo que contesta la API, sin «Check now».
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import { CHECKABLE_KEYS, keyStateWords, rejectedKeyService } from '../../../shared/keyHealth';
import { anthropicKeyFetch } from '../anthropicKeyFetch';
import {
  forgetRejectedKeys,
  getKeyHealth,
  KeyRejectedError,
  keyStateOf,
  noteKeyRejected,
  noteKeyWorked,
  resetKeyHealthForTests,
} from '../keyHealth';

const ENV = ['STEAMGRIDDB_API_KEY', 'ANTHROPIC_API_KEY', 'STEAM_API_KEY'] as const;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const name of ENV) saved[name] = process.env[name];
  process.env.STEAMGRIDDB_API_KEY = 'invented-sgdb';
  process.env.ANTHROPIC_API_KEY = 'sk-ant-invented';
  process.env.STEAM_API_KEY = 'INVENTED';
  resetKeyHealthForTests();
});
afterEach(() => {
  for (const name of ENV) {
    if (saved[name] === undefined) delete process.env[name];
    else process.env[name] = saved[name];
  }
  resetKeyHealthForTests();
  mock.restoreAll();
});

describe('keyHealth', () => {
  it('a saved key never used is «Saved, not checked yet», not «Ready»', () => {
    assert.equal(getKeyHealth().sgdb, 'unchecked');
    assert.equal(keyStateWords('sgdb', 'unchecked').badge, 'Saved, not checked yet');
    assert.equal(keyStateWords('sgdb', 'working').badge, 'Working');
  });

  it('what is known belongs to that key; saving forgets refusals, keeps what worked', () => {
    noteKeyRejected('sgdb');
    noteKeyWorked('steam');
    assert.equal(keyStateOf('sgdb'), 'rejected');
    process.env.STEAMGRIDDB_API_KEY = 'another';
    assert.equal(keyStateOf('sgdb'), 'unchecked', 'another key, nothing known');
    process.env.STEAMGRIDDB_API_KEY = 'invented-sgdb';
    assert.equal(keyStateOf('sgdb'), 'rejected');
    forgetRejectedKeys();
    assert.equal(keyStateOf('sgdb'), 'unchecked');
    assert.equal(keyStateOf('steam'), 'working');
  });

  it('a rejection crosses IPC with the service name', () => {
    const error = new KeyRejectedError('steam');
    const crossed = new Error(
      `Error invoking remote method 'achievements:sync': ${error.name}: ${error.message}`,
    );
    assert.equal(rejectedKeyService(crossed), 'steam');
    assert.equal(rejectedKeyService(new Error('Network Error')), null);
  });

  it('Anthropic is learnt from the API answers, and has no free check', async () => {
    assert.ok(!(CHECKABLE_KEYS as readonly string[]).includes('anthropic'));
    assert.match(keyStateWords('anthropic', 'unchecked').line, /Talk or another feature/);
    const answers = [401, 200];
    mock.method(globalThis, 'fetch', async () => new Response('{}', { status: answers.shift() }));
    await anthropicKeyFetch('https://api.anthropic.com/v1/messages');
    assert.equal(keyStateOf('anthropic'), 'rejected');
    await anthropicKeyFetch('https://api.anthropic.com/v1/messages');
    assert.equal(keyStateOf('anthropic'), 'working');
  });
});
