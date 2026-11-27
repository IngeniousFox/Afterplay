// QUÉ BLINDA: las palabras de la ficha (horas en «17 h 16», duraciones,
// días, fechas por precisión) y el día de juego de 06:00 a 06:00.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { aboutLine, standingLine, type StandingEvent } from '../head';
import {
  agoWord,
  dateByPrecision,
  dur,
  hrs,
  listAnd,
  longDay,
  playDayOf,
  shortDay,
} from '../words';

const NOW = new Date(2026, 10, 20, 12).getTime();
const at = (y: number, m: number, d: number, h = 12, min = 0): number =>
  new Date(y, m - 1, d, h, min).getTime();

describe('ficha: las palabras', () => {
  it('horas y duraciones', () => {
    assert.equal(hrs(17.27), '17 h 16');
    assert.equal(hrs(12), '12 h');
    assert.equal(hrs(0.75), '45 min');
    assert.equal(hrs(0), '1 min');
    assert.equal(dur(5580), '1 h 33 min');
    assert.equal(dur(7200), '2 h');
    assert.equal(dur(30), '1 min');
  });

  it('días cortos y largos, con el año solo si no es este', () => {
    assert.equal(shortDay(at(2026, 11, 12), NOW), 'Thu 12 Nov');
    assert.equal(longDay(at(2026, 10, 15), NOW), 'Thursday 15 October');
    assert.equal(shortDay(at(2025, 9, 3), NOW), 'Wed 3 Sep 2025');
  });

  it('una fecha dice solo lo que se sabe', () => {
    assert.equal(dateByPrecision(at(2026, 10, 15), 'day', NOW), '15 October');
    assert.equal(dateByPrecision(at(2021, 10, 1), 'month', NOW), 'October 2021');
    assert.equal(dateByPrecision(at(2021, 1, 1), 'year', NOW), '2021');
    assert.equal(dateByPrecision(at(2021, 1, 1), 'unknown', NOW), null);
  });

  it('el día de juego va de 06:00 a 06:00', () => {
    assert.equal(playDayOf(at(2026, 11, 13, 2, 30)), at(2026, 11, 12, 0));
    assert.equal(playDayOf(at(2026, 11, 13, 6, 1)), at(2026, 11, 13, 0));
  });

  it('listas y hace cuánto', () => {
    assert.equal(listAnd(['Racing']), 'Racing');
    assert.equal(listAnd(['Racing', 'Simulator']), 'Racing and Simulator');
    assert.equal(agoWord(at(2026, 7, 19), NOW), 'four months ago');
    assert.equal(agoWord(at(2026, 11, 17), NOW), 'three days ago');
  });
});

describe('ficha: la cabecera en frases', () => {
  const ev = (type: StandingEvent['type'], when: number): StandingEvent => ({
    type,
    at: when,
    precision: 'day',
  });
  const base = {
    now: NOW,
    planned: false,
    firstSessionAt: null,
    plannedAt: null,
    unreleased: false,
  };

  it('dónde está, por estado', () => {
    assert.equal(
      standingLine({ ...base, state: 'started', events: [ev('started', at(2026, 10, 15))] }),
      'Playing since 15 October.',
    );
    assert.equal(
      standingLine({
        ...base,
        state: 'completed',
        events: [ev('started', at(2026, 7, 18)), ev('completed', at(2026, 7, 30))],
      }),
      'Finished on 30 July.',
    );
    assert.equal(
      standingLine({ ...base, state: 'dropped', events: [ev('dropped', at(2026, 10, 10))] }),
      'Put down on 10 October.',
    );
    assert.equal(
      standingLine({ ...base, state: 'resting', events: [ev('resting', at(2026, 11, 13))] }),
      'Resting since 13 November.',
    );
    assert.equal(
      standingLine({
        ...base,
        state: 'completed',
        events: [{ type: 'completed', at: at(2021, 1, 1), precision: 'year' }],
      }),
      'Finished in 2021.',
    );
    assert.equal(standingLine({ ...base, state: null, events: [] }), 'Not started yet.');
  });

  it('un juego del Plan', () => {
    assert.equal(
      standingLine({ ...base, planned: true, state: null, events: [], plannedAt: at(2026, 7, 19) }),
      'On your Plan since 19 July.',
    );
    assert.equal(
      standingLine({ ...base, planned: true, unreleased: true, state: null, events: [] }),
      'On your Plan, not out yet.',
    );
  });

  it('qué es, en una frase', () => {
    assert.equal(
      aboutLine({
        genres: ['Racing', 'Simulator', 'Sport'],
        developer: 'Lantern Works',
        releaseYear: 2026,
      }),
      'Racing and Simulator, by Lantern Works, 2026.',
    );
    assert.equal(aboutLine({ genres: null, developer: null, releaseYear: 2019 }), 'A game, 2019.');
    assert.equal(aboutLine({ genres: [], developer: null, releaseYear: null }), null);
  });
});
