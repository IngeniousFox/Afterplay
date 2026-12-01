// QUE BLINDA: la mitad local de «Ask your library» — aplicar a la biblioteca
// y al Plan el filtro que devolvió el modelo (respuestas simuladas, sin red).
// El alcance (Library, Plan o los dos), la regla «sin dato no casa» (HLTB,
// notas, fecha de salida), Up next, los órdenes con nulos al final, el tope,
// los chips quitables, y cuándo se puede ofrecer «Open in Library» / «Open in
// Plan» sin enseñar allí otra lista distinta.
//
// QUE ES REAL Y QUE ES DOBLE: juegos como objetos literales a mano; todo lo
// demás real (funciones puras).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { EMPTY_LIBRARY_QUERY, type LibraryQuery } from '../../../../shared/askLibrary';
import type {
  GameListItem,
  PlannedGameExtras,
  PlannedGameListItem,
} from '../../../../shared/types';
import {
  applyLibraryQuery,
  askRejectionKind,
  type AskResults,
  describeQuery,
  looksLikePhrase,
  needsPlanExtras,
  toLibraryView,
  toPlanLens,
} from '../askLibrary';
import { lensFromNavigationState } from '../plan';

const NOW = new Date(2026, 10, 22);

const makeGame = (overrides: Partial<GameListItem> = {}): GameListItem => ({
  id: '1',
  igdbId: null,
  steamAppId: null,
  title: 'Game',
  coverUrl: null,
  heroUrl: null,
  genres: null,
  isEmulated: false,
  endless: false,
  releaseYear: null,
  totalHours: 0,
  addedAt: new Date(2020, 0, 1),
  promotedAt: null,
  hltbMain: null,
  hltbMainExtras: null,
  hltbCompletionist: null,
  executablePath: null,
  manualIterations: [],
  currentState: null,
  lastPlayedAt: null,
  isLive: false,
  liveSince: null,
  sessionCount: 0,
  ...overrides,
});

const makePlanned = (overrides: Partial<PlannedGameListItem> = {}): PlannedGameListItem => ({
  ...makeGame({ currentState: 'plan_to_play' }),
  planPinnedAt: null,
  ...overrides,
});

const extrasFor = (id: string, overrides: Partial<PlannedGameExtras> = {}): PlannedGameExtras => ({
  id,
  heroUrl: null,
  summary: null,
  planNote: null,
  releaseDate: null,
  releaseDatePrecision: null,
  ratingCritics: null,
  ratingCriticsCount: null,
  ratingUsers: null,
  ratingUsersCount: null,
  steamPositive: null,
  steamNegative: null,
  steamTags: null,
  ...overrides,
});

const q = (overrides: Partial<LibraryQuery>): LibraryQuery => ({
  ...EMPTY_LIBRARY_QUERY,
  ...overrides,
});

const ids = (games: GameListItem[]): string[] => games.map((game) => game.id);

// La biblioteca de los ejemplos.
const LIBRARY = [
  makeGame({
    id: 'stardew',
    title: 'Stardew Valley',
    genres: ['Simulator', 'Role-playing (RPG)'],
    currentState: 'on_hold',
    totalHours: 42,
    hltbMain: 52,
    releaseYear: 2016,
    lastPlayedAt: new Date(2026, 9, 1),
  }),
  makeGame({
    id: 'unpacking',
    title: 'Unpacking',
    genres: ['Simulator', 'Puzzle'],
    currentState: 'dropped',
    totalHours: 1.5,
    hltbMain: 3.5,
    releaseYear: 2021,
    lastPlayedAt: new Date(2026, 5, 1),
  }),
  makeGame({
    id: 'outer',
    title: 'Outer Wilds',
    genres: ['Adventure', 'Puzzle'],
    currentState: 'completed',
    totalHours: 22,
    hltbMain: 17,
    releaseYear: 2019,
    lastPlayedAt: new Date(2025, 0, 1),
  }),
  makeGame({
    id: 'never',
    title: 'Untouched Sim',
    genres: ['Simulator'],
    currentState: null,
    totalHours: 0,
    hltbMain: null,
    releaseYear: 2023,
  }),
];

