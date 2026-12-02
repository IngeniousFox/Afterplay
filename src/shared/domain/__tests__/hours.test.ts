import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  countedManualHours,
  hoursByGameFromTrackedSeconds,
  hoursByGameInYear,
  resolveIterationHours,
  trackedSecondsOf,
} from '../hours';

// Las reglas de las horas en su único sitio. Cubren lo que fijaban, por
// separado, getGames.test.ts / getGameById.test.ts en el escritorio y los
// tests de getStatsSummary en el Worker.

describe('las horas de un playthrough', () => {
  it('las manuales se SUMAN a lo medido, no lo reemplazan', () => {
    assert.equal(resolveIterationHours(10, 2 * 3600), 12);
    assert.equal(resolveIterationHours(null, 5400), 1.5);
  });

  it('V14-2: unas horas a mano negativas, NaN o infinitas de datos viejos cuentan 0', () => {
    assert.equal(resolveIterationHours(-10, 2 * 3600), 2);
    assert.equal(resolveIterationHours(Number.NaN, 3600), 1);
    assert.equal(resolveIterationHours(Number.POSITIVE_INFINITY, 0), 0);
    assert.equal(countedManualHours(-10), 0);
    assert.equal(countedManualHours(null), 0);
    assert.equal(countedManualHours(4.5), 4.5);
  });

  it('V14-2: en las horas de un año un bloque a mano negativo no resta', () => {
    const hours = hoursByGameFromTrackedSeconds(
      ['a'],
      new Map([['a', 3600]]),
      new Map([['a', [{ hours: -10, year: 2026 }]]]),
      2026,
    );
    assert.equal(hours.get('a'), 1);
  });

  it('una sesión abierta existe pero todavía no aporta tiempo', () => {
    assert.equal(trackedSecondsOf([{ durationSec: 3600 }, { durationSec: null }]), 3600);
  });
});

describe('las horas de un año (hoursByGameInYear)', () => {
  const sessions = [
    { gameId: 1, startedAt: new Date('2026-03-01T12:00:00Z'), durationSec: 7200 },
    { gameId: 1, startedAt: new Date('2025-03-01T12:00:00Z'), durationSec: 3600 },
    // Un juego que no está en la población (p. ej. uno del Plan) no suma.
    { gameId: 9, startedAt: new Date('2026-03-01T12:00:00Z'), durationSec: 3600 },
  ];

  it('son las sesiones de ese año MÁS las manuales atribuidas a él', () => {
    const manual = new Map([
      [
        1,
        [
          { hours: 10, year: 2026 },
          { hours: 50, year: 2019 },
        ],
      ],
      [2, [{ hours: 3, year: null }]],
    ]);
    const hours = hoursByGameInYear([1, 2], sessions, manual, 2026);
    assert.deepEqual(
      [...hours],
      [
        [1, 12],
        [2, 0],
      ],
    );
  });

  it('el año de cada sesión se lee en la zona del que mira, no en UTC', () => {
    // Las 05:30Z del 1 de enero ya son las 06:30 en Madrid (año nuevo), pero
    // en UTC son aún la madrugada de Nochevieja (día de juego de 2025).
    const late = [{ gameId: 1, startedAt: new Date('2026-01-01T05:30:00Z'), durationSec: 3600 }];
    assert.equal(hoursByGameInYear([1], late, new Map(), 2026, 'Europe/Madrid').get(1), 1);
    assert.equal(hoursByGameInYear([1], late, new Map(), 2026, 'UTC').get(1), 0);
  });

  it('una sesión a las 02:00 del 1 de enero es del año que acaba (día de juego)', () => {
    const night = [{ gameId: 1, startedAt: new Date('2026-01-01T01:00:00Z'), durationSec: 3600 }];
    // 02:00 en Madrid.
    assert.equal(hoursByGameInYear([1], night, new Map(), 2025, 'Europe/Madrid').get(1), 1);
    assert.equal(hoursByGameInYear([1], night, new Map(), 2026, 'Europe/Madrid').get(1), 0);
    // Una sesión de solo día (a medianoche) va por su fecha.
    const dated = [
      {
        gameId: 1,
        startedAt: new Date('2025-12-31T23:00:00Z'),
        durationSec: 3600,
        datePrecision: 'day',
      },
    ];
    assert.equal(hoursByGameInYear([1], dated, new Map(), 2026, 'Europe/Madrid').get(1), 1);
  });
});
