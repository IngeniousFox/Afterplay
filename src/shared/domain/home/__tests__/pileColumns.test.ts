// QUÉ BLINDA: la pila en columnas de Home. El alto de cada losa a la escala
// de la estantería; el reparto en orden (una columna se cierra cuando la
// siguiente losa no cabe o cuando su nombre no cabe); la losa más alta que el
// hueco, recortada y marcada; y las tandas, con lo que queda delante y detrás.
//
// QUÉ ES REAL Y QUÉ ES DOBLE: todo es real; las funciones son puras.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  columnsThatFit,
  PILE_FLAT_PX,
  pileBatch,
  pileColumnCaption,
  pileWeekMarks,
  pileColumns,
  placePileTicks,
  slabPx,
  type PileColumn,
} from '../pileColumns';
import { SHELF_PX_PER_HOUR } from '../shelf';

describe('la regla de una pila corta (v13: «now» y «4 wk» montados)', () => {
  it('«now» gana a una marca que caería encima; las fechas van primero', () => {
    const placed = placePileTicks(
      [{ y: 300, text: '4 Dec', flag: true }],
      { y: 290, text: 'now', flag: false },
      [
        { y: 302, text: '4 wk', flag: false },
        { y: 340, text: '8 wk', flag: false },
      ],
    );
    assert.deepEqual(
      placed.map((tick) => tick.text),
      ['4 Dec', '8 wk'],
      '«now» a 10 px de la fecha no entra; «4 wk» tampoco',
    );
    const short = placePileTicks([], { y: 200, text: 'now', flag: false }, [
      { y: 212, text: '4 wk', flag: false },
    ]);
    assert.deepEqual(
      short.map((tick) => tick.text),
      ['now'],
    );
    for (let i = 0; i < placed.length; i += 1) {
      for (let j = i + 1; j < placed.length; j += 1) {
        assert.ok(Math.abs(placed[i]!.y - placed[j]!.y) >= 18);
      }
    }
  });
});

const indices = (columns: PileColumn[]): number[][] =>
  columns.map((column) => column.slabs.map((slab) => slab.index));

describe('the height of a slab', () => {
  it('is its hours at the shelf scale, never thinner than 3 px', () => {
    assert.equal(slabPx({ kind: 'timed', yours: 10 }), Math.round(10 * SHELF_PX_PER_HOUR));
    assert.equal(slabPx({ kind: 'timed', yours: 0.2 }), 3);
  });

  it('is 12 px when it has no known length', () => {
    assert.equal(slabPx({ kind: 'untimed', yours: null }), PILE_FLAT_PX);
    assert.equal(slabPx({ kind: 'unreleased', yours: null }), PILE_FLAT_PX);
    assert.equal(slabPx({ kind: 'timed', yours: null }), PILE_FLAT_PX);
  });
});

describe('the pile in columns', () => {
  it('keeps everything in one column while it fits', () => {
    const columns = pileColumns(
      [
        { height: 100, label: 0 },
        { height: 12, label: 16 },
        { height: 80, label: 16 },
      ],
      300,
    );
    assert.deepEqual(indices(columns), [[0, 1, 2]]);
    assert.equal(columns[0]?.height, 192);
    assert.equal(columns[0]?.labels, 32);
    assert.ok(columns[0]?.slabs.every((slab) => !slab.cut));
  });

  it('opens a new column, in order, when the next slab does not fit', () => {
    const columns = pileColumns(
      [
        { height: 120, label: 0 },
        { height: 120, label: 0 },
        { height: 61, label: 0 },
        { height: 60, label: 0 },
      ],
      300,
    );
    assert.deepEqual(indices(columns), [
      [0, 1],
      [2, 3],
    ]);
  });

  it('fills a column to the exact height of the room', () => {
    const columns = pileColumns(
      [
        { height: 150, label: 0 },
        { height: 150, label: 0 },
        { height: 1, label: 0 },
      ],
      300,
    );
    assert.deepEqual(indices(columns), [[0, 1], [2]]);
  });

  it('opens a new column when the names no longer fit beside it', () => {
    // Veinte losas finísimas: caben de sobra, sus nombres no.
    const items = Array.from({ length: 20 }, () => ({ height: 3, label: 20 }));
    const columns = pileColumns(items, 100);
    assert.deepEqual(
      columns.map((column) => column.slabs.length),
      [5, 5, 5, 5],
    );
    assert.ok(columns.every((column) => column.labels <= 100 && column.height <= 100));
  });

  it('cuts a slab taller than the room to the room, in a column of its own', () => {
    const columns = pileColumns(
      [
        { height: 40, label: 0 },
        { height: 720, label: 0 },
        { height: 30, label: 18 },
      ],
      320,
    );
    assert.deepEqual(indices(columns), [[0], [1], [2]]);
    assert.deepEqual(columns[1]?.slabs[0], { index: 1, height: 320, cut: true });
    assert.equal(columns[0]?.slabs[0]?.cut, false);
  });

  it('cuts the very first slab too, and never leaves an empty column', () => {
    const columns = pileColumns([{ height: 900, label: 18 }], 300);
    assert.deepEqual(columns, [
      { slabs: [{ index: 0, height: 300, cut: true }], height: 300, labels: 18 },
    ]);
    assert.deepEqual(pileColumns([], 300), []);
  });

  it('never makes a column taller than the room, for any pile', () => {
    for (const room of [120, 320, 392]) {
      const items = Array.from({ length: 70 }, (_, index) => ({
        height: index % 7 === 4 ? PILE_FLAT_PX : Math.max(3, ((index * 37) % 90) * 2.4),
        label: index % 3 === 0 ? 0 : 15 + (index % 2) * 15,
      }));
      const columns = pileColumns(items, room);
      assert.deepEqual(
        columns.flatMap((column) => column.slabs.map((slab) => slab.index)),
        items.map((_, index) => index),
      );
      for (const column of columns) {
        assert.ok(column.height <= room, `slabs ${column.height} > ${room}`);
        assert.ok(column.labels <= room, `names ${column.labels} > ${room}`);
      }
    }
  });
});

