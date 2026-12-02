// QUÉ BLINDA (V19-5): el editor del Steam App ID nunca dice solo «saved»
// cuando la búsqueda en la tienda falló.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { steamAppIdSavedWords } from '../steamAppIdWords';

describe('steamAppIdSavedWords', () => {
  it('says what the Steam store knows about the saved id', () => {
    assert.deepEqual(steamAppIdSavedWords(10, 'found'), {
      tone: 'success',
      message: 'Steam App ID saved',
    });
    const offline = steamAppIdSavedWords(10, 'unreachable');
    assert.equal(offline.tone, 'warning');
    assert.match(offline.message, /^Steam App ID saved, but Afterplay couldn’t reach Steam/);
    const missing = steamAppIdSavedWords(99, 'not_found');
    assert.equal(missing.tone, 'warning');
    assert.match(missing.message, /no page for 99/);
  });
});
