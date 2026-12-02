import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { dayCheckDelay, dayKeyOf, msUntilNextDay, nextDayNow } from './dayClock';

// Fixed local times: nothing here depends on the hour the suite runs at.
const at = (y: number, m: number, d: number, h = 0, min = 0, s = 0): number =>
  new Date(y, m, d, h, min, s).getTime();

describe('day clock (REL-H1, REL-H2)', () => {
  it('a calendar day changes at midnight, a play day at 06:00', () => {
    const beforeMidnight = at(2026, 11, 3, 23, 57);
    const afterMidnight = at(2026, 11, 4, 0, 2);
    assert.notEqual(dayKeyOf(beforeMidnight, 'calendar'), dayKeyOf(afterMidnight, 'calendar'));
    assert.equal(dayKeyOf(beforeMidnight, 'play'), dayKeyOf(afterMidnight, 'play'));

    const beforeSix = at(2027, 0, 1, 5, 56);
    const afterSix = at(2027, 0, 1, 6, 2);
    assert.equal(dayKeyOf(beforeSix, 'play'), at(2026, 11, 31));
    assert.equal(dayKeyOf(afterSix, 'play'), at(2027, 0, 1));
  });

  it('waits until just past the next edge', () => {
    assert.equal(msUntilNextDay(at(2026, 11, 3, 23, 59, 30), 'calendar'), 30_000);
    assert.equal(msUntilNextDay(at(2027, 0, 1, 5, 59, 0), 'play'), 60_000);
    assert.equal(msUntilNextDay(at(2027, 0, 1, 6, 0, 0), 'play'), 24 * 3_600_000);
    assert.equal(dayCheckDelay(at(2026, 11, 3, 23, 59, 58), 'calendar'), 2_250);
    // Never sleeps past a minute: a clock moved by hand is noticed.
    assert.equal(dayCheckDelay(at(2026, 11, 3, 12, 0), 'calendar'), 60_000);
  });

  it('keeps the same now within a day, so nothing re-renders for nothing', () => {
    const morning = at(2026, 11, 3, 9, 0);
    assert.equal(nextDayNow(morning, at(2026, 11, 3, 23, 0), 'calendar'), morning);
    const next = at(2026, 11, 4, 0, 1);
    assert.equal(nextDayNow(morning, next, 'calendar'), next);
    // The play day still holds at 00:01.
    assert.equal(nextDayNow(morning, next, 'play'), morning);
  });

  it('the clock set back a day counts as a change too', () => {
    const today = at(2026, 11, 4, 10, 0);
    const yesterday = at(2026, 11, 3, 10, 0);
    assert.equal(nextDayNow(today, yesterday, 'calendar'), yesterday);
  });
});
