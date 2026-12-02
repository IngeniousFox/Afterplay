// QUÉ BLINDA (V14-2): unas horas a mano inválidas de una versión anterior (un
// −10) cuentan como 0 en el edificio de la ficha, como en el resto de sumas.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { GameDetail } from '../../../../../../../shared/types';
import { playthroughsOf } from '../fromGame';

const NOW = new Date(2026, 11, 2, 12).getTime();

const gameWithHand = (manualTotalPlayed: number | null): GameDetail =>
  ({
    stateHistory: [],
    iterations: [
      {
        id: 'it1',
        manualTotalPlayed,
        rating: null,
        currentState: null,
        sessions: [
          {
            id: 's1',
            isManual: true,
            datePrecision: 'day',
            startedAt: new Date(2026, 10, 3),
            endedAt: new Date(2026, 10, 3, 2),
            durationSec: 7200,
            note: null,
          },
        ],
      },
    ],
  }) as unknown as GameDetail;

describe('playthroughsOf: hand hours', () => {
  it('an invalid legacy −10 counts as 0, the manual session still adds its 2 h', () => {
    assert.equal(playthroughsOf(gameWithHand(-10), NOW)[0]!.handHours, 2);
  });

  it('a valid value is added as it is', () => {
    assert.equal(playthroughsOf(gameWithHand(5), NOW)[0]!.handHours, 7);
    assert.equal(playthroughsOf(gameWithHand(null), NOW)[0]!.handHours, 2);
  });
});
