import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { NotebookCall, NotebookNote } from '../../../../../shared/companion';
import { growHot, HOT_COOL_MS, HOT_JOIN_MS, markHot, splitHot } from '../hotText';
import { parseBlocks, settleTail } from '../markdown';
import {
  BOX_W,
  layoutCamp,
  lookedSlots,
  ringReach,
  ringSlots,
  SHORE_WIDE,
  subjectSlot,
} from '../shore/campLayout';
import { openingWords } from '../shore/opening';
import { rowLightOf, type RowLight } from '../shore/rowLight';
import {
  LOOK_UP_CLEAR,
  notesCount,
  placeStars,
  STAR_SPOTS,
  starBrightness,
  starStaleLine,
} from '../shore/stars';
import {
  callsLine,
  lanternStateLine,
  lanternStateOf,
  placeLanterns,
  type PlacedLantern,
} from '../shore/water';

// La orilla de Talk: las estrellas, los farolillos, la luz de las charlas, las
// cajas en la arena, las palabras de la apertura y el texto que sale templado.

// Un jueves, 26 de noviembre de 2026, a media tarde.
const NOW = new Date(2026, 10, 26, 18, 0);
const daysAgo = (days: number): Date => new Date(2026, 10, 26 - days, 12, 0);

const note = (values: Partial<NotebookNote> = {}): NotebookNote => ({
  id: 'n1',
  text: 'Short evenings.',
  section: 'pulls_you_in',
  originKind: 'talk',
  originDetail: null,
  originAt: daysAgo(20),
  createdAt: daysAgo(20),
  updatedAt: daysAgo(20),
  previousText: null,
  replacedAt: null,
  confirmedAt: null,
  ...values,
});

const call = (values: Partial<NotebookCall> = {}): NotebookCall => ({
  id: 'c1',
  gameId: 'g1',
  gameTitle: 'Invented Lantern',
  externalId: null,
  stance: 'will_like',
  statement: 'You will finish it.',
  madeAt: daysAgo(3),
  resolution: 'open',
  resolvedAt: null,
  resolutionText: null,
  rewrittenNoteId: null,
  resolvedBy: null,
  followedUpAt: null,
  notPlayedSince: false,
  ...values,
});

describe('las estrellas', () => {
  it('cada nota en su sitio por orden de escritura; una nueva no mueve a las demás', () => {
    const notes = [
      note({ id: 'b', createdAt: daysAgo(10) }),
      note({ id: 'a', createdAt: daysAgo(30) }),
      note({ id: 'w', section: 'wears_you_out' }),
    ];
    const before = placeStars(notes);
    assert.deepEqual(
      before.pulls_you_in.map((star) => star.note.id),
      ['a', 'b'],
    );
    const after = placeStars([...notes, note({ id: 'c', createdAt: daysAgo(1) })]);
    assert.deepEqual(after.pulls_you_in[0]!.spot, before.pulls_you_in[0]!.spot);
    assert.deepEqual(after.pulls_you_in[1]!.spot, before.pulls_you_in[1]!.spot);
    assert.equal(after.pulls_you_in[2]!.note.id, 'c');
    assert.equal(after.wears_you_out.length, 1);
    assert.equal(after.where_you_are.length, 0);
  });

  it('pasado el último sitio, la nota no tiene estrella', () => {
    const many = Array.from({ length: 12 }, (_, index) =>
      note({ id: `n${index}`, createdAt: daysAgo(40 - index) }),
    );
    const placed = placeStars(many).pulls_you_in;
    assert.equal(placed.length, STAR_SPOTS.pulls_you_in.length);
    assert.equal(placed.at(-1)!.note.id, `n${STAR_SPOTS.pulls_you_in.length - 1}`);
  });

  it('las tres constelaciones, una al lado de otra y dentro del cielo', () => {
    const right = (spots: readonly { x: number }[]): number => Math.max(...spots.map((s) => s.x));
    const left = (spots: readonly { x: number }[]): number => Math.min(...spots.map((s) => s.x));
    assert.ok(right(STAR_SPOTS.pulls_you_in) < left(STAR_SPOTS.wears_you_out));
    assert.ok(right(STAR_SPOTS.wears_you_out) < left(STAR_SPOTS.where_you_are));
    for (const spots of Object.values(STAR_SPOTS)) {
      for (const spot of spots) {
        assert.ok(spot.x > 20 && spot.x < 98 && spot.y >= 10 && spot.y <= 62);
        // Lejos de la pestaña de «Look up», que cuelga en el centro.
        assert.ok(spot.x < LOOK_UP_CLEAR.from || spot.x > LOOK_UP_CLEAR.to, `${spot.x}`);
      }
    }
  });

  it('el brillo: reciente, normal o apagándose (cuando ya pregunta)', () => {
    assert.equal(
      starBrightness(note({ createdAt: daysAgo(3), updatedAt: daysAgo(3) }), NOW),
      'bright',
    );
    assert.equal(starBrightness(note({ confirmedAt: daysAgo(10) }), NOW), 'bright');
    assert.equal(
      starBrightness(note({ replacedAt: daysAgo(2), updatedAt: daysAgo(2) }), NOW),
      'bright',
    );
    assert.equal(starBrightness(note(), NOW), 'steady');
    assert.equal(
      starBrightness(note({ updatedAt: daysAgo(45), createdAt: daysAgo(45) }), NOW),
      'dim',
    );
    assert.equal(starStaleLine(note(), NOW), null);
    assert.equal(
      starStaleLine(
        note({ updatedAt: new Date(2026, 5, 3), createdAt: new Date(2026, 5, 3) }),
        NOW,
      ),
      'Not checked since June',
    );
    assert.equal(
      starStaleLine(
        note({ updatedAt: new Date(2025, 5, 3), createdAt: new Date(2025, 5, 3) }),
        NOW,
      ),
      'Not checked since June 2025',
    );
  });

  it('la cuenta', () => {
    assert.equal(notesCount(0), 'No notes yet');
    assert.equal(notesCount(1), '1 note');
    assert.equal(notesCount(11), '11 notes');
  });
});

