import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  talkCoverOf,
  type NotebookCall,
  type TalkConversationSummary,
  type TalkShownGame,
} from '../../../../../shared/companion';
import {
  charsLeftLine,
  dayMark,
  dayPhrase,
  groupLabel,
  groupTalks,
  lookedGames,
  markRanges,
  newDay,
  openingBoxes,
  repeatedTitles,
  startedLineOf,
  starterBox,
} from '../desk';

// El escritorio de Talk (fase 4): cómo se agrupan las charlas, qué dice cada
// caja de la apertura, los separadores de día y las marcas de la búsqueda.

// Un jueves a media tarde.
const NOW = new Date(2026, 10, 26, 18, 0);
const daysAgo = (days: number): Date => new Date(2026, 10, 26 - days, 12, 0);

const talk = (id: string, at: Date): TalkConversationSummary => ({
  id,
  title: id,
  createdAt: at,
  lastActivityAt: at,
  gameId: null,
  cover: null,
  engine: 'api-key',
  model: null,
  running: false,
});

describe('la carátula de una charla en la lista', () => {
  const shown = (where: 'library' | 'outside', title: string): TalkShownGame => ({
    where,
    gameId: where === 'outside' ? null : `id-${title}`,
    externalId: null,
    title,
    year: null,
    genres: [],
    coverUrl: where === 'outside' ? `https://covers.invalid/${title}.jpg` : null,
    why: '',
  });

  it('la de su juego, si nació de uno', () => {
    assert.deepEqual(
      talkCoverOf({ id: 'g1', title: 'Invented Lantern' }, [
        [{ shown: [shown('outside', 'Kiln')] }],
      ]),
      { gameId: 'g1', title: 'Invented Lantern', coverUrl: null },
    );
  });

  it('si no, el primero que puso delante, sea tuyo o de fuera', () => {
    assert.deepEqual(
      talkCoverOf(null, [
        [{ games: [{ id: 'looked', title: 'Looked' }] }],
        [{ shown: [shown('outside', 'Kiln'), shown('library', 'Harbor')] }],
      ]),
      { gameId: null, title: 'Kiln', coverUrl: 'https://covers.invalid/Kiln.jpg' },
    );
    assert.deepEqual(talkCoverOf(null, [[{ shown: [shown('library', 'Harbor')] }]]), {
      gameId: 'id-Harbor',
      title: 'Harbor',
      coverUrl: null,
    });
  });

  it('el de fuera por el que se preguntó va antes, con la portada que trajo', () => {
    assert.deepEqual(
      talkCoverOf(null, [
        [{ shown: [shown('library', 'Harbor')] }, { outside: { title: ' Kiln ' } }],
        [{ shown: [shown('outside', 'kiln!')] }],
      ]),
      { gameId: null, title: 'Kiln', coverUrl: 'https://covers.invalid/kiln!.jpg' },
    );
    assert.deepEqual(talkCoverOf(null, [[{ outside: { title: 'B' } }]]), {
      gameId: null,
      title: 'B',
      coverUrl: null,
    });
  });

  it('sin ninguno delante, el primero que miró', () => {
    assert.deepEqual(talkCoverOf(null, [[{}, { games: [{ id: 'a', title: 'A' }] }]]), {
      gameId: 'a',
      title: 'A',
      coverUrl: null,
    });
    assert.equal(talkCoverOf(null, [[{}], []]), null);
  });
});

const call = (overrides: Partial<NotebookCall>): NotebookCall => ({
  id: 'c1',
  gameId: 'g1',
  gameTitle: 'Invented Ember',
  externalId: null,
  stance: 'will_like',
  statement: 'You will sink weeks into it.',
  madeAt: daysAgo(20),
  resolution: 'wrong',
  resolvedAt: daysAgo(5),
  resolutionText: null,
  rewrittenNoteId: null,
  resolvedBy: 'rule',
  followedUpAt: null,
  notPlayedSince: false,
  ...overrides,
});

