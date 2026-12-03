import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CALM_LIGHTS, LEGEND_SIZE, calmLights, nearestCalmLight } from '../calmLight';

// La luz calmada de Sessions: los más jugados, un color cada uno; el resto, el
// de la paleta más cercano a su carátula.

describe('calmLights', () => {
  it('gives each of the most played games its own colour, in order', () => {
    const ranked = ['a', 'b', 'c', 'd', 'e', 'f'];
    const lightOf = calmLights(ranked, () => '#ff0000');
    const legend = ranked.slice(0, LEGEND_SIZE).map(lightOf);
    assert.deepEqual(legend, CALM_LIGHTS.slice(0, LEGEND_SIZE));
    assert.equal(new Set(legend).size, LEGEND_SIZE);
  });

  it('snaps the rest to the nearest colour of the palette', () => {
    const lightOf = calmLights([], (id) => (id === 'blue' ? '#3a6df0' : '#e9a23b'));
    assert.ok((CALM_LIGHTS as readonly string[]).includes(lightOf('blue')));
    assert.equal(lightOf('amber'), '#e9a23b');
    assert.equal(lightOf('blue'), '#7f9ee6');
  });

  it('falls back to a fixed colour by id for a grey or missing cover', () => {
    const one = nearestCalmLight('game-1', '#808080');
    assert.equal(one, nearestCalmLight('game-1', null));
    assert.ok((CALM_LIGHTS as readonly string[]).includes(one));
  });
});
