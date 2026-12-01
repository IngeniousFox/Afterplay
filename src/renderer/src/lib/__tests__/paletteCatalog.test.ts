// QUE BLINDA: las reglas del catálogo en la paleta de Ctrl K. Cuándo se
// pregunta (3 letras, claves de IGDB, no mientras se pregunta a la
// biblioteca); que lo que ya tienes no sale como nuevo (se quita si ya está
// arriba, pasa a «Games» si no); el tope de 5 con «See all»; si el catálogo va
// antes o después de «Ask your library»; y que la fila elegida a mano no
// cambia cuando llegan filas nuevas.
//
// QUE ES REAL Y QUE ES DOBLE: todo real (funciones puras); los resultados del
// catálogo, inventados.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  activeIndexFor,
  CATALOG_LIMIT,
  catalogBeforeAsk,
  paletteTailOrder,
  shouldOfferAddRow,
  shouldSearchCatalog,
  splitCatalog,
} from '../paletteCatalog';

const result = (igdbId: number, title: string): { igdbId: number; title: string } => ({
  igdbId,
  title,
});
type Mine = { id: string; title: string };
const mine = (id: string): Mine => ({ id, title: `Mine ${id}` });

describe('shouldSearchCatalog', () => {
  it('asks with three letters or more and the IGDB keys', () => {
    assert.equal(shouldSearchCatalog({ text: 'ab', igdbReady: true, asking: false }), false);
    assert.equal(shouldSearchCatalog({ text: ' ab ', igdbReady: true, asking: false }), false);
    assert.equal(shouldSearchCatalog({ text: 'abc', igdbReady: true, asking: false }), true);
  });

  it('never asks without keys or while asking the library', () => {
    assert.equal(shouldSearchCatalog({ text: 'lantern', igdbReady: false, asking: false }), false);
    assert.equal(shouldSearchCatalog({ text: 'lantern', igdbReady: true, asking: true }), false);
  });
});

describe('splitCatalog', () => {
  it('keeps what you do not have, in catalog order, up to the limit', () => {
    const results = Array.from({ length: 7 }, (_, index) => result(index + 1, `Game ${index}`));
    const split = splitCatalog({ results, owned: new Map(), shownIds: new Set() });
    assert.equal(split.fresh.length, CATALOG_LIMIT);
    assert.deepEqual(
      split.fresh.map((entry) => entry.igdbId),
      [1, 2, 3, 4, 5],
    );
    assert.equal(split.more, true);
    assert.deepEqual(split.promoted, []);
  });

  it('says nothing more when exactly the limit is new', () => {
    const results = Array.from({ length: 5 }, (_, index) => result(index + 1, `Game ${index}`));
    assert.equal(splitCatalog({ results, owned: new Map(), shownIds: new Set() }).more, false);
  });

  it('drops a game you have that is already listed above', () => {
    const owned = new Map<number, Mine | null>([[10, mine('a')]]);
    const split = splitCatalog({
      results: [result(10, 'Shown'), result(11, 'New')],
      owned,
      shownIds: new Set(['a']),
    });
    assert.deepEqual(
      split.fresh.map((entry) => entry.igdbId),
      [11],
    );
    assert.deepEqual(split.promoted, []);
  });

  it('moves a game you have, found by another name, into Games once', () => {
    const owned = new Map<number, Mine | null>([[10, mine('a')]]);
    const split = splitCatalog({
      results: [result(10, 'Other name'), result(10, 'Duplicate'), result(11, 'New')],
      owned,
      shownIds: new Set(),
    });
    assert.deepEqual(split.promoted, [mine('a')]);
    assert.deepEqual(
      split.fresh.map((entry) => entry.igdbId),
      [11],
    );
  });

  it('drops what you have but is not offered here (Plan games in Stats)', () => {
    const owned = new Map<number, Mine | null>([[10, null]]);
    const split = splitCatalog({ results: [result(10, 'Planned')], owned, shownIds: new Set() });
    assert.deepEqual(split.fresh, []);
    assert.deepEqual(split.promoted, []);
  });

  it('does not count games you have towards the limit', () => {
    const owned = new Map<number, Mine | null>([[1, mine('a')]]);
    const results = Array.from({ length: 6 }, (_, index) => result(index + 1, `Game ${index}`));
    const split = splitCatalog({ results, owned, shownIds: new Set(['a']) });
    assert.equal(split.fresh.length, 5);
    assert.equal(split.more, false);
  });
});

