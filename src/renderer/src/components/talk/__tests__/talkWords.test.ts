import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  TALK_ERROR_REASONS,
  type NotebookCall,
  type NotebookNote,
} from '../../../../../shared/companion';
import { markHot, splitHot, withoutMarks } from '../hotText';
import { parseBlocks, parseInline, settleTail } from '../markdown';
import { cutAtWord } from '../pace';
import {
  STAR_LANE_ZIGZAG,
  WATER_ZONE_TITLES,
  canTellWhy,
  inWrittenOrder,
  lanternLastLine,
  laneX,
  skySentence,
  tellWhyKey,
  waterZoneOf,
  waterZones,
} from '../shore/sky';
import { callsOf, notesOf } from '../refs';
import { createLiveStore, reduceLive, runningTalk } from '../useLiveTurns';
import {
  ERROR_ACTION_LABELS,
  VERDICT_HEADLINES,
  activityPhrase,
  errorCopy,
  lastPlayedShort,
  longDay,
  lookedAtLine,
  noteBefore,
  noteOrigin,
  relativeDay,
  rewordSummary,
} from '../words';

// Lo puro de la interfaz del compañero: palabras, el markdown mínimo, qué
// notas y pronósticos tocó una respuesta y el turno en vivo. Datos inventados.

const NOW = new Date(2026, 10, 26, 20, 0);
const note = (values: Partial<NotebookNote> = {}): NotebookNote => ({
  id: 'n1',
  text: 'Likes short loops.',
  section: 'pulls_you_in',
  originKind: 'talk',
  originDetail: null,
  originAt: new Date(2026, 8, 14),
  createdAt: new Date(2026, 8, 14),
  updatedAt: new Date(2026, 8, 14),
  previousText: null,
  replacedAt: null,
  confirmedAt: null,
  ...values,
});
const call = (values: Partial<NotebookCall> = {}): NotebookCall => ({
  id: 'c1',
  gameId: null,
  gameTitle: 'Invented Lantern',
  externalId: null,
  stance: 'will_like',
  statement: 'You will finish it.',
  madeAt: new Date(2026, 10, 1),
  resolution: 'open',
  resolvedAt: null,
  resolutionText: null,
  rewrittenNoteId: null,
  resolvedBy: null,
  followedUpAt: null,
  notPlayedSince: false,
  ...values,
});

