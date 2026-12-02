// QUE BLINDA: el destino de serie del alta única («Add game»). «I want to play
// it» desde las pantallas del Plan, «I have it» en el resto; lo que pida quien
// la abre manda sobre la pantalla; y la página a la que se va después.
//
// QUE ES REAL Y QUE ES DOBLE: todo real (funciones puras).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CATALOG_UNREACHABLE,
  DESTINATIONS,
  defaultDestination,
  gamePagePath,
  IGDB_KEYS_NEEDED,
} from '../addGame';
import { paletteEmptyText } from '../paletteEmpty';

describe('Ctrl K with nothing to show (SCK-H1, SCK-H3)', () => {
  it('without keys says the keys first, and Add game takes it by hand (2026-12-02)', () => {
    for (const libraryEmpty of [true, false]) {
      const text = paletteEmptyText({ query: 'quillmoor', libraryEmpty, keysMissing: true });
      assert.equal(text.title, IGDB_KEYS_NEEDED);
      assert.equal(text.keysFirst, true);
      assert.equal(text.offerAddGame, true);
      assert.match(text.detail, /Add game takes (a game|it) by hand/);
      assert.doesNotMatch(`${text.title} ${text.detail}`, /no game can be added|library is empty/);
    }
  });

  it('with keys keeps the usual empty list', () => {
    assert.deepEqual(paletteEmptyText({ query: 'x', libraryEmpty: true, keysMissing: false }), {
      title: 'Nothing matches “x”.',
      detail: 'Your library is empty. Add a game, or try a screen such as Plan or Settings.',
      keysFirst: false,
      offerAddGame: true,
    });
  });

  it('says plainly what the keys are for: searching the catalog, not adding', () => {
    assert.equal(IGDB_KEYS_NEEDED, 'Searching the catalog needs your IGDB keys.');
  });
});

describe('CATALOG_UNREACHABLE (TRA-H5)', () => {
  it('is one sentence with the advice and the curly apostrophe', () => {
    assert.equal(
      CATALOG_UNREACHABLE,
      'Couldn’t reach the catalog — check your connection and try again.',
    );
    assert.doesNotMatch(CATALOG_UNREACHABLE, /'/);
  });
});

describe('defaultDestination', () => {
  it('is the Plan on the Plan screens', () => {
    assert.equal(defaultDestination('/plan'), 'plan');
    assert.equal(defaultDestination('/plan/abc'), 'plan');
  });

  it('is the library everywhere else', () => {
    for (const pathname of ['/home', '/games', '/games/abc', '/sessions', '/stats', '/talk', '/']) {
      assert.equal(defaultDestination(pathname), 'library');
    }
    // Un parecido de nombre no es el Plan.
    assert.equal(defaultDestination('/planner'), 'library');
  });

  it('what the opener asks for wins over the screen', () => {
    assert.equal(defaultDestination('/home', 'plan'), 'plan');
    assert.equal(defaultDestination('/plan', 'library'), 'library');
  });
});

describe('gamePagePath', () => {
  it('goes to the page where the game lives', () => {
    assert.equal(gamePagePath('7', 'library'), '/games/7');
    assert.equal(gamePagePath('7', 'plan'), '/plan/7');
  });
});

describe('DESTINATIONS', () => {
  it('asks "I have it" first and "I want to play it" second, with their buttons', () => {
    assert.deepEqual(
      DESTINATIONS.map((option) => [option.value, option.label, option.submit]),
      [
        ['library', 'I have it', 'Add to library'],
        ['plan', 'I want to play it', 'Add to Plan'],
      ],
    );
  });
});
