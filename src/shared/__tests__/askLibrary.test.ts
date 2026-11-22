// QUE BLINDA: el validador del filtro de «Ask your library». Lo que devuelve
// el modelo es entrada NO fiable: aquí se comprueba que solo pasa un filtro
// con el esquema cerrado, que los géneros se casan con los que existen (y los
// inventados se caen y se anotan), que los rangos vacíos o al revés se
// arreglan, y que el JSON Schema que se manda a la API pide exactamente los
// mismos campos que valida zod.
//
// QUE ES REAL Y QUE ES DOBLE: todo real, funciones puras sin red.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  EMPTY_LIBRARY_QUERY,
  LIBRARY_QUERY_JSON_SCHEMA,
  libraryQuerySchema,
  parseLibraryQuery,
} from '../askLibrary';

const GENRES = ['Adventure', 'Role-playing (RPG)', 'Simulator', 'Puzzle'];

describe('parseLibraryQuery', () => {
  it('acepta el filtro vacío', () => {
    assert.deepEqual(parseLibraryQuery(EMPTY_LIBRARY_QUERY, GENRES), EMPTY_LIBRARY_QUERY);
  });

  it('acepta una respuesta típica: cosy, menos de 5 h, sin terminar', () => {
    const query = parseLibraryQuery(
      {
        ...EMPTY_LIBRARY_QUERY,
        scope: 'library',
        statuses: ['playing', 'on_hold', 'dropped', 'unplayed'],
        genres: ['simulator'],
        hltbMain: { atLeast: null, under: 5 },
      },
      GENRES,
    );
    assert.ok(query);
    assert.deepEqual(query.genres, ['Simulator']);
    assert.deepEqual(query.hltbMain, { atLeast: null, under: 5 });
    assert.equal(query.unsupported, null);
  });

  it('tira los géneros que no existen y lo dice en unsupported', () => {
    const query = parseLibraryQuery(
      { ...EMPTY_LIBRARY_QUERY, genres: ['Cozy', 'puzzle', 'Puzzle'], unsupported: 'platform' },
      GENRES,
    );
    assert.ok(query);
    assert.deepEqual(query.genres, ['Puzzle']);
    assert.equal(query.unsupported, 'platform; unknown genre: Cozy');
  });

  it('pasa los rangos vacíos a null y da la vuelta a los que van al revés', () => {
    const query = parseLibraryQuery(
      {
        ...EMPTY_LIBRARY_QUERY,
        hoursPlayed: { atLeast: null, under: null },
        hltbMain: { atLeast: 30, under: 10 },
        releaseYear: { from: 2009, to: 2000 },
      },
      GENRES,
    );
    assert.ok(query);
    assert.equal(query.hoursPlayed, null);
    assert.deepEqual(query.hltbMain, { atLeast: 10, under: 30 });
    assert.deepEqual(query.releaseYear, { from: 2000, to: 2009 });
  });

  it('recoloca una respuesta algo torcida en vez de tirar el filtro entero', () => {
    const extra = parseLibraryQuery({ ...EMPTY_LIBRARY_QUERY, platform: 'PC' }, GENRES);
    assert.ok(extra);
    assert.equal('platform' in extra, false);
    assert.deepEqual(
      parseLibraryQuery({ ...EMPTY_LIBRARY_QUERY, statuses: ['wishlist', 'beaten'] }, GENRES)
        ?.statuses,
      ['beaten'],
    );
    assert.equal(parseLibraryQuery({ ...EMPTY_LIBRARY_QUERY, limit: 5000 }, GENRES)?.limit, 50);
    assert.equal(parseLibraryQuery({ ...EMPTY_LIBRARY_QUERY, limit: 0 }, GENRES)?.limit, null);
    assert.equal(
      parseLibraryQuery({ ...EMPTY_LIBRARY_QUERY, minRating: 140 }, GENRES)?.minRating,
      null,
    );
    assert.equal(
      parseLibraryQuery(
        { ...EMPTY_LIBRARY_QUERY, hoursPlayed: { atLeast: -1, under: null } },
        GENRES,
      )?.hoursPlayed,
      null,
    );
    assert.deepEqual(
      parseLibraryQuery({ scope: 'library', sort: 'hours-desc', limit: 1 }, GENRES),
      {
        ...EMPTY_LIBRARY_QUERY,
        scope: 'library',
        sort: 'hours-desc',
        limit: 1,
      },
    );
  });

  it('rechaza lo que no es un objeto', () => {
    assert.equal(parseLibraryQuery('cosy games', GENRES), null);
    assert.equal(parseLibraryQuery(null, GENRES), null);
    assert.equal(parseLibraryQuery([], GENRES), null);
  });
});

describe('LIBRARY_QUERY_JSON_SCHEMA', () => {
  it('pide exactamente los campos que valida zod, todos obligatorios y sin extras', () => {
    const zodKeys = Object.keys(libraryQuerySchema.shape).sort();
    const properties = LIBRARY_QUERY_JSON_SCHEMA.properties as Record<string, unknown>;
    assert.deepEqual(Object.keys(properties).sort(), zodKeys);
    assert.deepEqual([...(LIBRARY_QUERY_JSON_SCHEMA.required as string[])].sort(), zodKeys);
    assert.equal(LIBRARY_QUERY_JSON_SCHEMA.additionalProperties, false);
  });
});
