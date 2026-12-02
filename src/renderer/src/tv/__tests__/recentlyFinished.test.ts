import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { recentlyFinished } from '../recentlyFinished';

// P3-H12 en el salón: «Future Ending» (Beaten tecleado el 1 de enero de 2030)
// salía el primero de «Recently finished».

const NOW = new Date(2026, 11, 10, 12);
const game = (id: string): { id: string; currentState: string } => ({
  id,
  currentState: 'completed',
});
const done = (
  gameId: string,
  occurredAt: Date,
  datePrecision = 'day',
): { gameId: string; type: string; occurredAt: Date; datePrecision: string } => ({
  gameId,
  type: 'completed',
  occurredAt,
  datePrecision,
});

describe('TV «Recently finished»', () => {
  it('puts the past first by recency, then the undated; a finish dated after today is left out (V19-M2-3)', () => {
    const shelf = recentlyFinished(
      [game('future'), game('old'), game('recent'), game('undated')],
      [
        done('future', new Date(2030, 0, 1)),
        done('old', new Date(2024, 8, 1)),
        done('recent', new Date(2026, 10, 1)),
        done('undated', new Date(2025, 1, 14), 'unknown'),
      ],
      NOW,
    );
    assert.deepEqual(
      shelf.map((entry) => entry.id),
      ['recent', 'old', 'undated'],
    );
  });

  it('a game finished before and retyped as finished in 2030 shows with its past finish', () => {
    const shelf = recentlyFinished(
      [game('again')],
      [done('again', new Date(2030, 0, 1)), done('again', new Date(2025, 5, 1))],
      NOW,
    );
    assert.deepEqual(
      shelf.map((entry) => entry.id),
      ['again'],
    );
  });
});
