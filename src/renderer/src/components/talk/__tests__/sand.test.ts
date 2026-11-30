import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  foldGameTitle,
  type TalkMessageView,
  type TalkToolRecord,
} from '../../../../../shared/companion';
import {
  firstWords,
  sandCut,
  sandDone,
  sandGames,
  sandKept,
  igdbIdOf,
  sandOutsideGames,
  sandPages,
  sandShown,
  sandSteps,
} from '../sand';
import { pagesReadLine } from '../words';

// QUÉ BLINDA: lo que «On the sand» saca de TODA la charla (no solo de la
// última respuesta): sin repetir, lo más nuevo primero, el juego de la charla
// delante, las páginas con su sitio y algo que diga además, lo guardado sin lo
// quitado y las preguntas como pasos. Títulos y páginas inventados.

let position = 0;
const at = (minute: number): Date => new Date(2026, 10, 20, 21, minute);
const user = (id: string, text: string, minute = 0): TalkMessageView => ({
  id,
  position: position++,
  role: 'user',
  text,
  at: at(minute),
  toolsUsed: null,
  notesUsed: null,
  endedAs: null,
  attachments: null,
});
const reply = (id: string, tools: TalkToolRecord[], minute = 0): TalkMessageView => ({
  id,
  position: position++,
  role: 'assistant',
  text: 'An answer.',
  at: at(minute),
  toolsUsed: tools,
  notesUsed: null,
  endedAs: null,
  attachments: null,
});
const looked = (...games: [string, string][]): TalkToolRecord => ({
  tool: 'search_library',
  summary: 'Searched',
  games: games.map(([id, title]) => ({ id, title })),
});
const web = (...pages: [string, string][]): TalkToolRecord => ({
  tool: 'web_search',
  summary: 'Searched the web',
  sources: pages.map(([title, url]) => ({ title, url })),
});

describe('on the sand: los juegos', () => {
  it('el de la charla primero, luego de lo más nuevo a lo más viejo, sin repetir', () => {
    const messages = [
      user('u1', 'First?'),
      reply('a1', [looked(['g1', 'Glass Orchard'], ['g2', 'Quiet Harbour'])]),
      user('u2', 'Second?'),
      reply('a2', [looked(['g3', 'Salt Kiln'], ['g1', 'Glass Orchard'])]),
    ];
    assert.deepEqual(
      sandGames(messages, null, { id: 'g9', title: 'Paper Lighthouse' }).map((g) => g.id),
      ['g9', 'g3', 'g1', 'g2'],
    );
    // Lo vivo es lo más nuevo de todo.
    const live = { tools: [{ games: [{ id: 'g2', title: 'Quiet Harbour' }] }], refs: [] };
    assert.deepEqual(
      sandGames(messages, live, null).map((g) => g.id),
      ['g2', 'g3', 'g1'],
    );
  });
});

