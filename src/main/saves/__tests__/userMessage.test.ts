import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CREDENTIALS_MESSAGE,
  ENGINE_MISSING_MESSAGE,
  GENERIC_MESSAGE,
  NETWORK_MESSAGE,
  SavesUserError,
  savesUserMessage,
  withPlainSavesErrors,
} from '../userMessage';

// PAR-H7: what reaches the person when a save-backup operation fails. Invented
// addresses and messages.

const named = (name: string, message: string, extra: Record<string, unknown> = {}): Error =>
  Object.assign(new Error(message), { name }, extra);

describe('savesUserMessage', () => {
  it('a plain sentence of ours goes through untouched', () => {
    const message = 'The game is running right now. Close it, then restore. Nothing was changed.';
    assert.equal(savesUserMessage(new SavesUserError(message)), message);
  });

  it('a socket error never shows its address or port', () => {
    const error = named('Error', 'connect EACCES 10.20.30.40:443', {
      code: 'EACCES',
      syscall: 'connect',
    });
    const text = savesUserMessage(error);
    assert.equal(text, NETWORK_MESSAGE);
    assert.doesNotMatch(text, /10\.20|443|EACCES/);
  });

  it('a network error wrapped by the storage client is still a network error', () => {
    const inner = named('Error', 'getaddrinfo ENOTFOUND bucket.example.invalid', {
      code: 'ENOTFOUND',
    });
    const outer = named('TimeoutError', 'request failed', { cause: inner });
    assert.equal(savesUserMessage(outer), NETWORK_MESSAGE);
  });

  it('the missing engine says what to do', () => {
    assert.equal(
      savesUserMessage(
        named('LudusaviUnavailableError', "The save-backup engine isn't available."),
      ),
      ENGINE_MISSING_MESSAGE,
    );
  });

  it('credentials turned down by the storage', () => {
    assert.equal(
      savesUserMessage(named('InvalidAccessKeyId', 'The AWS Access Key Id you provided…')),
      CREDENTIALS_MESSAGE,
    );
    assert.equal(
      savesUserMessage(named('Error', 'denied', { $metadata: { httpStatusCode: 403 } })),
      CREDENTIALS_MESSAGE,
    );
  });

  it('an internal message (engine output, parser, Spanish log text) becomes the generic sentence', () => {
    for (const raw of [
      'ludusavi no devolvió JSON válido (backup): (salida vacía)',
      "Expected property name or '}' in JSON at position 2 (line 1 column 3)",
    ]) {
      assert.equal(savesUserMessage(new Error(raw)), GENERIC_MESSAGE);
    }
  });
});

describe('withPlainSavesErrors', () => {
  it('rethrows with only the sentence as its message', async () => {
    await assert.rejects(
      withPlainSavesErrors('prueba', () => {
        throw named('Error', 'connect ECONNREFUSED 192.168.1.9:443', { code: 'ECONNREFUSED' });
      }),
      (error: Error) => error.message === NETWORK_MESSAGE,
    );
  });

  it('returns the value when nothing fails', async () => {
    assert.equal(await withPlainSavesErrors('prueba', () => 7), 7);
  });
});
