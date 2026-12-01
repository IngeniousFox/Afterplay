import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatDuration, formatHours, formatTime, UNDER_A_MINUTE } from '../format';
import { formatSessionDuration } from '../sessionDuration';

// LA DURACIÓN DE LA CASA (§2.5): «2h 30m», «45m», «12h», una sola para toda la
// app (ARM-H4) — y la de una sesión cerrada, que nunca dice «1m» de 9 s
// (ARM-H5). Antes estaba copiada a mano en el toast, la notificación de
// Windows, Home, la torre de sesiones y la ficha.

describe('formatDuration', () => {
  it('sin cero delante: minutos solos por debajo de la hora', () => {
    assert.equal(formatDuration(6 * 60), '6m');
    assert.equal(formatDuration(45 * 60), '45m');
    assert.equal(formatDuration(15 * 60), '15m');
  });

  it('horas redondas sin «0m», minutos sin relleno', () => {
    assert.equal(formatDuration(12 * 3600), '12h');
    assert.equal(formatDuration(2.5 * 3600), '2h 30m');
    assert.equal(formatDuration(11 * 3600 + 4 * 60), '11h 4m');
    assert.equal(formatDuration(3600), '1h');
  });

  it('redondea una vez al minuto', () => {
    assert.equal(formatDuration(89), '1m');
    assert.equal(formatDuration(91), '2m');
    // 59 min y 40 s son una hora justa, no «0h 60m» ni «60m».
    assert.equal(formatDuration(3580), '1h');
  });

  it('nada es «0m» y algo por debajo del minuto es «under 1m»', () => {
    assert.equal(formatDuration(0), '0m');
    assert.equal(formatDuration(-30), '0m');
    assert.equal(formatDuration(9), UNDER_A_MINUTE);
    assert.equal(formatDuration(59), UNDER_A_MINUTE);
    assert.equal(formatDuration(60), '1m');
  });

  it('las horas grandes llevan separador de millares', () => {
    assert.equal(formatDuration(1204 * 3600), '1,204h');
  });
});

describe('formatHours', () => {
  it('es la misma regla a partir de horas', () => {
    assert.equal(formatHours(0.1), '6m');
    assert.equal(formatHours(0.5), '30m');
    assert.equal(formatHours(2.0083), '2h');
    assert.equal(formatHours(12.5), '12h 30m');
    assert.equal(formatHours(0), '0m');
    // 60 s pasados por horas no caen en «under 1m» por un decimal.
    assert.equal(formatHours(60 / 3600), '1m');
  });
});

describe('formatSessionDuration', () => {
  it('una sesión de menos de un minuto no se anuncia como «1m»', () => {
    for (const seconds of [0, 9, 20, 59]) {
      assert.equal(formatSessionDuration(seconds), UNDER_A_MINUTE);
    }
  });

  it('el resto con la duración de la casa', () => {
    assert.equal(formatSessionDuration(6420), '1h 47m');
    assert.equal(formatSessionDuration(1500), '25m');
    assert.equal(formatSessionDuration(3600), '1h');
    assert.equal(formatSessionDuration(120), '2m');
  });
});

describe('formatTime', () => {
  const at = (hours: number, minutes: number): Date => new Date(2026, 11, 1, hours, minutes);

  it('12 h sin cero delante de la hora (ARM-H19)', () => {
    assert.equal(formatTime(at(17, 54), '12h'), '5:54 PM');
    assert.equal(formatTime(at(9, 5), '12h'), '9:05 AM');
    assert.equal(formatTime(at(0, 7), '12h'), '12:07 AM');
    assert.equal(formatTime(at(12, 0), '12h'), '12:00 PM');
  });

  it('24 h con dos cifras, y la medianoche es 00', () => {
    assert.equal(formatTime(at(17, 54), '24h'), '17:54');
    assert.equal(formatTime(at(5, 4), '24h'), '05:04');
    assert.equal(formatTime(at(0, 0), '24h'), '00:00');
  });
});
