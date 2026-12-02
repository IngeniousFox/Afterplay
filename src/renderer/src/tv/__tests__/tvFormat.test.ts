// QUE BLINDA: «Played today» de la ficha de TV cambia a «Yesterday» a las
// 06:00 con la hora que le da quien pinta (TV-H15: leía `new Date()` por
// dentro y no se movía sin salir de la pantalla), y el mapa de actividad dice
// «1 day played» en singular (TV-H4).
//
// QUE ES REAL Y QUE ES DOBLE: todo real (funciones puras).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { daysPlayedLabel, humanizeAgoDays } from '../tvFormat';

describe('humanizeAgoDays', () => {
  // Jugado anoche a las 20:00.
  const played = new Date(2026, 11, 1, 20, 0);

  it('is still today at 05:59 the next morning, and yesterday at 06:00', () => {
    assert.equal(humanizeAgoDays(played, new Date(2026, 11, 2, 5, 59)), 'Played today');
    assert.equal(humanizeAgoDays(played, new Date(2026, 11, 2, 6, 0)), 'Yesterday');
  });

  it('takes the time as a number too (useNow)', () => {
    assert.equal(humanizeAgoDays(played, new Date(2026, 11, 2, 6, 0).getTime()), 'Yesterday');
  });

  it('counts older days by play day', () => {
    assert.match(humanizeAgoDays(played, new Date(2026, 11, 20, 12, 0)), / ago$/);
  });
});

describe('daysPlayedLabel', () => {
  it('is singular for one day', () => {
    assert.equal(daysPlayedLabel(1), '1 day played');
  });

  it('is plural otherwise', () => {
    assert.equal(daysPlayedLabel(0), '0 days played');
    assert.equal(daysPlayedLabel(12), '12 days played');
  });
});
