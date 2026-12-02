// QUÉ BLINDA (V13-5): los días que Talk le da al modelo son los mismos que
// dicen la ficha y Sessions. Lo jugado va por su día de juego (de 06:00 a
// 06:00, `shared/playDay`); lo que solo tiene día (una sesión a mano, un evento
// tecleado) va por su fecha. Horas fijas, sin depender de cuándo se pase.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { lastPlayedDayOrNull, playthroughStartDay, summariseEvenings } from '../shape';

const at = (d: number, h = 0, min = 0): Date => new Date(2026, 11, d, h, min);

describe('Talk: el día de lo jugado', () => {
  it('«lastPlayed» sin su sesión: el fin de una sentada a las 03:07 es del día anterior', () => {
    assert.equal(lastPlayedDayOrNull(at(2, 3, 7)), '2026-12-01');
    assert.equal(lastPlayedDayOrNull(at(2, 10, 4)), '2026-12-02');
    // Un evento con solo el día se guarda a medianoche: su fecha.
    assert.equal(lastPlayedDayOrNull(at(2)), '2026-12-02');
    assert.equal(lastPlayedDayOrNull(null), null);
  });

  it('el inicio de un playthrough: el de una sesión medida por su día de juego, el tecleado por su fecha', () => {
    assert.equal(
      playthroughStartDay({ startedAt: at(2, 0, 32), startedBySession: true }),
      '2026-12-01',
    );
    assert.equal(
      playthroughStartDay({ startedAt: at(2, 0, 32), startedBySession: false }),
      '2026-12-02',
    );
    assert.equal(playthroughStartDay({ startedAt: null, startedBySession: false }), null);
  });

  it('las tardes: una sesión a mano con solo el día no se va al día anterior', () => {
    const summary = summariseEvenings([
      { startedAt: at(2, 2, 30), durationSec: 3600, datePrecision: 'datetime', isManual: false },
      { startedAt: at(2), durationSec: 1800, datePrecision: 'day', isManual: true },
    ]);
    assert.deepEqual(
      summary.recentEvenings.map((evening) => evening.day),
      ['2026-12-02', '2026-12-01'],
    );
  });
});