describe('on the sand: los juegos de fuera', () => {
  it('todos los que trajo la charla, lo más nuevo primero, sin repetir, en los dos formatos', () => {
    const named = (title: string): TalkToolRecord => ({
      tool: 'name_game',
      summary: `Noted ${title} as a game you don't have`,
      outside: { title },
    });
    const shown = (
      ...games: { title: string; id: string | null; cover?: string; where?: 'outside' | 'plan' }[]
    ): TalkToolRecord => ({
      tool: 'show_games',
      summary: `Showed you ${games.length} games`,
      shown: games.map((game) => ({
        where: game.where ?? 'outside',
        gameId: game.where === 'plan' ? 'p1' : null,
        externalId: game.id,
        title: game.title,
        year: 2024,
        genres: ['Adventure'],
        coverUrl: game.cover ?? null,
        why: 'Because.',
      })),
    });
    const messages = [
      user('u1', 'q'),
      // Una charla de antes de `show_games`: solo el título.
      reply('a1', [named('Saltmarsh Engine')]),
      user('u2', 'q'),
      reply('a2', [
        shown(
          { title: 'Tin Cathedral', id: 'igdb:7', cover: 'https://images.example.invalid/7.jpg' },
          { title: 'Glass Orchard', id: 'igdb:8' },
          { title: 'Invented Harbor', id: null, where: 'plan' },
        ),
      ]),
    ];
    assert.deepEqual(
      sandOutsideGames(messages, null).map((game) => [
        game.key,
        game.title,
        game.igdbId,
        game.coverUrl,
      ]),
      [
        ['igdb:7', 'Tin Cathedral', 7, 'https://images.example.invalid/7.jpg'],
        ['igdb:8', 'Glass Orchard', 8, null],
        ['title:saltmarsh engine', 'Saltmarsh Engine', null, null],
      ],
    );
    // Lo vivo es lo más nuevo; el mismo juego por título no se repite.
    const live = {
      tools: [shown({ title: 'saltmarsh ENGINE', id: 'igdb:9' })],
      refs: [],
    };
    assert.deepEqual(
      sandOutsideGames(messages, live).map((game) => game.key),
      ['igdb:9', 'igdb:7', 'igdb:8'],
    );
    assert.deepEqual(sandOutsideGames([user('u1', 'q'), reply('a1', [])], null), []);
    assert.equal(igdbIdOf('igdb:12'), 12);
    assert.equal(igdbIdOf('steam:12'), null);
  });

  it('se decide «ya está en Afterplay» con el mismo plegado que la búsqueda de títulos', () => {
    assert.equal(
      foldGameTitle("Keeper's Lantern: Part-Two"),
      foldGameTitle('keepers lantern part two'),
    );
    assert.equal(foldGameTitle('Éclair Tide'), foldGameTitle('eclair tide'));
    assert.notEqual(foldGameTitle('Glass Orchard'), foldGameTitle('Glass Orchard Deluxe'));
  });
});

describe('on the sand: las páginas', () => {
  it('una fila por dirección, lo más nuevo primero, con todas las respuestas que la leyeron', () => {
    const messages = [
      user('u1', 'q'),
      reply('a1', [
        web(
          ['Old page about tides', 'https://www.example.com/tides'],
          ['A', 'https://example.org/a'],
        ),
      ]),
      user('u2', 'q'),
      reply('a2', [web(['Tides again', 'https://www.example.com/tides'])]),
    ];
    const pages = sandPages(messages);
    assert.deepEqual(
      pages.map((p) => [p.site, p.detail, p.from]),
      [
        ['example.com', 'Tides again', ['a2', 'a1']],
        ['example.org', 'A', ['a1']],
      ],
    );
  });

  it('sin título que diga algo (vacío o el sitio), el camino; nada más que http/https', () => {
    const pages = sandPages([
      user('u1', 'q'),
      reply('a1', [
        web(
          ['example.net', 'https://example.net/guides/salt%20kiln/'],
          ['', 'https://www.example.com/'],
          ['www.example.org', 'https://example.org/?page=2'],
          ['Not a page', 'ftp://example.com/file'],
          ['Broken', 'not a url'],
        ),
      ]),
    ]);
    assert.deepEqual(
      pages.map((p) => [p.site, p.detail]),
      [
        ['example.net', '/guides/salt kiln'],
        ['example.com', ''],
        ['example.org', '?page=2'],
      ],
    );
  });

  it('el chip lo dice en singular y en plural', () => {
    assert.equal(pagesReadLine(1), '1 page read, listed on the sand');
    assert.equal(pagesReadLine(7), '7 pages read, listed on the sand');
  });
});