describe('the batches of columns', () => {
  const columns = pileColumns(
    Array.from({ length: 10 }, () => ({ height: 100, label: 0 })),
    200,
  );
  const hours = Array.from({ length: 10 }, (_, index) => (index === 9 ? 0 : 10 + index));

  it('shows the first batch and counts what stays behind', () => {
    const batch = pileBatch(columns, 2, 0, hours);
    assert.equal(batch.pages, 3);
    assert.equal(batch.page, 0);
    assert.deepEqual(indices(batch.columns), [
      [0, 1],
      [2, 3],
    ]);
    assert.deepEqual(batch.front, { games: 0, hours: 0 });
    assert.deepEqual(batch.behind, { games: 6, hours: 14 + 15 + 16 + 17 + 18 });
  });

  it('on the last batch, counts what is in front', () => {
    const batch = pileBatch(columns, 2, 2, hours);
    assert.deepEqual(indices(batch.columns), [[8, 9]]);
    assert.deepEqual(batch.front, { games: 8, hours: 10 + 11 + 12 + 13 + 14 + 15 + 16 + 17 });
    assert.deepEqual(batch.behind, { games: 0, hours: 0 });
  });

  it('keeps the page in range when the pile shrinks', () => {
    assert.equal(pileBatch(columns, 2, 9, hours).page, 2);
    assert.equal(pileBatch(columns, 10, 4, hours).page, 0);
    assert.equal(pileBatch([], 3, 1, []).pages, 1);
  });

  it('fits whole columns in a width, at least one', () => {
    assert.equal(columnsThatFit(610, 276, 14), 2);
    assert.equal(columnsThatFit(950, 276, 14), 3);
    assert.equal(columnsThatFit(100, 276, 14), 1);
  });
});

describe('la regla de la pila no promete más allá de un año', () => {
  it('marca cada cuatro semanas y acaba en «a year»', () => {
    // A 10 h por semana, 600 h de pila son 60 semanas: la regla para en 52.
    const marks = pileWeekMarks(0, 600, 10);
    assert.deepEqual(
      marks.map((mark) => mark.text),
      [
        '4 wk',
        '8 wk',
        '12 wk',
        '16 wk',
        '20 wk',
        '24 wk',
        '28 wk',
        '32 wk',
        '36 wk',
        '40 wk',
        '44 wk',
        '48 wk',
        'a year',
      ],
    );
    assert.equal(marks.at(-1)?.hours, 520);
  });

  it('una columna que continúa empieza en su semana, y pasado el año no marca nada', () => {
    assert.deepEqual(
      pileWeekMarks(400, 480, 10).map((mark) => mark.text),
      ['40 wk', '44 wk', '48 wk'],
    );
    assert.deepEqual(pileWeekMarks(530, 2000, 10), []);
    assert.deepEqual(pileWeekMarks(0, 100, 0), []);
  });

  it('el rótulo de una columna: semanas hasta el año, después «more than a year»; sin ritmo, horas', () => {
    assert.equal(pileColumnCaption(400, 10), 'from 40 wk');
    assert.equal(pileColumnCaption(520, 10), 'from 52 wk');
    assert.equal(pileColumnCaption(1560, 10), 'more than a year');
    assert.equal(pileColumnCaption(140, null), 'from 140 h');
  });
});