const PLAN = [
  makePlanned({
    id: 'p-short',
    title: 'A Short Hike',
    genres: ['Adventure'],
    hltbMain: 2,
    releaseYear: 2019,
    addedAt: new Date(2024, 0, 1),
    planPinnedAt: new Date(2026, 0, 1),
  }),
  makePlanned({
    id: 'p-rpg',
    title: 'Sea of Stars',
    genres: ['Role-playing (RPG)'],
    hltbMain: 28,
    releaseYear: 2023,
    addedAt: new Date(2023, 0, 1),
  }),
  makePlanned({
    id: 'p-long',
    title: 'Baldur’s Gate 3',
    genres: ['Role-playing (RPG)'],
    hltbMain: 75,
    releaseYear: 2023,
    addedAt: new Date(2025, 0, 1),
  }),
  makePlanned({
    id: 'p-future',
    title: 'Hollow Knight: Silksong 2',
    genres: ['Adventure'],
    hltbMain: null,
    releaseYear: 2027,
    addedAt: new Date(2026, 0, 1),
  }),
];

const run = (
  query: LibraryQuery,
  planExtras: Map<string, PlannedGameExtras> | null = null,
): AskResults => applyLibraryQuery(query, { games: LIBRARY, planned: PLAN, planExtras, now: NOW });

describe('applyLibraryQuery', () => {
  it('«cosy, menos de 5 h, sin terminar»: géneros, HLTB y estados a la vez', () => {
    const result = run(
      q({
        scope: 'library',
        genres: ['Simulator'],
        statuses: ['playing', 'on_hold', 'dropped', 'unplayed'],
        hltbMain: { atLeast: null, under: 5 },
      }),
    );
    assert.deepEqual(ids(result.library), ['unpacking']);
    assert.deepEqual(result.plan, []);
  });

  it('«juegos que dejé a medias»: dropped y on_hold, por lo último jugado', () => {
    const result = run(q({ scope: 'library', statuses: ['dropped', 'on_hold'] }));
    assert.deepEqual(ids(result.library), ['stardew', 'unpacking']);
  });

  it('los estados de biblioteca nunca cuelan juegos del Plan', () => {
    const result = run(q({ scope: 'all', statuses: ['unplayed'] }));
    assert.deepEqual(ids(result.library), ['never']);
    assert.deepEqual(result.plan, []);
  });

  it('«RPG de menos de 30 h que tengo pendiente»: solo el Plan', () => {
    const result = run(
      q({ scope: 'plan', genres: ['Role-playing (RPG)'], hltbMain: { atLeast: null, under: 30 } }),
    );
    assert.deepEqual(result.library, []);
    assert.deepEqual(ids(result.plan), ['p-rpg']);
  });

  it('«algo corto para el finde»: en los dos sitios, del más corto al más largo', () => {
    const result = run(
      q({ scope: 'all', hltbMain: { atLeast: null, under: 12 }, sort: 'hltb-asc' }),
    );
    assert.deepEqual(ids(result.library), ['unpacking']);
    assert.deepEqual(ids(result.plan), ['p-short']);
  });

  it('sin tiempo de HLTB no se es corto ni largo', () => {
    const short = run(q({ hltbMain: { atLeast: null, under: 1000 } }));
    assert.ok(!ids(short.library).includes('never'));
    assert.ok(!ids(short.plan).includes('p-future'));
  });

  it('sin orden pedido: Library por lo último jugado y el Plan por lo que más espera', () => {
    const result = run(q({}));
    assert.deepEqual(ids(result.library), ['stardew', 'unpacking', 'outer', 'never']);
    assert.deepEqual(ids(result.plan), ['p-rpg', 'p-short', 'p-long', 'p-future']);
  });

  it('los nulos van al final en cualquier orden', () => {
    const result = run(q({ scope: 'plan', sort: 'hltb-desc' }));
    assert.deepEqual(ids(result.plan), ['p-long', 'p-rpg', 'p-short', 'p-future']);
  });

  it('Up next: solo los fijados del Plan; la biblioteca nunca está en Up next', () => {
    const result = run(q({ upNext: true }));
    assert.deepEqual(result.library, []);
    assert.deepEqual(ids(result.plan), ['p-short']);
  });

  it('ya salido / sin salir, con la fecha de los extras o el año', () => {
    const extras = new Map([
      [
        'p-short',
        extrasFor('p-short', { releaseDate: new Date(2019, 7, 20), releaseDatePrecision: 'day' }),
      ],
      [
        'p-rpg',
        extrasFor('p-rpg', { releaseDate: new Date(2026, 11, 20), releaseDatePrecision: 'day' }),
      ],
    ]);
    const unreleased = run(q({ scope: 'plan', released: false }), extras);
    assert.deepEqual(ids(unreleased.plan).sort(), ['p-future', 'p-rpg']);
    const out = run(q({ scope: 'plan', released: true }), extras);
    assert.deepEqual(ids(out.plan).sort(), ['p-long', 'p-short']);
  });

  it('nota mínima: sin notas no casa, y los de la biblioteca no tienen', () => {
    const extras = new Map([
      ['p-rpg', extrasFor('p-rpg', { ratingCritics: 88, ratingCriticsCount: 40 })],
      ['p-long', extrasFor('p-long', { ratingCritics: 70, ratingCriticsCount: 40 })],
    ]);
    const result = run(q({ minRating: 80 }), extras);
    assert.deepEqual(result.library, []);
    assert.deepEqual(ids(result.plan), ['p-rpg']);
  });

  it('horas jugadas, «sin empezar», década, título y tope', () => {
    assert.deepEqual(ids(run(q({ hoursPlayed: { atLeast: 20, under: null } })).library), [
      'stardew',
      'outer',
    ]);
    assert.deepEqual(ids(run(q({ scope: 'library', started: false })).library), ['never']);
    assert.deepEqual(
      ids(run(q({ scope: 'library', releaseYear: { from: 2010, to: 2019 } })).library),
      ['stardew', 'outer'],
    );
    assert.deepEqual(ids(run(q({ titleContains: 'stardew' })).library), ['stardew']);
    const limited = run(q({ sort: 'hours-desc', limit: 1 }));
    assert.deepEqual(ids(limited.library), ['stardew']);
    assert.equal(limited.plan.length, 1);
  });
});

