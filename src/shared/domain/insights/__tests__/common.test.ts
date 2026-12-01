// QUÉ BLINDA: las piezas comunes de los cálculos de Stats. Cortar por hora y
// por día local cruza bien la medianoche y los dos cambios de hora; la
// precisión de un evento decide si entra en una duración; el estado de una
// partida sale de su último evento aunque lleguen desordenados; la muestra
// dice cuántos faltan.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { at, ev, pt } from './fixtures';
import {
  calendarDays,
  closedSplit,
  eventRange,
  median,
  notEnoughLine,
  outcomeOf,
  plural,
  quantile,
  sample,
  splitByPlayDay,
  splitByLocalHour,
  startOfLocalWeek,
  weekdayMon,
  unitFor,
  wilson,
} from '../common';

const HOUR = 3_600_000;

describe('splitByLocalHour', () => {
  it('una sesión de 23:30 a 02:00 pinta tres horas y cruza al día siguiente', () => {
    const start = at(2026, 8, 9, 23, 30); // domingo
    const chunks = splitByLocalHour(start, start + 2.5 * HOUR);
    assert.deepEqual(
      chunks.map((c) => [new Date(c.at).getDate(), new Date(c.at).getHours(), c.ms / 60000]),
      [
        [9, 23, 30],
        [10, 0, 60],
        [10, 1, 60],
      ],
    );
    assert.equal(weekdayMon(chunks[0]!.at), 6);
    assert.equal(weekdayMon(chunks[1]!.at), 0);
  });

  it('sobrevive al cambio de hora de primavera (la hora de las 2 no existe)', () => {
    const start = at(2026, 3, 29, 1, 30);
    const chunks = splitByLocalHour(start, start + 2 * HOUR);
    const total = chunks.reduce((s, c) => s + c.ms, 0);
    assert.equal(total, 2 * HOUR);
    // 01:30-03:00 local son 30 minutos reales; luego 03-04 y 04:00-04:30.
    assert.deepEqual(
      chunks.map((c) => [new Date(c.at).getHours(), c.ms / 60000]),
      [
        [1, 30],
        [3, 60],
        [4, 30],
      ],
    );
  });

  it('sobrevive al cambio de hora de otoño (la hora de las 2 se repite)', () => {
    const start = at(2026, 10, 25, 1, 0);
    const chunks = splitByLocalHour(start, start + 3 * HOUR);
    assert.equal(
      chunks.reduce((s, c) => s + c.ms, 0),
      3 * HOUR,
    );
    assert.ok(chunks.every((c) => c.ms <= HOUR));
  });
});

describe('splitByPlayDay y semanas', () => {
  it('no parte a medianoche: la noche es del día en que empezó', () => {
    const start = at(2026, 1, 31, 23, 0);
    const chunks = splitByPlayDay(start, start + 2 * HOUR);
    assert.equal(chunks.length, 1);
    assert.equal(chunks[0]!.day, at(2026, 1, 31));
  });

  it('parte a las 06:00 locales', () => {
    const start = at(2026, 2, 1, 5, 0);
    const chunks = splitByPlayDay(start, start + 2 * HOUR);
    assert.equal(chunks.length, 2);
    assert.equal(chunks[0]!.day, at(2026, 1, 31));
    assert.equal(chunks[1]!.day, at(2026, 2, 1));
  });

  it('la semana empieza el lunes', () => {
    assert.equal(startOfLocalWeek(at(2026, 8, 9, 22)), at(2026, 8, 3));
    assert.equal(startOfLocalWeek(at(2026, 8, 10, 0, 1)), at(2026, 8, 10));
  });

  it('calendarDays cuenta días locales aunque un día tenga 23 horas', () => {
    assert.equal(calendarDays(at(2026, 3, 28, 12), at(2026, 3, 30, 12)), 2);
  });
});

describe('eventRange (regla 2)', () => {
  it('year y unknown no entran en duraciones', () => {
    assert.equal(eventRange(ev('started', at(2020, 1, 1), 'year')), null);
    assert.equal(eventRange(ev('started', at(2020, 1, 1), 'unknown')), null);
  });

  it('un evento de mes cubre el mes entero; uno de día, el día', () => {
    const month = eventRange(ev('started', at(2020, 2, 1), 'month'))!;
    assert.equal(month.lo, at(2020, 2, 1));
    assert.equal(month.hi, at(2020, 3, 1) - 1);
    const day = eventRange(ev('started', at(2020, 2, 10), 'day'))!;
    assert.equal(day.hi, at(2020, 2, 11) - 1);
    const exact = eventRange(ev('started', at(2020, 2, 10, 13), 'datetime'))!;
    assert.equal(exact.lo, exact.hi);
  });
});

describe('outcomeOf', () => {
  it('sale del último evento, aunque lleguen desordenados', () => {
    const p = pt({ events: [ev('completed', at(2020, 5, 1)), ev('started', at(2020, 1, 1))] });
    assert.equal(outcomeOf(p), 'completed');
  });

  it('on_hold y resting dejan la partida en curso; sin eventos depende de las horas', () => {
    assert.equal(outcomeOf(pt({ events: [ev('resting', at(2020, 1, 1))] })), 'ongoing');
    assert.equal(outcomeOf(pt({ hours: 3 })), 'ongoing');
    assert.equal(outcomeOf(pt()), 'unstarted');
  });

  it('closedSplit separa los endless (regla 3)', () => {
    const done = pt({ events: [ev('completed', at(2020, 1, 1))] });
    const endless = pt({ endless: true, events: [ev('dropped', at(2020, 1, 1))] });
    const playing = pt({ events: [ev('started', at(2020, 1, 1))] });
    const split = closedSplit([done, endless, playing]);
    assert.deepEqual(
      split.closed.map((c) => c.pt.playthroughId),
      [done.playthroughId],
    );
    assert.deepEqual(
      split.endlessClosed.map((c) => c.pt.playthroughId),
      [endless.playthroughId],
    );
  });
});

describe('estadística', () => {
  it('median y quantile', () => {
    assert.equal(median([]), null);
    assert.equal(median([3, 1, 2]), 2);
    assert.equal(median([4, 1, 2, 3]), 2.5);
    assert.equal(quantile([0, 10], 0.9), 9);
  });

  it('wilson acota la proporción y no se sale de [0, 1]', () => {
    const w = wilson(0, 5);
    assert.equal(w.lo, 0);
    assert.ok(w.hi > 0 && w.hi < 1);
    assert.deepEqual(wilson(0, 0), { lo: 0, hi: 1 });
  });

  it('sample dice cuántos faltan y notEnoughLine lo pone en una línea', () => {
    const s = sample(3, 20);
    assert.deepEqual(s, { n: 3, min: 20, enough: false, missing: 17 });
    assert.equal(notEnoughLine(s, 'sessions'), '17 more sessions to see this.');
    assert.equal(sample(25, 20).missing, 0);
  });

  it('con un solo hueco, la unidad va en singular', () => {
    assert.equal(
      notEnoughLine(sample(19, 20), 'measured sessions'),
      '1 more measured session to see this.',
    );
    assert.equal(unitFor(1, 'years with five started games'), 'year with five started games');
    assert.equal(plural(1, 'day'), '1 day');
    assert.equal(plural(4, 'day'), '4 days');
  });
});