describe('on the sand: lo guardado', () => {
  it('notas escritas o reescritas y pronósticos hechos o resueltos, sin las quitadas, una vez', () => {
    const ref = (
      kind: 'note' | 'call',
      id: string,
      action: 'used' | 'added' | 'rewritten' | 'removed' | 'recorded' | 'resolved',
    ): TalkToolRecord => ({ tool: 'x', summary: 'x', ref: { kind, id, action } });
    const messages = [
      user('u1', 'q'),
      reply('a1', [
        ref('note', 'n1', 'added'),
        ref('note', 'n2', 'added'),
        ref('call', 'c1', 'recorded'),
        ref('note', 'n3', 'used'),
      ]),
      user('u2', 'q'),
      reply('a2', [ref('note', 'n2', 'removed'), ref('note', 'n1', 'rewritten')]),
    ];
    assert.deepEqual(sandKept(messages, null), [
      { kind: 'note', id: 'n1', action: 'rewritten' },
      { kind: 'call', id: 'c1', action: 'recorded' },
    ]);
    // Lo vivo, delante.
    const live = {
      tools: [],
      refs: [{ kind: 'call' as const, id: 'c2', action: 'resolved' as const }],
    };
    assert.deepEqual(sandKept(messages, live)[0], { kind: 'call', id: 'c2', action: 'resolved' });
  });
});

describe('on the sand: los pasos y cuándo sale', () => {
  it('las preguntas en orden, con sus primeras palabras', () => {
    const steps = sandSteps([
      user('u1', 'Is Glass Orchard any good?', 4),
      reply('a1', []),
      user('u2', 'And   how long is it?', 9),
    ]);
    assert.deepEqual(
      steps.map((s) => [s.id, s.text, s.at.getMinutes()]),
      [
        ['u1', 'Is Glass Orchard any good?', 4],
        ['u2', 'And   how long is it?', 9],
      ],
    );
    assert.equal(firstWords('And   how long is it?'), 'And how long is it?');
    const long = firstWords('word '.repeat(40));
    assert.ok(long.length <= 65 && long.endsWith('…'), long);
  });

  it('un grupo largo enseña seis: los primeros; los pasos, los seis últimos y en orden', () => {
    const rows = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    assert.deepEqual(sandCut(rows, false, 'start'), [1, 2, 3, 4, 5, 6]);
    assert.deepEqual(sandCut(rows, false, 'end'), [4, 5, 6, 7, 8, 9]);
    // «Show all N»: todos, en orden (los de antes, encima).
    assert.deepEqual(sandCut(rows, true, 'end'), rows);
    assert.deepEqual(sandCut([1, 2, 3], false, 'end'), [1, 2, 3]);
  });

  it('sale con algo traído o con tres preguntas; si no, la charla va sola', () => {
    assert.equal(sandShown(0, 2), false);
    assert.equal(sandShown(0, 3), true);
    assert.equal(sandShown(1, 1), true);
  });
});

describe('on the sand: lo hecho en esta charla', () => {
  const hand = (
    kind: 'add_to_plan' | 'pin' | 'status',
    state: 'done' | 'undone' | 'proposed' | 'accepted' | 'declined',
    title: string,
  ): TalkToolRecord => ({
    tool: kind === 'status' ? 'propose_status' : kind === 'pin' ? 'pin_up_next' : 'add_to_plan',
    summary: 'x',
    action: {
      kind,
      gameId: `id-${title}`,
      title,
      detail: kind === 'status' ? 'Beaten' : null,
      state,
    },
  });

  it('lo más reciente primero; lo deshecho sale; las propuestas solo si se aceptaron', () => {
    const messages = [
      user('u1', 'add two'),
      reply('a1', [
        hand('add_to_plan', 'done', 'Invented Kiln'),
        hand('pin', 'undone', 'Invented Kiln'),
      ]),
      user('u2', 'I beat it'),
      reply('a2', [
        hand('status', 'proposed', 'Invented Harbor'),
        hand('status', 'declined', 'Invented Quarry'),
        hand('status', 'accepted', 'Invented Orchard'),
      ]),
    ];
    assert.deepEqual(
      sandDone(messages).map((item) => [item.messageId, item.action.kind, item.action.state]),
      [
        ['a2', 'status', 'accepted'],
        ['a1', 'pin', 'undone'],
        ['a1', 'add_to_plan', 'done'],
      ],
    );
    assert.deepEqual(sandDone([user('u', 'hi'), reply('a', [looked(['g', 'Invented Kiln'])])]), []);
  });
});
