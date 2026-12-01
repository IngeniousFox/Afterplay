import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { biggestDays, H2_MIN_SESSIONS, recordLine } from '../records';
import { session } from './fixtures';

const UTC = { timeZone: 'UTC' };

describe('H2 · línea de récords', () => {
  const sessions = [
    session('a', '2026-07-01T20:00:00Z', 60, { gameTitle: 'Alpha' }),
    session('a', '2026-07-02T20:00:00Z', 30),
    session('b', '2026-07-03T20:00:00Z', 90, { gameTitle: 'Beta' }),
    session('b', '2026-07-03T23:00:00Z', 60, { gameTitle: 'Beta' }),
    session('a', '2026-07-04T20:00:00Z', 90), // empata: no bate
    session('c', '2026-08-10T18:00:00Z', 240, { gameTitle: 'Gamma' }),
    ...Array.from({ length: 4 }, (_, i) => session('a', `2026-09-0${i + 1}T20:00:00Z`, 20)),
  ];

  it('marca cada récord nuevo de sesión y de día', () => {
    const result = recordLine(sessions, UTC);
    assert.equal(result.enough, true);
    assert.deepEqual(
      result.longestSession.map((step) => [step.dayKey, step.seconds / 60]),
      [
        ['2026-07-01', 60],
        ['2026-07-03', 90],
        ['2026-08-10', 240],
      ],
    );
    assert.equal(result.longestSession[2].previousSeconds, 90 * 60);
    assert.deepEqual(
      result.biggestDay.map((step) => [step.dayKey, step.seconds / 60]),
      [
        ['2026-07-01', 60],
        ['2026-07-03', 150],
        ['2026-08-10', 240],
      ],
    );
    assert.equal(
      result.sentence.text,
      'Your longest session: 4h of Gamma on Aug 10, 2026. You have raised that bar 2 times.',
    );
  });

  it('las horas manuales y las sesiones abiertas no hacen récords', () => {
    const result = recordLine(
      [
        session('a', '2026-07-01T20:00:00Z', 60),
        session('a', '2026-07-02T20:00:00Z', 6000, { measured: false }),
        session('a', '2026-07-03T20:00:00Z', 60, { durationSec: null }),
      ],
      UTC,
    );
    assert.equal(result.longestSession.length, 1);
    assert.equal(result.enough, false);
    assert.equal(result.missing, H2_MIN_SESSIONS - 1);
  });

  it('el día del récord diario depende de la zona (y empieza a las 06:00)', () => {
    const split = [
      session('a', '2026-07-02T05:30:00Z', 60),
      session('a', '2026-07-02T06:30:00Z', 90),
    ];
    // En UTC la primera es aún la noche del 1 de julio (día de juego).
    assert.equal(recordLine(split, UTC).biggestDay.length, 2);
    // En Madrid (07:30 y 08:30) las dos son del 2 de julio: un único día de 2,5 h.
    const madrid = recordLine(split, { timeZone: 'Europe/Madrid' });
    assert.equal(madrid.biggestDay.length, 1);
    assert.equal(madrid.biggestDay[0].seconds, 9000);
  });
});

describe('H5 · días y semanas más grandes', () => {
  const sessions = [
    session('a', '2026-08-14T10:00:00Z', 300, { gameTitle: 'Cinder' }),
    session('b', '2026-08-14T18:00:00Z', 280, { gameTitle: 'Moss' }),
    session('a', '2026-08-12T10:00:00Z', 200, { gameTitle: 'Cinder' }),
    session('c', '2026-08-20T10:00:00Z', 450, { gameTitle: 'Iron' }),
    session('c', '2025-01-02T10:00:00Z', 60, { gameTitle: 'Iron' }),
  ];

  it('ordena días y semanas, con sus juegos y sesiones', () => {
    const result = biggestDays(sessions, { ...UTC, year: 2026 });
    assert.equal(result.enough, true);
    assert.deepEqual(
      result.days.map((day) => [day.key, day.seconds / 60]),
      [
        ['2026-08-14', 580],
        ['2026-08-20', 450],
        ['2026-08-12', 200],
      ],
    );
    assert.deepEqual(result.days[0].gameTitles, ['Cinder', 'Moss']);
    assert.equal(result.days[0].sessionIds.length, 2);
    assert.equal(result.weeks[0].key, '2026-08-10');
    assert.equal(result.weeks[0].seconds / 60, 780);
    assert.equal(
      result.sentence.text,
      'Your biggest day: Aug 14, 2026, 9h 40m of Cinder and Moss. Your biggest week: 13h, from Aug 10, 2026.',
    );
  });

  it('con menos de 3 días no hay ranking', () => {
    const result = biggestDays(sessions, { ...UTC, year: 2025 });
    assert.equal(result.enough, false);
    assert.equal(result.sentence.text, 'Needs 2 more days with measured play to show this.');
  });

  it('las horas manuales no tienen día', () => {
    const result = biggestDays(
      [session('a', '2026-01-01T10:00:00Z', 6000, { measured: false })],
      UTC,
    );
    assert.equal(result.days.length, 0);
  });
});