describe('palabras del compañero', () => {
  it('fechas como las dice una persona', () => {
    assert.equal(longDay(new Date(2026, 8, 14), NOW), '14 September');
    assert.equal(longDay(new Date(2025, 8, 14), NOW), '14 September 2025');
    assert.equal(relativeDay(new Date(2026, 10, 26, 9), NOW), 'Today');
    assert.equal(relativeDay(new Date(2026, 10, 25, 23), NOW), 'Yesterday');
  });

  it('de dónde sale una nota y qué decía antes', () => {
    assert.equal(noteOrigin(note(), NOW), 'From our talk on 14 September');
    assert.equal(
      noteOrigin(note({ originKind: 'user' }), NOW),
      'You wrote this one yourself, 14 September',
    );
    assert.equal(noteBefore(note(), NOW), null);
    assert.equal(
      noteBefore(note({ previousText: 'Old.', replacedAt: new Date(2026, 10, 9) }), NOW),
      'Before 9 November it said:',
    );
  });

  it('el cielo: el carril de las estrellas y el orden en que se escribieron', () => {
    assert.deepEqual([0, 1, 2, 7].map(laneX), [10, 66, 28, 10]);
    for (const x of STAR_LANE_ZIGZAG) assert.ok(x >= 0 && x + 34 <= 128, String(x));
    const later = note({ id: 'b', createdAt: new Date(2026, 9, 1) });
    const first = note({ id: 'a', createdAt: new Date(2026, 8, 1) });
    assert.deepEqual(
      inWrittenOrder([later, first]).map((n) => n.id),
      ['a', 'b'],
    );
    assert.match(skySentence(0), /^Nothing yet\./);
    assert.match(skySentence(1), /^1 note,/);
    assert.match(skySentence(5), /^5 notes,/);
  });

  it('el agua del cielo: zonas, última línea y «Tell it why»', () => {
    const right = call({
      id: 'r',
      resolution: 'right',
      resolutionText: 'Five evenings.',
      resolvedBy: 'rule',
    });
    const wrong = call({ id: 'w', resolution: 'wrong', resolvedBy: 'rule' });
    const open = call({ id: 'o' });
    const older = call({ id: 'o2', madeAt: new Date(2026, 9, 1) });
    const aside = call({ id: 'x', notPlayedSince: true });
    assert.deepEqual([right, wrong, open, aside].map(waterZoneOf), [
      'city',
      'out',
      'water',
      'aside',
    ]);
    const zones = waterZones([aside, older, wrong, open]);
    assert.deepEqual(
      zones.map((zone) => [zone.zone, zone.calls.map((c) => c.id)]),
      [
        ['water', ['o', 'o2']],
        ['out', ['w']],
        ['aside', ['x']],
      ],
    );
    assert.equal(WATER_ZONE_TITLES.city, 'Reached the city');
    assert.deepEqual(lanternLastLine(right, NOW), {
      lead: 'Right.',
      tone: 'right',
      rest: 'Five evenings.',
    });
    assert.equal(
      lanternLastLine(
        call({ resolution: 'wrong', resolvedBy: 'user', resolvedAt: new Date(2026, 10, 20) }),
        NOW,
      ).rest,
      'You said so on 20 November.',
    );
    assert.equal(lanternLastLine(open, NOW).rest, 'Set on the water on 1 November');
    assert.equal(lanternLastLine(call({ madeAt: NOW }), NOW).rest, 'Set on the water tonight');
    assert.match(lanternLastLine(aside, NOW).rest, /so it is left out\.$/);
    assert.equal(canTellWhy(wrong), true);
    assert.equal(canTellWhy(call({ resolution: 'wrong', resolvedBy: 'user' })), false);
    assert.equal(canTellWhy({ ...wrong, followedUpAt: NOW }), false);
    assert.equal(canTellWhy(right), false);
    assert.equal(tellWhyKey(wrong), 'wrong:w');
  });

  it('el titular del veredicto: corto, uno por postura, sin el juego ni la frase', () => {
    assert.deepEqual(VERDICT_HEADLINES, {
      will_like: "You'll like this one.",
      wont_like: 'Probably not for you.',
      unsure: 'Could go either way.',
    });
    // Letra grande en una línea a 1000 px: unos 22 caracteres como mucho.
    for (const headline of Object.values(VERDICT_HEADLINES)) {
      assert.ok(headline.length <= 22, headline);
    }
    assert.equal(new Set(Object.values(VERDICT_HEADLINES)).size, 3);
  });

  it('lo que miró, en una frase, sin repetir y con tope', () => {
    assert.equal(lookedAtLine([]), null);
    assert.equal(
      lookedAtLine([
        'Searched the library for "lantern"',
        'Looked at Invented Lantern',
        'Read the notebook',
        'Read the notebook',
      ]),
      // Lo que sabe de ti son sus notas, no «the notebook» (la orilla).
      'Searched the library for "lantern", looked at Invented Lantern and read its notes.',
    );
    assert.equal(rewordSummary('Read the notebook'), 'Read its notes');
    assert.equal(
      activityPhrase({ engine: 'api-key', modelKnown: true, lastTool: 'Read the notebook' }),
      'Reading its notes…',
    );
    assert.match(lookedAtLine(['A one', 'B two', 'C three'], 2) ?? '', /and 1 more thing\.$/);
    // Nunca nombres de herramientas.
    assert.doesNotMatch(lookedAtLine(['Read the notebook']) ?? '', /_/);
  });

  it('cada fallo tiene su frase y, como mucho, una acción', () => {
    for (const reason of TALK_ERROR_REASONS) {
      const copy = errorCopy(reason);
      assert.ok(copy.text.length > 5, reason);
      if (copy.action) assert.ok(ERROR_ACTION_LABELS[copy.action], reason);
    }
    assert.equal(errorCopy('claude_signed_out').action, 'retry');
    assert.match(errorCopy('claude_signed_out').text, /`claude`/);
    assert.equal(errorCopy('no_key').action, 'settings_keys');
    assert.equal(errorCopy('refused').action, null);
  });
});