describe('las charlas por tiempo', () => {
  it('Today, Yesterday, This week y luego meses, con el año solo si no es este', () => {
    assert.equal(groupLabel(daysAgo(0), NOW), 'Today');
    assert.equal(groupLabel(daysAgo(1), NOW), 'Yesterday');
    assert.equal(groupLabel(daysAgo(6), NOW), 'This week');
    assert.equal(groupLabel(daysAgo(7), NOW), 'November');
    assert.equal(groupLabel(new Date(2026, 9, 3), NOW), 'October');
    assert.equal(groupLabel(new Date(2025, 9, 3), NOW), 'October 2025');
  });

  it('agrupa en orden sin repetir etiquetas seguidas', () => {
    const groups = groupTalks(
      [talk('a', daysAgo(0)), talk('b', daysAgo(0)), talk('c', daysAgo(3)), talk('d', daysAgo(40))],
      NOW,
    );
    assert.deepEqual(
      groups.map((group) => [group.label, group.talks.map((t) => t.id)]),
      [
        ['Today', ['a', 'b']],
        ['This week', ['c']],
        ['October', ['d']],
      ],
    );
  });
});

describe('las cajas de la apertura', () => {
  it('cada una con su pregunta, un dato callado y la etiqueta de su tipo', () => {
    const finished = starterBox(
      {
        kind: 'finished',
        gameId: 'k',
        gameTitle: 'Invented Kiln',
        fact: { finishedAt: daysAgo(4) },
      },
      NOW,
    );
    assert.equal(finished.question, 'What should I play after Invented Kiln?');
    assert.equal(finished.fact, 'Finished on Sunday');
    assert.equal(finished.tag, 'What next');
    const playing = starterBox(
      {
        kind: 'playing',
        gameId: 'l',
        gameTitle: 'Invented Lantern',
        fact: { lastPlayedAt: daysAgo(1) },
      },
      NOW,
    );
    assert.equal(playing.question, 'Stuck in Invented Lantern? Tell me where.');
    assert.equal(playing.fact, 'Played yesterday');
    assert.equal(playing.kind, 'game');
    const plan = starterBox({ kind: 'plan', fact: { planCount: 12 } }, NOW);
    assert.deepEqual(plan, {
      key: 'plan',
      kind: 'ask',
      question: 'Which one from my Plan should go next?',
      fact: '12 games in your Plan',
      tag: 'Your Plan',
    });
    const soon = new Date(2026, 11, 5);
    const fromPlan = starterBox(
      {
        kind: 'release',
        gameId: 'h',
        gameTitle: 'Invented Harbor',
        fact: { releaseDate: soon, days: 9 },
      },
      NOW,
    );
    assert.equal(fromPlan.kind, 'game');
    assert.equal(fromPlan.question, 'Invented Harbor is out in 9 days. Worth it?');
    assert.equal(fromPlan.fact, 'Out on 5 December');
    const fromRadar = starterBox(
      {
        kind: 'release',
        gameId: null,
        gameTitle: 'Invented Sequel',
        fact: { releaseDate: soon, days: 1 },
      },
      NOW,
    );
    assert.equal(fromRadar.kind, 'ask');
    assert.equal(fromRadar.question, 'Invented Sequel is out tomorrow. Worth it?');
    const month = starterBox(
      { kind: 'month', fact: { month: new Date(2026, 10, 1), sessions: 1 } },
      NOW,
    );
    assert.equal(month.question, 'How was my November?');
    assert.equal(month.fact, '1 session');
    const discover = starterBox({ kind: 'discover' }, NOW);
    assert.equal(discover.question, "Find me something I don't have.");
    assert.equal(discover.fact, null);
    const notebook = starterBox({ kind: 'notebook', fact: { noteCount: 14 } }, NOW);
    assert.equal(notebook.question, 'What have you learned about me?');
    assert.equal(notebook.fact, '14 entries');
  });

  it('un pronóstico fallado va primero, y su juego no se repite', () => {
    const boxes = openingBoxes(
      [
        {
          kind: 'playing',
          gameId: 'g1',
          gameTitle: 'Invented Ember',
          fact: { lastPlayedAt: daysAgo(1) },
        },
        { kind: 'plan', fact: { planCount: 3 } },
        { kind: 'discover' },
      ],
      [call({})],
      NOW,
    );
    assert.deepEqual(
      boxes.map((box) => box.key),
      ['wrong:c1', 'plan', 'discover'],
    );
    assert.equal(boxes[0]!.fact, 'It was wrong about Invented Ember. Tell it why?');
    // Un pronóstico sin juego de la biblioteca no tiene caja.
    assert.equal(openingBoxes([], [call({ gameId: null })], NOW).length, 0);
  });

  it('los días dichos como una persona', () => {
    assert.equal(dayPhrase(daysAgo(0), NOW), 'today');
    assert.equal(dayPhrase(daysAgo(2), NOW), 'on Tuesday');
    assert.equal(dayPhrase(daysAgo(30), NOW), 'on 27 October');
    assert.equal(dayPhrase(new Date(2025, 0, 2), NOW), 'on 2 January 2025');
  });
});

