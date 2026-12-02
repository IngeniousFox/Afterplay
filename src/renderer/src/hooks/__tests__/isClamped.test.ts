import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { cutsText } from '../useIsClamped';

describe('a clamped synopsis (TRA-H1)', () => {
  it('a box not laid out yet says nothing, instead of «it fits»', () => {
    // An offscreen row under content-visibility: auto measures 0 × 0.
    assert.equal(cutsText(0, 0), false);
  });

  it('cut when the natural height is taller than the two visible lines', () => {
    assert.equal(cutsText(120, 40), true);
    assert.equal(cutsText(40, 40), false);
    // Sub-pixel rounding is not a cut.
    assert.equal(cutsText(41, 40), false);
  });
});