describe('markdown mínimo', () => {
  it('énfasis, código y enlaces que se quedan en su texto', () => {
    assert.deepEqual(
      parseInline('A **big** and *small* `x` [link](https://example.invalid) ![img](a.png)'),
      [
        { kind: 'text', text: 'A ' },
        { kind: 'strong', text: 'big' },
        { kind: 'text', text: ' and ' },
        { kind: 'em', text: 'small' },
        { kind: 'text', text: ' ' },
        { kind: 'code', text: 'x' },
        { kind: 'text', text: ' link img' },
      ],
    );
  });

  it('párrafos, listas y títulos; el HTML queda como texto', () => {
    const blocks = parseBlocks(
      '# Title\nFirst line\nsecond line\n\n- one\n- two\n\n1. a\n2. b\n\n<b>raw</b>',
    );
    assert.deepEqual(
      blocks.map((block) => block.kind),
      ['heading', 'p', 'ul', 'ol', 'p'],
    );
    const raw = blocks[4];
    assert.deepEqual(raw?.kind === 'p' ? raw.lines[0] : null, [
      { kind: 'text', text: '<b>raw</b>' },
    ]);
  });

  it('TLK-H13: un enlace con paréntesis en la dirección no deja un «)» suelto', () => {
    assert.deepEqual(
      parseInline(
        'See [Celeste (video game)](https://en.wikipedia.org/wiki/Celeste_(video_game)).',
      ),
      [{ kind: 'text', text: 'See Celeste (video game).' }],
    );
  });

  it('TLK-H13: una tabla es una tabla, con sus celdas', () => {
    const blocks = parseBlocks(
      'Compared:\n\n| Game | Released | Metascore |\n|---|:---:|---|\n| **Invented Kiln** | 2024 | 81 |\n| Invented Lantern | 2021 | 77 |\n\nThat is all.',
    );
    assert.deepEqual(
      blocks.map((block) => block.kind),
      ['p', 'table', 'p'],
    );
    const table = blocks[1];
    assert.ok(table?.kind === 'table');
    assert.deepEqual(
      table.header.map((cell) => cell.map((piece) => piece.text).join('')),
      ['Game', 'Released', 'Metascore'],
    );
    assert.equal(table.rows.length, 2);
    assert.deepEqual(table.rows[0]![0], [{ kind: 'strong', text: 'Invented Kiln' }]);
    assert.deepEqual(
      table.rows[1]!.map((cell) => cell.map((piece) => piece.text).join('')),
      ['Invented Lantern', '2021', '77'],
    );
    // Una barra suelta en un párrafo no es una tabla.
    assert.deepEqual(
      parseBlocks('Either this | or that').map((block) => block.kind),
      ['p'],
    );
  });

  // Lo que escribe el modelo de verdad: sin línea en blanco antes, dentro de
  // una lista, con la separadora alineada y llegando a trozos.
  const cellText = (cell: readonly { text: string }[]): string =>
    withoutMarks(cell.map((piece) => piece.text).join(''));
  const tableOf = (text: string): { header: string[]; rows: string[][] } | null => {
    const table = parseBlocks(text).find((block) => block.kind === 'table');
    if (table?.kind !== 'table') return null;
    return {
      header: table.header.map(cellText),
      rows: table.rows.map((row) => row.map(cellText)),
    };
  };
  const MODEL_TABLE =
    'Here are your three most played games:\n| Game | Hours |\n|:-----|------:|\n| **Gestalt** | 9h 12m |\n| Tetris Effect | 4h 5m |\n| Celeste | 2h 1m |\n\nWant more?';
  const EXPECTED = {
    header: ['Game', 'Hours'],
    rows: [
      ['Gestalt', '9h 12m'],
      ['Tetris Effect', '4h 5m'],
      ['Celeste', '2h 1m'],
    ],
  };

  it('TLK-H13: tablas sin línea en blanco, en una lista y con `|:-|-:|`', () => {
    assert.deepEqual(tableOf(MODEL_TABLE), EXPECTED);
    assert.deepEqual(
      tableOf('1. Your top games:\n   | Game | Hours |\n   |:-|-:|\n   | A | 1h |'),
      { header: ['Game', 'Hours'], rows: [['A', '1h']] },
    );
    assert.deepEqual(tableOf('Game | Hours\n:-: | -\nA | 1h'), {
      header: ['Game', 'Hours'],
      rows: [['A', '1h']],
    });
  });

  it('TLK-H13: con las marcas de los tramos calientes sigue siendo tabla', () => {
    // Un tramo empieza en cada línea: la marca queda pegada a su «|», también
    // en la separadora. Así se queda la respuesta en vivo al acabar.
    const stretches = [...MODEL_TABLE.matchAll(/\n/g)].map((match, id) => ({
      id: id + 1,
      from: (match.index ?? 0) + 1,
      born: 0,
    }));
    const marked = markHot(MODEL_TABLE, stretches);
    assert.notEqual(marked, MODEL_TABLE);
    assert.deepEqual(tableOf(marked), EXPECTED);
    // Las marcas siguen en el orden del texto (el tramo de cada celda).
    const table = parseBlocks(marked).find((block) => block.kind === 'table');
    assert.ok(table?.kind === 'table');
    const cursor = { hot: null as number | null };
    const ids = [...table.header, ...table.rows.flat()]
      .flatMap((cell) => cell.flatMap((piece) => splitHot(piece.text, cursor)))
      .map((part) => part.hot);
    assert.deepEqual(
      ids,
      [...ids].sort((a, b) => (a ?? 0) - (b ?? 0)),
    );
  });

  it('TLK-H13: una tabla que llega a trozos nunca se ve como texto con barras', () => {
    // Se pinta como en la app: cortado en palabras enteras (cutAtWord), con un
    // tramo caliente nuevo en cada corte.
    for (const size of [1, 2, 3, 5, 8, 13]) {
      const stretches: { id: number; from: number; born: number }[] = [];
      let before = 0;
      for (let painted = size; before < MODEL_TABLE.length; painted += size) {
        const cut = cutAtWord(MODEL_TABLE, painted);
        if (cut <= before) continue;
        stretches.push({ id: stretches.length + 1, from: before, born: 0 });
        before = cut;
        const prefix = MODEL_TABLE.slice(0, cut);
        const shown = settleTail(markHot(prefix, stretches));
        for (const block of parseBlocks(shown)) {
          if (block.kind !== 'p') continue;
          const words = block.lines.map((line) => cellText(line)).join('\n');
          assert.ok(!words.includes('|'), `trozos de ${size}, «${prefix}»: ${words}`);
        }
      }
      // Ya entera, con las marcas que se quedan: la tabla completa.
      assert.deepEqual(tableOf(markHot(MODEL_TABLE, stretches)), EXPECTED, `trozos de ${size}`);
    }
  });
});

