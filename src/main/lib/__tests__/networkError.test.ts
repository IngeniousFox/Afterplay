import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isNetworkFailure, noConnectionMessage } from '../networkError';

// PLN-H7: sin red, el aviso de «Refresh data» enseñaba «connect EACCES
// 18.67.250.6:443; connect EACCES …». Se reconoce la familia entera.

const withCode = (message: string, code: string): Error =>
  Object.assign(new Error(message), { code });

describe('isNetworkFailure', () => {
  it('reconoce lo que lanza Node sin red, también agregado o como causa', () => {
    const blocked = new AggregateError(
      [
        withCode('connect EACCES 18.67.250.6:443', 'EACCES'),
        withCode('connect EACCES 18.67.250.117:443', 'EACCES'),
      ],
      'connect EACCES 18.67.250.6:443; connect EACCES 18.67.250.117:443',
    );
    assert.equal(isNetworkFailure(blocked), true);
    assert.equal(
      isNetworkFailure(withCode('getaddrinfo ENOTFOUND api.igdb.com', 'ENOTFOUND')),
      true,
    );
    assert.equal(
      isNetworkFailure(new Error('x', { cause: withCode('timeout', 'ETIMEDOUT') })),
      true,
    );
    assert.equal(isNetworkFailure(new TypeError('fetch failed')), true);
    assert.equal(isNetworkFailure(withCode('Network Error', 'ERR_NETWORK')), true);
  });

  it('lo demás no es «sin red»', () => {
    assert.equal(isNetworkFailure(new Error('SQLITE_BUSY: database is locked')), false);
    assert.equal(
      isNetworkFailure(withCode('Request failed with status code 500', 'ERR_BAD_RESPONSE')),
      false,
    );
    assert.equal(isNetworkFailure(null), false);
  });

  it('la frase no lleva nada técnico', () => {
    const text = noConnectionMessage('IGDB or Steam');
    assert.equal(
      text,
      'No connection — couldn’t reach IGDB or Steam. Check your connection and try again.',
    );
    assert.doesNotMatch(text, /\d+\.\d+\.\d+\.\d+|EACCES/);
  });
});
