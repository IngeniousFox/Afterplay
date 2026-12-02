import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { bootLocation, bootsInBigPicture, withBootLocation } from '../bootMode';

// P2-H16: with --bigpicture the page loads straight into TV mode.
describe('bootMode (P2-H16)', () => {
  it('with --bigpicture the page loads at /tv with the mark; without it, as always', () => {
    assert.deepEqual(bootLocation(true), { hash: '/tv', search: 'bigpicture=1' });
    assert.deepEqual(bootLocation(false), {});
  });

  it('the dev server URL gets the same place', () => {
    assert.equal(
      withBootLocation('http://localhost:5173/', true),
      'http://localhost:5173/?bigpicture=1#/tv',
    );
    assert.equal(withBootLocation('http://localhost:5173/', false), 'http://localhost:5173/');
  });

  it('the renderer reads the mark before its first paint', () => {
    assert.equal(bootsInBigPicture('?bigpicture=1'), true);
    assert.equal(bootsInBigPicture(''), false);
    assert.equal(bootsInBigPicture('?other=1'), false);
  });
});
