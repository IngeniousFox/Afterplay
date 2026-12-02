// QUÉ BLINDA (V14-1): «Playing, since 1 Dec» para un juego cuya primera sesión
// (y el `started` que escribió) arrancó a las 00:27 del 2: su día de juego, como
// «This playthrough · Started» y el Journey. Una fecha tecleada, por su día.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { GameDetail } from '../../../../../../shared/types';
import { statusSince } from '../statusSince';

const NOW = new Date(2026, 11, 2, 12).getTime();
const AT = new Date(2026, 11, 2, 0, 27);

const game = (
  precision: GameDetail['stateHistory'][number]['datePrecision'],
  sessions: { startedAt: Date; isManual: boolean }[],
  type: GameDetail['stateHistory'][number]['type'] = 'started',
): Pick<GameDetail, 'stateHistory' | 'iterations'> =>
  ({
    stateHistory: [
      { id: 'e1', iterationId: 'it1', type, occurredAt: AT, datePrecision: precision },
    ],
    iterations: [{ id: 'it1', sessions }],
  }) as unknown as Pick<GameDetail, 'stateHistory' | 'iterations'>;

describe('statusSince', () => {
  it('a started written by the first session at 00:27 says its play day', () => {
    const measured = [{ startedAt: new Date(AT.getTime() - 400), isManual: false }];
    assert.equal(statusSince(game('datetime', measured), NOW), 'since 1 Dec');
  });

  it('without that session, or with a typed day, it keeps the calendar day', () => {
    assert.equal(statusSince(game('datetime', []), NOW), 'since 2 Dec');
    const manual = [{ startedAt: AT, isManual: true }];
    assert.equal(statusSince(game('datetime', manual), NOW), 'since 2 Dec');
    const measured = [{ startedAt: AT, isManual: false }];
    assert.equal(statusSince(game('day', measured), NOW), 'since 2 Dec');
  });

  it('only a started moves: a Beaten at that instant keeps its day', () => {
    const measured = [{ startedAt: AT, isManual: false }];
    assert.equal(statusSince(game('datetime', measured, 'completed'), NOW), 'on 2 Dec');
  });
});