describe('el hilo', () => {
  it('un separador solo cuando cambia el día', () => {
    assert.equal(newDay(null, daysAgo(0)), false);
    assert.equal(newDay(daysAgo(0), new Date(2026, 10, 26, 23, 0)), false);
    assert.equal(newDay(daysAgo(1), daysAgo(0)), true);
    assert.equal(dayMark(daysAgo(1), NOW), 'Yesterday');
    assert.equal(dayMark(daysAgo(3), NOW), 'Monday');
    assert.equal(dayMark(daysAgo(30), NOW), 'Tuesday 27 October');
  });

  it('las carátulas de lo que miró, sin repetir y en orden', () => {
    assert.deepEqual(
      lookedGames([
        {
          games: [
            { id: 'a', title: 'A' },
            { id: 'b', title: 'B' },
          ],
        },
        {},
        {
          games: [
            { id: 'b', title: 'B' },
            { id: 'c', title: 'C' },
          ],
        },
      ]).map((game) => game.id),
      ['a', 'b', 'c'],
    );
  });

  it('cuánto queda solo cerca del tope', () => {
    assert.equal(charsLeftLine(100, 8000), null);
    assert.equal(charsLeftLine(7700, 8000), '300 characters left.');
    assert.equal(charsLeftLine(7999, 8000), '1 character left.');
    assert.equal(charsLeftLine(8000, 8000), 'No characters left.');
  });
});

describe('lo que casó en la búsqueda', () => {
  it('trocea el texto en lo marcado y lo que no', () => {
    assert.deepEqual(markRanges('A café crème', [{ start: 2, end: 6 }]), [
      { text: 'A ', hit: false },
      { text: 'café', hit: true },
      { text: ' crème', hit: false },
    ]);
    assert.deepEqual(markRanges('abc', []), [{ text: 'abc', hit: false }]);
    // Rangos fuera del texto no rompen nada.
    assert.deepEqual(markRanges('abc', [{ start: 1, end: 99 }]), [
      { text: 'a', hit: false },
      { text: 'bc', hit: true },
    ]);
  });
});

describe('TLK-H17: charlas que se llaman igual', () => {
  it('solo los títulos repetidos llevan cuándo empezó cada una', () => {
    const repeated = repeatedTitles([
      { title: 'What should I play next?' },
      { title: 'How was my month?' },
      { title: 'What should I play next?' },
    ]);
    assert.deepEqual([...repeated], ['What should I play next?']);
  });

  it('hoy, la hora; otro día, el día y la hora', () => {
    const now = new Date(2026, 11, 2, 22, 0);
    assert.equal(startedLineOf(new Date(2026, 11, 2, 21, 4), now, '24h'), 'Started 21:04');
    assert.equal(
      startedLineOf(new Date(2026, 10, 28, 9, 5), now, '24h'),
      'Started 28 Nov 2026, 09:05',
    );
  });
});