describe('los farolillos', () => {
  it('abiertos en medio, el más nuevo más cerca; acertados bajo su edificio; fallados aquí', () => {
    const calls = [
      call({ id: 'old', madeAt: daysAgo(9) }),
      call({ id: 'new', madeAt: daysAgo(1) }),
      call({ id: 'right', resolution: 'right', gameId: 'g7' }),
      call({ id: 'away', resolution: 'right', gameId: null }),
      call({ id: 'wrong', resolution: 'wrong' }),
      call({ id: 'aside', notPlayedSince: true }),
    ];
    const placed = placeLanterns(calls, (gameId) => (gameId === 'g7' ? 40 : null));
    const at = (id: string): PlacedLantern => placed.find((item) => item.call.id === id)!;
    assert.equal(placed.length, 5);
    assert.equal(
      placed.some((item) => item.call.id === 'aside'),
      false,
    );
    assert.ok(at('new').y > at('old').y);
    assert.equal(at('right').state, 'home');
    assert.equal(at('right').x, 40);
    assert.ok(at('away').x > 70);
    assert.ok(at('right').y < at('new').y);
    assert.equal(at('wrong').state, 'out');
    assert.ok(at('wrong').y > at('new').y);
  });

  it('el estado de cada uno', () => {
    assert.equal(lanternStateOf(call()), 'open');
    assert.equal(lanternStateOf(call({ notPlayedSince: true })), null);
    assert.equal(lanternStateOf(call({ resolution: 'right' })), 'home');
    assert.equal(lanternStateOf(call({ resolution: 'wrong' })), 'out');
  });

  it('la línea de sus pronósticos, sin las partes a cero', () => {
    assert.equal(
      callsLine({ open: 3, right: 2, wrong: 1 }),
      'Its calls: 3 on the water, 2 reached the city, 1 went out',
    );
    assert.equal(callsLine({ open: 0, right: 2, wrong: 0 }), 'Its calls: 2 reached the city');
    assert.equal(callsLine({ open: 0, right: 0, wrong: 0 }), null);
  });

  it('la línea de estado de un farolillo', () => {
    assert.equal(
      lanternStateLine(call({ madeAt: NOW }), NOW),
      'On the water since tonight. It reaches the city if it was right.',
    );
    assert.equal(
      lanternStateLine(call({ madeAt: daysAgo(1) }), NOW),
      'On the water since yesterday. It reaches the city if it was right.',
    );
    assert.equal(
      lanternStateLine(call({ madeAt: daysAgo(6) }), NOW),
      'On the water since 20 November. It reaches the city if it was right.',
    );
    assert.equal(
      lanternStateLine(
        call({ resolution: 'right', resolutionText: 'You finished it in 7 h.' }),
        NOW,
      ),
      'Reached the city. You finished it in 7 h.',
    );
    assert.equal(
      lanternStateLine(call({ resolution: 'wrong', resolutionText: 'You dropped it.' }), NOW),
      'Went out. You dropped it.',
    );
    assert.match(lanternStateLine(call({ stance: 'unsure' }), NOW), /Left open on purpose\.$/);
  });
});

