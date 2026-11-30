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
  EMPTY_LIBRARY_QUERY_WIRE,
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

describe('parseLibraryQuery con la forma del cable', () => {
  it('el filtro vacío del cable es el filtro vacío interno', () => {
    assert.deepEqual(parseLibraryQuery(EMPTY_LIBRARY_QUERY_WIRE, GENRES), EMPTY_LIBRARY_QUERY);
  });

  it('traduce cada valor neutro y conserva los que sí filtran', () => {
    const query = parseLibraryQuery(
      {
        ...EMPTY_LIBRARY_QUERY_WIRE,
        scope: 'plan',
        titleContains: 'Zelda',
        hltbMain: { atLeast: null, under: 8 },
        releaseYear: { from: 2010, to: 2019 },
        minRating: 75,
        sort: 'rating-desc',
        limit: 5,
        unsupported: 'platform',
      },
      GENRES,
    );
    assert.deepEqual(query, {
      ...EMPTY_LIBRARY_QUERY,
      scope: 'plan',
      titleContains: 'Zelda',
      hltbMain: { atLeast: null, under: 8 },
      releaseYear: { from: 2010, to: 2019 },
      minRating: 75,
      sort: 'rating-desc',
      limit: 5,
      unsupported: 'platform',
    });
  });

  it('un 0 que sí es límite de rango se queda', () => {
    const query = parseLibraryQuery(
      { ...EMPTY_LIBRARY_QUERY_WIRE, hoursPlayed: { atLeast: 0, under: 2 } },
      GENRES,
    );
    assert.deepEqual(query?.hoursPlayed, { atLeast: 0, under: 2 });
  });
});

// Lo que la API cuenta al compilar el esquema (structured outputs, «schema
// complexity limits»): parámetros con unión (`anyOf` o `type` en lista) y
// parámetros opcionales (fuera de `required`), sumando todo el esquema.
type JsonSchema = Record<string, unknown>;
const walkProperties = (
  schema: JsonSchema,
  visit: (prop: JsonSchema, required: boolean) => void,
): void => {
  const branches = [schema, ...((schema.anyOf as JsonSchema[] | undefined) ?? [])];
  for (const branch of branches) {
    if (branch.items) walkProperties(branch.items as JsonSchema, visit);
    const properties = branch.properties as Record<string, JsonSchema> | undefined;
    if (!properties) continue;
    const required = new Set((branch.required as string[] | undefined) ?? []);
    for (const [name, prop] of Object.entries(properties)) {
      visit(prop, required.has(name));
      walkProperties(prop, visit);
    }
  }
};
const isUnion = (prop: JsonSchema): boolean => 'anyOf' in prop || Array.isArray(prop.type);

// La API admite 16; el tope de aquí deja margen para añadir algún campo.
const MAX_UNION_PARAMETERS = 12;

describe('LIBRARY_QUERY_JSON_SCHEMA', () => {
  it('pide exactamente los campos que valida zod, todos obligatorios y sin extras', () => {
    const zodKeys = Object.keys(libraryQuerySchema.shape).sort();
    const properties = LIBRARY_QUERY_JSON_SCHEMA.properties as Record<string, unknown>;
    assert.deepEqual(Object.keys(properties).sort(), zodKeys);
    assert.deepEqual([...(LIBRARY_QUERY_JSON_SCHEMA.required as string[])].sort(), zodKeys);
    assert.equal(LIBRARY_QUERY_JSON_SCHEMA.additionalProperties, false);
  });

  it(`tiene como mucho ${MAX_UNION_PARAMETERS} parámetros con unión (la API corta en 16)`, () => {
    let unions = 0;
    walkProperties(LIBRARY_QUERY_JSON_SCHEMA, (prop) => {
      if (isUnion(prop)) unions += 1;
    });
    assert.equal(unions, 11);
    assert.ok(unions <= MAX_UNION_PARAMETERS, `${unions} union-typed parameters`);
  });

  it('no tiene parámetros opcionales: todo objeto pide todos sus campos', () => {
    let optional = 0;
    walkProperties(LIBRARY_QUERY_JSON_SCHEMA, (_prop, required) => {
      if (!required) optional += 1;
    });
    assert.equal(optional, 0);
  });

  it('no usa palabras clave que las salidas estructuradas rechazan', () => {
    const banned = [
      'oneOf',
      'not',
      'minimum',
      'maximum',
      'multipleOf',
      'minLength',
      'maxLength',
      'maxItems',
      'pattern',
    ];
    const seen: string[] = [];
    const scan = (node: unknown, key?: string): void => {
      if (Array.isArray(node)) node.forEach((item) => scan(item));
      else if (typeof node === 'object' && node !== null) {
        for (const [k, v] of Object.entries(node)) {
          // Los nombres de campo no son palabras clave.
          if (key !== 'properties' && banned.includes(k)) seen.push(k);
          scan(v, k);
        }
      }
    };
    scan(LIBRARY_QUERY_JSON_SCHEMA);
    assert.deepEqual(seen, []);
  });

  it('el filtro vacío del cable cumple el esquema que viaja', () => {
    const properties = LIBRARY_QUERY_JSON_SCHEMA.properties as Record<string, JsonSchema>;
    assert.deepEqual(Object.keys(EMPTY_LIBRARY_QUERY_WIRE).sort(), Object.keys(properties).sort());
    assert.ok(
      (properties.sort.enum as string[]).includes(EMPTY_LIBRARY_QUERY_WIRE.sort),
      'sort "none" is in the enum',
    );
  });
});
