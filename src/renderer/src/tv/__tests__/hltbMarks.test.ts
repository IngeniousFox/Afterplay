// QUE BLINDA (TV-H7): las etiquetas de «How long to beat» de la ficha de TV
// no se pisan. Con las mismas horas son una sola marca con las dos etiquetas;
// con horas distintas pero juntas, la segunda baja de fila.
//
// QUE ES REAL Y QUE ES DOBLE: todo real (función pura).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { HLTB_MIN_GAP_PCT, hltbMarks, hltbRows, type HltbTier } from '../hltbMarks';

const tiers = (main: number, extras: number, completionist: number): HltbTier[] => [
  { label: 'Story', hours: main },
  { label: '+ Extras', hours: extras },
  { label: '100%', hours: completionist },
];

describe('hltbMarks', () => {
  it('merges tiers with the same hours into one label (Twin: 4h, 8h, 8h)', () => {
    const marks = hltbMarks(tiers(4, 8, 8), 8);
    assert.deepEqual(
      marks.map((mark) => [mark.label, Math.round(mark.hours), mark.pct, mark.row, mark.align]),
      [
        ['Story', 4, 50, 0, 'center'],
        ['+ Extras · 100%', 8, 100, 0, 'end'],
      ],
    );
    assert.equal(hltbRows(marks), 1);
  });

  it('merges by the rounded hours that are shown (7.6h and 8.2h both read 8h)', () => {
    const marks = hltbMarks(tiers(4, 7.6, 8.2), 8.2);
    assert.equal(marks.length, 2);
    assert.equal(marks[1].label, '+ Extras · 100%');
  });

  it('drops close but different marks to a second row', () => {
    // 4 h, 7 h y 8 h: al 50 %, 87,5 % y 100 % de la escala.
    const marks = hltbMarks(tiers(4, 7, 8), 8);
    assert.deepEqual(
      marks.map((mark) => [mark.label, mark.row]),
      [
        ['Story', 0],
        ['+ Extras', 0],
        ['100%', 1],
      ],
    );
    assert.equal(hltbRows(marks), 2);
  });

  it('uses a third row when all three are close (10h, 11h, 12h)', () => {
    const marks = hltbMarks(tiers(10, 11, 12), 12);
    assert.deepEqual(
      marks.map((mark) => [mark.label, mark.row]),
      [
        ['Story', 0],
        ['+ Extras', 1],
        ['100%', 2],
      ],
    );
    assert.equal(hltbRows(marks), 3);
    // En cada fila, las marcas quedan lo bastante separadas.
    for (const row of [0, 1, 2]) {
      const inRow = marks.filter((mark) => mark.row === row).map((mark) => mark.pct);
      for (let index = 1; index < inRow.length; index++)
        assert.ok(inRow[index] - inRow[index - 1] >= HLTB_MIN_GAP_PCT);
    }
  });

  it('keeps marks that are far apart on one row (Brass: 5h and 7h)', () => {
    const marks = hltbMarks(tiers(5, 0, 7), 7);
    assert.deepEqual(
      marks.map((mark) => [mark.label, mark.row]),
      [
        ['Story', 0],
        ['100%', 0],
      ],
    );
    assert.equal(hltbRows(marks), 1);
  });

  it('leaves out tiers without hours', () => {
    assert.deepEqual(hltbMarks(tiers(0, 0, 0), 1), []);
  });
});