describe('la luz de cada charla', () => {
  const at = (days: number, more: { answering?: boolean; unread?: boolean } = {}): RowLight =>
    rowLightOf({
      lastActivityAt: daysAgo(days),
      now: NOW,
      answering: false,
      unread: false,
      ...more,
    });

  it('cuanto más lejos, menos brilla', () => {
    assert.equal(at(0), 'bright');
    assert.equal(at(1), 'orange');
    assert.equal(at(3), 'dull');
    assert.equal(at(6), 'dull');
    assert.equal(at(7), 'grey');
  });

  it('la que contesta late; la que acabó sin verla se queda encendida', () => {
    assert.equal(at(40, { answering: true }), 'pulse');
    assert.equal(at(40, { unread: true }), 'bright');
  });
});

describe('las cajas en la arena', () => {
  it('en una charla, a la derecha y más grande con la ventana', () => {
    const small = layoutCamp({
      mode: 'talk',
      width: 1280,
      height: 500,
      nights: 272,
      column: 384,
      top: 0,
      ring: 0,
    });
    const big = layoutCamp({
      mode: 'talk',
      width: 2000,
      height: 760,
      nights: 272,
      column: 600,
      top: 0,
      ring: 0,
    });
    assert.equal(small.hidden, false);
    assert.ok(small.x > 1280 - 384);
    assert.ok(big.scale > small.scale);
    // El grupo entero (la caja del juego y las seis que miró) cabe en su columna.
    for (const place of [small]) {
      const left = place.x + subjectSlot(place.scale).x - subjectSlot(place.scale).width / 2;
      const right = Math.max(
        ...lookedSlots(place.scale).map((slot) => place.x + slot.x + slot.width / 2),
      );
      assert.ok(left > 1280 - 384, `left ${left}`);
      assert.ok(right < 1280, `right ${right}`);
    }
    // La del juego es la más grande.
    assert.ok(subjectSlot(1).width > Math.max(...lookedSlots(1).map((slot) => slot.width)));
  });

  it('en una columna, con una charla abierta, se esconde', () => {
    assert.equal(
      layoutCamp({
        mode: 'talk',
        width: SHORE_WIDE - 1,
        height: 600,
        nights: 0,
        column: 0,
        top: 0,
        ring: 0,
      }).hidden,
      true,
    );
  });

  it('en la apertura, centrado a la derecha de las charlas y del tamaño del sitio', () => {
    const roomy = layoutCamp({
      mode: 'opening',
      width: 1728,
      height: 760,
      nights: 272,
      column: 0,
      top: 260,
      ring: 4,
    });
    const tight = layoutCamp({
      mode: 'opening',
      width: 1008,
      height: 480,
      nights: 0,
      column: 0,
      top: 260,
      ring: 4,
    });
    assert.equal(roomy.x, 272 + (1728 - 272) / 2);
    assert.ok(roomy.scale > tight.scale);
    assert.ok(tight.scale >= 0.5);
    // El arco cabe a los dos lados, y va bajo lo de arriba, en medio del sitio que queda (sin tocar el fondo).
    assert.ok(ringReach(roomy.scale, 4) <= (1728 - 272) / 2);
    const top = 760 - roomy.y - (BOX_W * roomy.scale * 4) / 3 - 26 * roomy.scale;
    assert.ok(top >= 260 + 34, `top ${top}`);
    const bottom = 760 - roomy.y + 112;
    assert.ok(bottom <= 760, `bottom ${bottom}`);
    // Más o menos centrado: el hueco de arriba no pasa del de abajo.
    assert.ok(top - 260 <= 760 - bottom + 40);
  });

  it('el arco: centrado y junto, los de fuera más abajo y más inclinados; los pies no se pisan', () => {
    for (const scale of [0.5, 0.8, 1.2]) {
      const slots = ringSlots(4, scale);
      assert.equal(slots.length, 4);
      assert.equal(slots[0]!.x + slots[3]!.x, 0);
      assert.equal(slots[1]!.x + slots[2]!.x, 0);
      assert.ok(slots[0]!.y < slots[1]!.y);
      assert.ok(Math.abs(slots[0]!.tilt) > Math.abs(slots[1]!.tilt));
      assert.equal(slots[0]!.width, BOX_W * scale);
      const caption = Math.max(BOX_W * scale + 44, 164);
      const step = slots[2]!.x - slots[1]!.x;
      assert.ok(step >= caption, 'los pies no se pisan');
      // Sin hueco en medio: el paso de en medio es el mismo que el de los lados.
      assert.ok(Math.abs(step - (slots[1]!.x - slots[0]!.x)) < 1e-9);
    }
    assert.deepEqual(
      ringSlots(1, 1).map((slot) => slot.x),
      [0],
    );
    assert.equal(ringSlots(9, 1).length, 4);
    assert.equal(ringSlots(2, 1)[0]!.y, ringSlots(2, 1)[1]!.y);
  });

  it('lo que miró: seis como mucho, tres delante y tres detrás, a la derecha de la del juego', () => {
    const slots = lookedSlots(1);
    assert.equal(slots.length, 6);
    assert.equal(slots.filter((slot) => slot.back).length, 3);
    for (const slot of slots) assert.ok(slot.x - slot.width / 2 > subjectSlot(1).x);
  });
});

