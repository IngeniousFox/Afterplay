import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { nextFocusIndex } from '../focusMove';

describe('Tab inside the overlay, held as a global shortcut (OVL-H3)', () => {
  it('starts at the first control, or the last going back', () => {
    assert.equal(nextFocusIndex(4, -1, 'next'), 0);
    assert.equal(nextFocusIndex(4, -1, 'previous'), 3);
  });

  it('moves one step and wraps around', () => {
    assert.equal(nextFocusIndex(4, 1, 'next'), 2);
    assert.equal(nextFocusIndex(4, 3, 'next'), 0);
    assert.equal(nextFocusIndex(4, 0, 'previous'), 3);
  });

  it('with nothing to focus, nothing moves', () => {
    assert.equal(nextFocusIndex(0, -1, 'next'), -1);
  });
});
