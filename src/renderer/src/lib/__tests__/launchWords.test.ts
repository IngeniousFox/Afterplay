// QUÉ BLINDA: cuando Play no arranca el juego, todas las puertas del
// escritorio (la ficha, «Continue» junto a la caja de delante y dentro de cada
// caja de Home) dicen lo mismo, con el mismo apóstrofo y sin raya (HOM-H5).
// Puro.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { launchFailureMessage } from '../launchWords';

describe('launchFailureMessage', () => {
  it('una sola frase por motivo', () => {
    assert.equal(
      launchFailureMessage({ ok: false, reason: 'missing' }),
      'Couldn’t find the executable. It may have been moved or uninstalled. Check the path in Edit.',
    );
    assert.equal(
      launchFailureMessage({ ok: false, reason: 'not_installed' }),
      'Not installed on this PC.',
    );
    assert.equal(
      launchFailureMessage({ ok: false, reason: 'error', message: 'Access is denied.' }),
      'Couldn’t launch the game: Access is denied.',
    );
  });

  it('sin rayas ni el apóstrofo recto', () => {
    for (const result of [
      { ok: false, reason: 'missing' },
      { ok: false, reason: 'not_installed' },
      { ok: false, reason: 'error', message: 'x' },
    ] as const) {
      const text = launchFailureMessage(result);
      assert.doesNotMatch(text, /—|'/);
    }
  });
});