describe('needsPlanExtras', () => {
  it('solo cuando el filtro usa la fecha exacta o las notas del Plan', () => {
    assert.equal(needsPlanExtras(q({ hltbMain: { atLeast: null, under: 5 } })), false);
    assert.equal(needsPlanExtras(q({ released: false })), true);
    assert.equal(needsPlanExtras(q({ sort: 'rating-desc' })), true);
    assert.equal(needsPlanExtras(q({ scope: 'library', minRating: 80 })), false);
  });
});

describe('describeQuery', () => {
  it('un chip por pieza, y quitar uno deja el resto', () => {
    const query = q({
      scope: 'plan',
      genres: ['Puzzle', 'Adventure'],
      hltbMain: { atLeast: null, under: 5 },
      releaseYear: { from: 2000, to: 2009 },
      sort: 'hltb-asc',
    });
    const chips = describeQuery(query);
    assert.deepEqual(
      chips.map((chip) => chip.label),
      ['Plan only', 'Puzzle', 'Adventure', 'Under 5h to beat', '2000s', 'Shortest first'],
    );
    const withoutPuzzle = chips[1].remove(query);
    assert.deepEqual(withoutPuzzle.genres, ['Adventure']);
    assert.equal(chips[0].remove(query).scope, 'all');
    assert.equal(chips[3].remove(query).hltbMain, null);
  });

  it('el filtro vacío no tiene chips', () => {
    assert.deepEqual(describeQuery(EMPTY_LIBRARY_QUERY), []);
  });
});

