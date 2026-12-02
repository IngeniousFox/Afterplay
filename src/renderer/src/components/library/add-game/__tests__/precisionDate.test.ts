// QUE BLINDA (ALT-15): «Finished» antes que «Started» teniendo en cuenta la
// precisión de cada fecha — solo es un error cuando no puede ser de otra
// manera.
//
// QUE ES REAL Y QUE ES DOBLE: todo real (funciones puras).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { finishedBeforeStarted, withPrecision } from '../precisionDate';
import type { DatePrecision, PrecisionDateValue } from '../precisionDate';

const at = (precision: DatePrecision, isoDate: string): PrecisionDateValue => ({
  precision,
  isoDate,
});

describe('finishedBeforeStarted', () => {
  it('is true for a finish days before the start', () => {
    assert.equal(finishedBeforeStarted(at('day', '2023-06-01'), at('day', '2020-01-01')), true);
    assert.equal(finishedBeforeStarted(at('day', '2023-06-02'), at('day', '2023-06-01')), true);
  });

  it('allows the same day and a later finish', () => {
    assert.equal(finishedBeforeStarted(at('day', '2023-06-01'), at('day', '2023-06-01')), false);
    assert.equal(finishedBeforeStarted(at('day', '2023-06-01'), at('day', '2023-07-01')), false);
  });

  it('allows "Started 2023" with "Finished March 2023", and the other way round', () => {
    assert.equal(finishedBeforeStarted(at('year', '2023-01-01'), at('month', '2023-03-01')), false);
    assert.equal(finishedBeforeStarted(at('month', '2023-03-01'), at('year', '2023-01-01')), false);
    assert.equal(finishedBeforeStarted(at('month', '2023-03-01'), at('day', '2023-03-01')), false);
    assert.equal(finishedBeforeStarted(at('day', '2023-03-31'), at('month', '2023-03-01')), false);
  });

  it('is true when the whole finish period ends before the start period begins', () => {
    assert.equal(finishedBeforeStarted(at('year', '2023-01-01'), at('year', '2022-01-01')), true);
    assert.equal(finishedBeforeStarted(at('month', '2023-03-01'), at('day', '2023-02-28')), true);
    assert.equal(finishedBeforeStarted(at('day', '2023-01-01'), at('month', '2022-12-01')), true);
  });

  it('reads only what the precision shows, whatever day the value still carries', () => {
    // Pasar de Day a Year en el picker conserva el día de antes.
    assert.equal(finishedBeforeStarted(at('year', '2023-12-15'), at('month', '2023-03-01')), false);
  });

  it('says nothing while either date is missing', () => {
    assert.equal(finishedBeforeStarted(null, at('day', '2020-01-01')), false);
    assert.equal(finishedBeforeStarted(at('day', '2020-01-01'), null), false);
  });
});

// Decision of 2026-12-02: switching the precision keeps only what it says.
describe('withPrecision', () => {
  it('Year is stored on 1 January and Month on the 1st, not on the day picked before', () => {
    assert.deepEqual(withPrecision(at('day', '2026-07-14'), 'year'), at('year', '2026-01-01'));
    assert.deepEqual(withPrecision(at('day', '2026-07-14'), 'month'), at('month', '2026-07-01'));
    assert.deepEqual(withPrecision(at('month', '2026-07-01'), 'year'), at('year', '2026-01-01'));
  });
  it('Day keeps the date', () => {
    assert.deepEqual(withPrecision(at('year', '2026-01-01'), 'day'), at('day', '2026-01-01'));
    assert.deepEqual(withPrecision(at('day', '2026-07-14'), 'day'), at('day', '2026-07-14'));
  });
});
