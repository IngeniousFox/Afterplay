import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { firstPageOnly, shouldLoadMore } from '../diaryWindow';

describe('firstPageOnly (P2-H2: a visit starts with one stretch)', () => {
  it('keeps only the first stretch of what earlier visits loaded', () => {
    const data = {
      pages: ['a', 'b', 'c', 'd'],
      pageParams: [null, new Date(3), new Date(2), new Date(1)],
    };
    assert.deepEqual(firstPageOnly(data), { pages: ['a'], pageParams: [null] });
  });

  it('leaves one stretch, or nothing, as it is', () => {
    const one = { pages: ['a'], pageParams: [null] };
    assert.equal(firstPageOnly(one), one);
    assert.equal(firstPageOnly(undefined), undefined);
  });
});

describe('shouldLoadMore (P2-H2: only a real sighting of the end asks for more)', () => {
  it('a fresh mount, before the observer says anything, asks for nothing', () => {
    assert.equal(shouldLoadMore({ endSeenNear: false, hasNextPage: true, fetching: false }), false);
  });

  it('asks once the end is seen near, while there is more and nothing is loading', () => {
    assert.equal(shouldLoadMore({ endSeenNear: true, hasNextPage: true, fetching: false }), true);
    assert.equal(shouldLoadMore({ endSeenNear: true, hasNextPage: true, fetching: true }), false);
    assert.equal(shouldLoadMore({ endSeenNear: true, hasNextPage: false, fetching: false }), false);
  });
});