describe('lo que tocó una respuesta', () => {
  it('cada nota una vez, con lo más fuerte que se hizo; las arrancadas no', () => {
    assert.deepEqual(
      notesOf([
        { kind: 'note', id: 'a', action: 'used' },
        { kind: 'note', id: 'a', action: 'rewritten' },
        { kind: 'note', id: 'b', action: 'added' },
        { kind: 'note', id: 'c', action: 'used' },
        { kind: 'note', id: 'c', action: 'removed' },
        { kind: 'call', id: 'x', action: 'recorded' },
      ]),
      [
        { id: 'a', kind: 'rewritten' },
        { id: 'b', kind: 'added' },
      ],
    );
    assert.deepEqual(
      callsOf([
        { kind: 'call', id: 'x', action: 'recorded' },
        { kind: 'call', id: 'y', action: 'resolved' },
      ]),
      ['x'],
    );
  });

  it('el turno en vivo sigue los eventos y no lo pisa uno viejo', () => {
    const base = { conversationId: 'c', turnId: 't1' };
    let turn = reduceLive(undefined, { ...base, type: 'started', engine: 'api-key' });
    turn = reduceLive(turn, { ...base, type: 'text', delta: 'Hel' });
    turn = reduceLive(turn, { ...base, type: 'text', delta: 'lo' });
    turn = reduceLive(turn, {
      ...base,
      type: 'tool',
      tool: 'plan',
      summary: 'Looked at the Plan',
      ok: true,
    });
    turn = reduceLive(turn, { ...base, type: 'note', kind: 'added', noteId: 'n' });
    const stale = reduceLive(turn, {
      conversationId: 'c',
      turnId: 'old',
      type: 'done',
      messageId: 'm0',
      usage: null,
    });
    assert.equal(stale, turn);
    turn = reduceLive(turn, { ...base, type: 'done', messageId: 'm1', usage: null });
    assert.equal(turn?.text, 'Hello');
    assert.equal(turn?.status, 'done');
    assert.equal(turn?.messageId, 'm1');
    assert.deepEqual(turn?.refs, [{ kind: 'note', id: 'n', action: 'added' }]);
    assert.equal(turn?.engine, 'api-key');
    assert.equal(turn?.refsBeforeText, 0, 'la nota llegó después del primer texto');
  });

  it('TLK-H20: el almacén de lo vivo sigue contando aunque nadie lo mire', () => {
    const store = createLiveStore();
    const base = { conversationId: 'c', turnId: 't1' };
    store.apply({ ...base, type: 'started', engine: 'api-key' });
    // Talk se desmonta (nadie suscrito) y el texto sigue llegando.
    store.apply({ ...base, type: 'text', delta: 'Still ' });
    store.apply({ ...base, type: 'text', delta: 'going' });
    let told = 0;
    const off = store.subscribe(() => told++);
    assert.equal(store.get().c?.status, 'running');
    assert.equal(store.get().c?.text, 'Still going');
    store.apply({ ...base, type: 'done', messageId: 'm1', usage: null });
    assert.equal(told, 1);
    off();
    store.clear('c');
    assert.equal(store.get().c, undefined);
  });

  it('las referencias de antes del primer texto son el titular', () => {
    const base = { conversationId: 'c', turnId: 't1' };
    let turn = reduceLive(undefined, { ...base, type: 'started', engine: 'local-claude' });
    turn = reduceLive(turn, { ...base, type: 'call', kind: 'recorded', callId: 'k' });
    assert.equal(turn?.refsBeforeText, null);
    turn = reduceLive(turn, { ...base, type: 'text', delta: 'Yes' });
    turn = reduceLive(turn, { ...base, type: 'note', kind: 'added', noteId: 'n' });
    turn = reduceLive(turn, { ...base, type: 'text', delta: ', it is.' });
    assert.equal(turn?.refsBeforeText, 1);
  });

  it('V13-5: «Last played» de un juego en Talk va por el día de juego', () => {
    const now = new Date(2026, 11, 2, 3, 40);
    // Jugado el miércoles 2 a las 03:07: es la noche del martes 1.
    assert.equal(lastPlayedShort(new Date(2026, 11, 2, 3, 7), now), '1 Dec');
    assert.equal(lastPlayedShort(new Date(2026, 11, 2, 10, 5), now), '2 Dec');
    // Un día sin hora (a medianoche) se queda en su fecha.
    assert.equal(lastPlayedShort(new Date(2026, 11, 2), now), '2 Dec');
    // 02:00 del 1 de enero: aún del año anterior, con su año.
    assert.equal(lastPlayedShort(new Date(2026, 0, 1, 2), now), '31 Dec 2025');
    assert.equal(lastPlayedShort(new Date(2025, 8, 9, 20), now), '9 Sep 2025');
  });

  it('V13-2: al entrar en Talk, la charla que está contestando', () => {
    const store = createLiveStore();
    store.apply({ conversationId: 'old', turnId: 't0', type: 'started', engine: 'api-key' });
    store.apply({ conversationId: 'old', turnId: 't0', type: 'done', messageId: 'm', usage: null });
    store.apply({ conversationId: 'now', turnId: 't1', type: 'started', engine: 'api-key' });
    const list = [
      { id: 'old', running: false },
      { id: 'now', running: true },
    ];
    // Lo vivo manda, aunque la lista aún no haya llegado.
    assert.equal(runningTalk(store.get(), null), 'now');
    store.apply({ conversationId: 'now', turnId: 't1', type: 'done', messageId: 'n', usage: null });
    // Sin nada vivo: lo que dice el main (la ventana se recargó)...
    assert.equal(runningTalk(store.get(), list), 'now');
    // ...y, sin lista aún, no se sabe; sin nada en marcha, ninguna.
    assert.equal(runningTalk(store.get(), null), undefined);
    assert.equal(runningTalk(store.get(), [{ id: 'old', running: false }]), null);
  });
});
