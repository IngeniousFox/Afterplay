// QUÉ BLINDA (V14-1, V14-5): el `started` que escribió la primera sesión al
// arrancar a las 00:27 del 2 de diciembre es del 1 (su día de juego), y una
// fecha tecleada o un evento sin sesión que lo explique sigue en su calendario.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  measuredSessionStarts,
  SESSION_START_SLACK_MS,
  stateEventDayOf,
  writtenBySession,
} from '../eventDay';

// Instantes de fecha fija (hora local): nada depende de la hora a la que corre.
const at = (day: number, hour: number, minute = 0, second = 0): Date =>
  new Date(2026, 11, day, hour, minute, second);

const iso = (date: Date): string =>
  `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()} ${date.getHours()}:${date.getMinutes()}`;

describe('shared/eventDay', () => {
  const starts = measuredSessionStarts([
    { startedAt: at(2, 0, 27), isManual: false },
    { startedAt: at(1, 0, 0), isManual: true },
  ]);

  it('only measured sessions count', () => {
    assert.deepEqual(starts, [at(2, 0, 27).getTime()]);
  });

  it('a session-written started at 00:27 is the previous play day', () => {
    const event = { type: 'started', occurredAt: at(2, 0, 27, 1), datePrecision: 'datetime' };
    assert.equal(writtenBySession(event, starts), true);
    assert.equal(iso(stateEventDayOf(event, starts)), '2026-12-1 0:0');
  });

  it('the slack is one minute either side', () => {
    const near = at(2, 0, 27).getTime() + SESSION_START_SLACK_MS;
    const far = near + 1;
    const ok = { type: 'started', occurredAt: near, datePrecision: 'datetime' };
    const no = { type: 'started', occurredAt: far, datePrecision: 'datetime' };
    assert.equal(writtenBySession(ok, starts), true);
    assert.equal(writtenBySession(no, starts), false);
    assert.equal(iso(stateEventDayOf(no, starts)), '2026-12-2 0:0');
  });

  it('a typed date, another type or no matching session keeps its calendar day', () => {
    const typed = { type: 'started', occurredAt: at(2, 0, 27), datePrecision: 'day' };
    const beaten = { type: 'completed', occurredAt: at(2, 0, 27), datePrecision: 'datetime' };
    const alone = { type: 'started', occurredAt: at(2, 0, 27), datePrecision: 'datetime' };
    assert.equal(iso(stateEventDayOf(typed, starts)), '2026-12-2 0:0');
    assert.equal(iso(stateEventDayOf(beaten, starts)), '2026-12-2 0:0');
    assert.equal(iso(stateEventDayOf(alone, [])), '2026-12-2 0:0');
  });

  it('after 06:00 the play day and the calendar day agree', () => {
    const s = measuredSessionStarts([{ startedAt: at(2, 21, 5) }]);
    const event = { type: 'started', occurredAt: at(2, 21, 5), datePrecision: 'datetime' };
    assert.equal(iso(stateEventDayOf(event, s)), '2026-12-2 0:0');
  });
});
