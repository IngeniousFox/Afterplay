import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { playthroughName } from '../playthroughName';

// BIB-H30: tras borrar el #1, el Overview decía «#1» y Sessions «Playthrough 5».
describe('playthroughName', () => {
  it('numera por el sitio, no por la etiqueta automática guardada', () => {
    assert.equal(playthroughName('Playthrough 5', 0), '#1');
    assert.equal(playthroughName('Playthrough 1', 2), '#3');
    assert.equal(playthroughName('', 1), '#2');
  });

  it('una etiqueta propia va detrás del número', () => {
    assert.equal(playthroughName('NG+', 0), '#1 · NG+');
    assert.equal(playthroughName(' Hard mode ', 3), '#4 · Hard mode');
  });
});