describe('la apertura', () => {
  it('el titular según lo que hay, sin línea callada con cajas', () => {
    assert.deepEqual(openingWords({ mode: 'boxes', gameTitle: null }), {
      heading: 'Which one are we talking about?',
      line: null,
    });
    const empty = openingWords({ mode: 'empty', gameTitle: null });
    assert.equal(empty.heading, 'Talk about games');
    assert.match(empty.line ?? '', /keep notes on what I learn about you/);
    assert.equal(
      openingWords({ mode: 'game', gameTitle: 'Invented Kiln' }).heading,
      'Talk about Invented Kiln',
    );
  });
});

describe('el texto caliente', () => {
  const visible = (marked: string): string =>
    splitHot(marked, { hot: null })
      .map((p) => p.text)
      .join('');

  it('los tramos nacen al pintar, se juntan si van seguidos y se enfrían', () => {
    let list = growHot([], 0, 10, 1000, 1);
    assert.deepEqual(list, [{ id: 1, from: 0, born: 1000 }]);
    list = growHot(list, 10, 20, 1000 + HOT_JOIN_MS - 1, 2);
    assert.equal(list.length, 1);
    list = growHot(list, 20, 30, 1000 + HOT_JOIN_MS + 10, 3);
    assert.equal(list.length, 2);
    assert.equal(list[1]!.from, 20);
    list = growHot(list, 30, 30, 1000 + HOT_COOL_MS + 1, 4);
    assert.deepEqual(
      list.map((stretch) => stretch.id),
      [3],
    );
  });

  it('las marcas no cambian lo que se lee ni la forma del markdown', () => {
    const text =
      'You played **Invented Lantern** three evenings.\n\nWhat works:\n- Short sessions.\n  - Nested one.\n## A title';
    for (let from = 0; from < text.length; from += 3) {
      const marked = markHot(text, [
        { id: 1, from, born: 0 },
        { id: 2, from: Math.min(text.length, from + 7), born: 0 },
      ]);
      assert.equal(visible(marked), text);
      const shape = (source: string): string[] =>
        parseBlocks(source).map((block) =>
          block.kind === 'p'
            ? `p${block.lines.length}`
            : block.kind === 'heading'
              ? 'h'
              : `${block.kind}${block.items.length}`,
        );
      assert.deepEqual(shape(marked), shape(text), `cut at ${from}`);
    }
  });

  it('a medio escribir, settleTail sigue cerrando el énfasis', () => {
    const marked = markHot('Look at **Invented', [{ id: 5, from: 8, born: 0 }]);
    const settled = settleTail(marked);
    assert.equal(visible(settled), 'Look at **Invented**');
  });

  it('cada trozo sabe de qué tramo es, de un trozo al siguiente', () => {
    const cursor = { hot: null as number | null };
    const marked = markHot('one two three', [{ id: 3, from: 4, born: 0 }]);
    const parts = splitHot(marked, cursor);
    assert.deepEqual(parts, [
      { text: 'one ', hot: null },
      { text: 'two three', hot: 3 },
    ]);
    assert.deepEqual(splitHot(' more', cursor), [{ text: ' more', hot: 3 }]);
  });

  it('un tramo sin letras aún no se marca', () => {
    assert.equal(markHot('one ', [{ id: 1, from: 4, born: 0 }]), 'one ');
  });
});
