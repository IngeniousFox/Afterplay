// QUÉ BLINDA (REC-H7): la nota escrita con un cambio de estado se lee en la
// ficha junto a ese estado: la del último evento real del playthrough elegido.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { IterationId } from '../../../../../../shared/entityIds';
import type { GameDetail } from '../../../../../../shared/types';
import { startedDayOf, statusNoteOf } from '../statusScope';

describe('REC-H1: «Started» de una partida que empezó una sesión', () => {
  // Martes 1 de diciembre, día de juego; la sesión arrancó el 2 a las 05:29.
  const SESSION = new Date(2026, 11, 2, 5, 29);
  const playthrough = (
    startedBySession: boolean,
    precision: 'datetime' | 'day',
    eventAt: Date = SESSION,
  ): Parameters<typeof startedDayOf>[0] =>
    ({
      startedAt: startedBySession ? SESSION : eventAt,
      startedBySession,
      startEvent: { id: 'e1', occurredAt: eventAt, datePrecision: precision },
      sessions: [{ startedAt: SESSION, isManual: false }],
    }) as unknown as Parameters<typeof startedDayOf>[0];

  it('el `started` que escribió la sesión (mismo instante) va por el día de juego', () => {
    const day = startedDayOf(playthrough(false, 'datetime'));
    assert.equal(day?.bySession, true);
    assert.equal(new Date(day!.at).getDate(), 1);
  });

  it('una fecha tecleada va por su calendario', () => {
    const typed = new Date(2026, 11, 2);
    const day = startedDayOf(playthrough(false, 'day', typed));
    assert.equal(day?.bySession, false);
    assert.equal(new Date(day!.at).getDate(), 2);
  });
});

const event = (
  id: string,
  iterationId: string,
  type: string,
  day: number,
  note: string | null,
): GameDetail['stateHistory'][number] =>
  ({
    id,
    iterationId,
    type,
    occurredAt: new Date(2026, 11, day, 20),
    datePrecision: 'datetime',
    note,
  }) as unknown as GameDetail['stateHistory'][number];

describe('statusNoteOf', () => {
  it('la nota del estado de ahora de ese playthrough', () => {
    const game = {
      stateHistory: [
        event('e1', 'p1', 'started', 1, 'first go'),
        event('e2', 'p1', 'completed', 2, '  Short and sweet.  '),
        event('e3', 'p2', 'started', 3, 'second run'),
      ],
    };
    assert.equal(statusNoteOf(game, 'p1' as IterationId), 'Short and sweet.');
    assert.equal(statusNoteOf(game, 'p2' as IterationId), 'second run');
  });

  it('sin nota en el último, nada (no la de un estado anterior)', () => {
    const game = {
      stateHistory: [event('e1', 'p1', 'started', 1, 'old'), event('e2', 'p1', 'dropped', 2, ' ')],
    };
    assert.equal(statusNoteOf(game, 'p1' as IterationId), null);
  });
});
