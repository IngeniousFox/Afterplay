import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ratingsRefreshNotice } from '../ratingsRefresh';

// INT-H3 (v13): un fallo de Steam al refrescar las notas se dice, en el mismo
// aviso, en vez de «Ratings updated.».

const igdb = { ratingCritics: 81, ratingCriticsCount: 12, ratingUsers: 77, ratingUsersCount: 90 };
const noIgdb = {
  ratingCritics: null,
  ratingCriticsCount: null,
  ratingUsers: null,
  ratingUsersCount: null,
};

describe('ratingsRefreshNotice', () => {
  it('Steam que contesta mal no es «Ratings updated.»', () => {
    assert.deepEqual(ratingsRefreshNotice({ ratings: igdb, steam: 'failed' }), {
      tone: 'error',
      text: "Ratings updated from IGDB. Steam didn't answer, so its % is as it was.",
    });
    assert.equal(ratingsRefreshNotice({ ratings: noIgdb, steam: 'failed' }).tone, 'error');
    assert.equal(ratingsRefreshNotice({ ratings: null, steam: 'failed' }).tone, 'error');
  });

  it('lo de siempre se queda como estaba', () => {
    assert.deepEqual(ratingsRefreshNotice({ ratings: igdb, steam: 'updated' }), {
      tone: 'success',
      text: 'Ratings updated from IGDB and Steam.',
    });
    assert.deepEqual(ratingsRefreshNotice({ ratings: igdb, steam: 'skipped' }), {
      tone: 'success',
      text: 'Ratings updated.',
    });
    assert.deepEqual(ratingsRefreshNotice({ ratings: noIgdb, steam: 'no-data' }), {
      tone: 'info',
      text: 'No ratings for this game yet.',
    });
    assert.equal(ratingsRefreshNotice(null).tone, 'error');
  });
});
