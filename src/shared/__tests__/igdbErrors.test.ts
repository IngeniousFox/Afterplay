import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isIgdbKeysRejected } from '../igdbErrors';

// CLV-H2: the renderer tells keys Twitch turned down from a catalog that
// does not answer by the error's name, which Electron puts in the message.
describe('isIgdbKeysRejected', () => {
  it('recognises the refusal as it arrives through IPC', () => {
    assert.equal(
      isIgdbKeysRejected(
        new Error(
          "Error invoking remote method 'igdb:search': IgdbKeysRejectedError: Twitch didn't accept your IGDB keys.",
        ),
      ),
      true,
    );
  });

  it('a network failure or a rate limit is not a refusal of the keys', () => {
    assert.equal(
      isIgdbKeysRejected(
        new Error("Error invoking remote method 'igdb:search': AxiosError: timeout of 10000ms"),
      ),
      false,
    );
    assert.equal(isIgdbKeysRejected(null), false);
  });
});