describe('catalogBeforeAsk', () => {
  it('goes before asking when the first new game has the typed text in its title', () => {
    assert.equal(
      catalogBeforeAsk({
        firstFreshTitle: 'Usability: Candidate',
        text: 'usability candidate',
        scoped: false,
      }),
      true,
    );
    assert.equal(
      catalogBeforeAsk({ firstFreshTitle: 'Café Quest', text: 'cafe', scoped: false }),
      true,
    );
  });

  it('goes after asking when the text looks like a phrase', () => {
    assert.equal(
      catalogBeforeAsk({
        firstFreshTitle: 'Beatbox Harbour',
        text: 'games I beat this year',
        scoped: false,
      }),
      false,
    );
  });

  it('goes last in Stats and Sessions, and with nothing new', () => {
    assert.equal(
      catalogBeforeAsk({ firstFreshTitle: 'Lantern', text: 'lantern', scoped: true }),
      false,
    );
    assert.equal(
      catalogBeforeAsk({ firstFreshTitle: null, text: 'lantern', scoped: false }),
      false,
    );
  });
});

describe('paletteTailOrder', () => {
  it('a title: the new games, then yours, then asking', () => {
    assert.deepEqual(paletteTailOrder(true), ['fresh', 'owned', 'ask']);
  });

  it('a phrase: asking first, then yours, then the new games', () => {
    assert.deepEqual(paletteTailOrder(false), ['ask', 'owned', 'fresh']);
  });
});

describe('activeIndexFor', () => {
  it('is the first row while the selection has not been moved', () => {
    assert.equal(activeIndexFor(['a', 'b'], null), 0);
    // New rows arriving at the top: still the first.
    assert.equal(activeIndexFor(['n', 'a', 'b'], null), 0);
    assert.equal(activeIndexFor([], null), 0);
  });

  it('follows the chosen row by its key when rows arrive', () => {
    const chosen = { key: 'b', index: 1 };
    assert.equal(activeIndexFor(['a', 'b'], chosen), 1);
    assert.equal(activeIndexFor(['a', 'x', 'b', 'n1', 'n2'], chosen), 2);
  });

  it('keeps the place when the chosen row goes away', () => {
    assert.equal(activeIndexFor(['a', 'c', 'd'], { key: 'b', index: 1 }), 1);
    assert.equal(activeIndexFor(['a'], { key: 'b', index: 3 }), 0);
  });
});

describe('shouldOfferAddRow (ARM-H15: una puerta)', () => {
  const base = {
    text: 'zzzzqx',
    asking: false,
    matchedYours: false,
    otherRows: 1,
    hasMoreRow: false,
  };

  it('nada tuyo casa pero hay la fila de preguntar: se ofrece «Add game»', () => {
    assert.equal(shouldOfferAddRow(base), true);
  });

  it('no con algo tuyo, sin texto, preguntando, o con «See all results» ya puesto', () => {
    assert.equal(shouldOfferAddRow({ ...base, matchedYours: true }), false);
    assert.equal(shouldOfferAddRow({ ...base, text: '  ' }), false);
    assert.equal(shouldOfferAddRow({ ...base, asking: true }), false);
    assert.equal(shouldOfferAddRow({ ...base, hasMoreRow: true }), false);
    assert.equal(shouldOfferAddRow({ ...base, waiting: true }), false);
  });

  it('con la lista vacía no: ahí ya está el vacío de «Nothing matches» con su botón', () => {
    assert.equal(shouldOfferAddRow({ ...base, otherRows: 0 }), false);
  });
});