describe('toLibraryView', () => {
  it('traduce estados, géneros, tramos de horas, décadas, banderas y orden', () => {
    const view = toLibraryView(
      q({
        statuses: ['dropped'],
        genres: ['Puzzle'],
        hoursPlayed: { atLeast: null, under: 5 },
        started: true,
        releaseYear: { from: 2010, to: null },
        emulated: true,
        sort: 'hours-desc',
        titleContains: 'zelda',
      }),
    );
    assert.deepEqual(view, {
      search: 'zelda',
      filters: {
        statuses: ['dropped'],
        genres: ['Puzzle'],
        playtime: ['short'],
        eras: ['tens', 'now'],
        flags: ['emulated'],
        sort: 'hours-desc',
      },
    });
  });

  it('«sin empezar» es el tramo Untouched; sin orden, lo último jugado', () => {
    assert.deepEqual(toLibraryView(q({ started: false }))?.filters.playtime, ['none']);
    assert.equal(toLibraryView(q({}))?.filters.sort, 'last-played');
  });

  it('no se ofrece si Library no puede enseñar exactamente lo mismo', () => {
    assert.equal(toLibraryView(q({ scope: 'plan' })), null);
    assert.equal(toLibraryView(q({ hltbMain: { atLeast: null, under: 5 } })), null);
    assert.equal(toLibraryView(q({ hoursPlayed: { atLeast: 3, under: null } })), null);
    assert.equal(toLibraryView(q({ releaseYear: { from: 1990, to: 1999 } })), null);
    assert.equal(toLibraryView(q({ limit: 5 })), null);
    assert.equal(toLibraryView(q({ sort: 'hltb-asc' })), null);
    assert.equal(toLibraryView(q({ emulated: false })), null);
  });
});

describe('toPlanLens', () => {
  it('solo cuando la pregunta es ordenar el Plan, sin condiciones', () => {
    assert.equal(toPlanLens(q({ scope: 'plan', sort: 'hltb-asc' })), 'shortest');
    assert.equal(toPlanLens(q({ scope: 'plan', sort: 'rating-desc' })), 'best');
    assert.equal(toPlanLens(q({ scope: 'plan' })), 'oldest');
    assert.equal(toPlanLens(q({ scope: 'plan', genres: ['Puzzle'] })), null);
    assert.equal(toPlanLens(q({ scope: 'library' })), null);
    assert.equal(toPlanLens(q({ scope: 'plan', sort: 'hours-desc' })), null);
  });
});

describe('lensFromNavigationState', () => {
  it('solo acepta una lente que existe', () => {
    assert.equal(lensFromNavigationState({ lens: 'shortest' }), 'shortest');
    assert.equal(lensFromNavigationState({ lens: 'cheapest' }), null);
    assert.equal(lensFromNavigationState(null), null);
    assert.equal(lensFromNavigationState('shortest'), null);
  });
});

describe('looksLikePhrase', () => {
  it('varias palabras, o una sola que no casa con ningún título', () => {
    assert.equal(looksLikePhrase('cosy short games', 0), true);
    assert.equal(looksLikePhrase('hollow knight', 1), true);
    assert.equal(looksLikePhrase('hades', 1), false);
    assert.equal(looksLikePhrase('roguelikes', 0), true);
    assert.equal(looksLikePhrase('ab', 0), false);
    assert.equal(looksLikePhrase('   ', 0), false);
  });
});

describe('«Ask your library» rechazada: qué se dice (ARM-H14)', () => {
  const long = 'a'.repeat(301);
  it('más de 300 caracteres es «demasiado larga», no la red', () => {
    assert.equal(askRejectionKind(new Error('anything'), long), 'too-long');
    assert.equal(askRejectionKind(new Error('anything'), 'a'.repeat(300)), 'network');
  });

  it('la puerta del IPC rechazando no es la red', () => {
    const gate = new Error(
      'Error invoking remote method \'askLibrary:interpret\': IpcValidationError: IPC "askLibrary:interpret": invalid arguments (argument 0.text: Too big)',
    );
    assert.equal(askRejectionKind(gate, 'short'), 'rejected');
    assert.equal(askRejectionKind(new Error('net::ERR_INTERNET_DISCONNECTED'), 'short'), 'network');
  });
});
