import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { GameDetail } from '../../../../shared/types';
import type { SessionId } from '../../../../shared/entityIds';
import { withoutHeldSessions } from '../heldSessionView';

const session = (id: string, minutes: number): unknown => ({
  id,
  startedAt: new Date(2026, 11, 1, 20),
  endedAt: new Date(2026, 11, 1, 20, minutes),
  durationSec: minutes * 60,
});

const game = {
  id: 'g',
  totalHours: 2,
  iterations: [{ id: 'p', hours: 2, sessions: [session('a', 90), session('b', 30)] }],
} as unknown as GameDetail;

describe('withoutHeldSessions (V16-2)', () => {
  it('leaves a held session out of the list AND the figures', () => {
    const view = withoutHeldSessions(game, new Set(['b' as SessionId]));
    assert.deepEqual(
      view.iterations[0].sessions.map((s) => s.id),
      ['a'],
    );
    assert.equal(view.iterations[0].hours, 1.5);
    assert.equal(view.totalHours, 1.5);
  });

  it('with nothing held (or after Undo) the game is the one loaded', () => {
    assert.equal(withoutHeldSessions(game, new Set()), game);
    assert.equal(withoutHeldSessions(game, new Set(['zzz' as SessionId])), game);
  });
});
