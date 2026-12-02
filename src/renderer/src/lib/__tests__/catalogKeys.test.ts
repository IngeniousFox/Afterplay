import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { catalogRetry } from '../catalogKeys';

// CLV-H2: a search whose keys Twitch turned down is not retried (each retry
// was another token request with the same wrong keys).
describe('catalogRetry', () => {
  const rejected = new Error(
    "Error invoking remote method 'igdb:search': IgdbKeysRejectedError: Twitch didn't accept your IGDB keys.",
  );
  const offline = new Error(
    "Error invoking remote method 'igdb:search': AxiosError: Network Error",
  );

  it('never retries keys that were turned down', () => {
    assert.equal(catalogRetry(1)(0, rejected), false);
  });

  it('retries a network failure as many times as asked', () => {
    assert.equal(catalogRetry(1)(0, offline), true);
    assert.equal(catalogRetry(1)(1, offline), false);
  });
});
