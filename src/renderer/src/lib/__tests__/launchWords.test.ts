// QUÉ BLINDA: cuando Play no arranca el juego, todas las puertas del
// escritorio (la ficha, «Continue» junto a la caja de delante y dentro de cada
// caja de Home) dicen lo mismo, con el mismo apóstrofo y sin raya (HOM-H5).
// Puro.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { notLinkedMessage } from '../../components/library/detail/notLinked';
import { launchFailureMessage, STOP_TIMING_LABEL, stoppedTimingMessage } from '../launchWords';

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

describe('REC-H14: lo que dicen Stop y un juego sin vincular', () => {
  it('Stop dice que deja de contar, no que cierra el juego', () => {
    assert.equal(STOP_TIMING_LABEL, 'Stop timing');
    assert.equal(
      stoppedTimingMessage('Stardew Valley'),
      'Stopped timing Stardew Valley. The game itself stays open until you close it.',
    );
  });

  it('sin vincular, dice qué falta y cuál es el arreglo', () => {
    const text = notLinkedMessage('Hollow Knight');
    assert.match(text, /can’t time Hollow Knight on this PC/);
    assert.match(text, /Use Link installation, next to Play/);
    assert.doesNotMatch(text, /—|'/);
  });
});
