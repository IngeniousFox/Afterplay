// QUÉ BLINDA: las palabras de la ficha (horas en «17h 16m», duraciones,
// días, fechas por precisión) y el día de juego de 06:00 a 06:00.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { aboutLine, planStanding } from '../head';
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
    assert.equal(hrs(17.27), '17h 16m');
    assert.equal(hrs(12), '12h');
    assert.equal(hrs(0.75), '45m');
    assert.equal(hrs(0), '0m');
    assert.equal(dur(5580), '1h 33m');
    assert.equal(dur(7200), '2h');
    assert.equal(dur(30), 'under 1m');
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
  it('dónde está un juego del Plan', () => {
    assert.equal(
      planStanding({ now: NOW, plannedAt: at(2026, 7, 19), unreleased: false }),
      'On your Plan, since 19 Jul',
    );
    assert.equal(
      planStanding({ now: NOW, plannedAt: at(2025, 3, 2), unreleased: false }),
      'On your Plan, since 2 Mar 2025',
    );
    assert.equal(
      planStanding({ now: NOW, plannedAt: at(2026, 7, 19), unreleased: true }),
      'On your Plan, not out yet',
    );
    assert.equal(planStanding({ now: NOW, plannedAt: null, unreleased: false }), 'On your Plan');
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
