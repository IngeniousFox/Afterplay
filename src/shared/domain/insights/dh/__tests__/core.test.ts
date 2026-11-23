import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  calendarDaysBetween,
  currentState,
  dayKeyOf,
  fillTemplate,
  fmtHours,
  fmtMoney,
  fmtPercent,
  localParts,
  median,
  monthKeyOf,
  nextMonthKey,
  notEnoughSentence,
  safeRatio,
  sampleOf,
  stdDev,
  weekKeyOf,
} from '../core';
import { ev } from './fixtures';

describe('dh/core: muestra y frases', () => {
  it('sampleOf dice cuántos faltan y nunca da negativos', () => {
    assert.deepEqual(sampleOf(3, 5), { n: 3, min: 5, enough: false, missing: 2 });
    assert.deepEqual(sampleOf(7, 5), { n: 7, min: 5, enough: true, missing: 0 });
  });

  it('la frase de «faltan» concuerda en número', () => {
    assert.equal(
      notEnoughSentence(sampleOf(4, 5), 'game', 'games').text,
      'Needs 1 more game to show this.',
    );
    assert.equal(
      notEnoughSentence(sampleOf(0, 5), 'game', 'games').text,
      'Needs 5 more games to show this.',
    );
  });

  it('fillTemplate deja a la vista un hueco sin valor', () => {
    assert.equal(fillTemplate('{a} and {b}', { a: 'x' }), 'x and {b}');
  });
});

describe('dh/core: formato', () => {
  it('horas cortas, medias y largas', () => {
    assert.equal(fmtHours(0.5), '30 min');
    assert.equal(fmtHours(1.0833), '1h 05m');
    assert.equal(fmtHours(1.9999), '2h 00m');
    assert.equal(fmtHours(312.4), '312 h');
  });

  it('dinero y porcentajes en inglés', () => {
    assert.equal(fmtMoney(1.5), '€1.50');
    assert.equal(fmtMoney(2474), '€2,474');
    assert.equal(fmtPercent(0.413), '41%');
  });
});

describe('dh/core: estadística', () => {
  it('mediana par e impar, vacía null', () => {
    assert.equal(median([3, 1, 2]), 2);
    assert.equal(median([4, 1, 2, 3]), 2.5);
    assert.equal(median([]), null);
  });

  it('desviación típica muestral', () => {
    assert.equal(stdDev([1]), null);
    assert.ok(Math.abs((stdDev([2, 4, 4, 4, 5, 5, 7, 9]) ?? 0) - 2.138) < 0.001);
  });

  it('safeRatio nunca da Infinity ni NaN', () => {
    assert.equal(safeRatio(10, 0), null);
    assert.equal(safeRatio(10, -1), null);
    assert.equal(safeRatio(Number.NaN, 2), null);
    assert.equal(safeRatio(10, 4), 2.5);
  });
});

describe('dh/core: zonas horarias', () => {
  // 23:30Z del 31 de diciembre: ya es 1 de enero en Madrid, sigue siendo
  // 31 de diciembre en UTC y en Nueva York.
  const instant = new Date('2023-12-31T23:30:00Z');

  it('el día, el mes y el año dependen del reloj del que mira', () => {
    assert.equal(dayKeyOf(instant, 'UTC'), '2023-12-31');
    assert.equal(dayKeyOf(instant, 'Europe/Madrid'), '2024-01-01');
    assert.equal(monthKeyOf(instant, 'America/New_York'), '2023-12');
    assert.equal(localParts(instant, 'Europe/Madrid').year, 2024);
    assert.equal(localParts(instant, 'Europe/Madrid').hour, 0);
  });

  it('una zona inválida cae al reloj del proceso sin romper', () => {
    const parts = localParts(instant, 'Not/AZone');
    assert.equal(parts.year, instant.getFullYear());
  });

  it('los días de calendario no pierden un día con el cambio de hora', () => {
    // 26 de marzo de 2023: Madrid adelanta la hora.
    const before = new Date('2023-03-25T23:00:00Z'); // 26-mar 00:00 Madrid
    const after = new Date('2023-03-27T22:00:00Z'); // 28-mar 00:00 Madrid
    assert.equal(calendarDaysBetween(before, after, 'Europe/Madrid'), 2);
  });

  it('semanas que empiezan en lunes y meses que cambian de año', () => {
    assert.equal(weekKeyOf('2024-01-07'), '2024-01-01'); // domingo → lunes 1
    assert.equal(weekKeyOf('2024-01-01'), '2024-01-01');
    assert.equal(nextMonthKey('2023-12'), '2024-01');
    assert.equal(nextMonthKey('2024-09'), '2024-10');
  });
});

describe('dh/core: estado de una partida', () => {
  it('ignora plan_to_play y usa el último estado real', () => {
    assert.equal(
      currentState({
        events: [
          ev('started', '2020-01-01'),
          ev('completed', '2020-02-01'),
          ev('plan_to_play', '2026-08-01', 'datetime'),
        ],
      }),
      'completed',
    );
    assert.equal(currentState({ events: [] }), null);
  });
});
