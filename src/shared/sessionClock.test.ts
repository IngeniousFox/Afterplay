import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  clockChangeNote,
  clocksWentBack,
  sessionClockSpan,
  sessionEndClock,
  sessionEndTimeOf,
} from './sessionClock';

// REL-H3: one formatter for a session's start and end everywhere. Fixed dates;
// the clock-change cases look for the change in this machine's zone and skip
// where there is none.
const at = (y: number, m: number, d: number, h = 0, min = 0): Date => new Date(y, m, d, h, min);

const findChange = (direction: 'back' | 'forward'): number | null => {
  for (let t = at(2027, 0, 1).getTime(); t < at(2028, 0, 1).getTime(); t += 3_600_000) {
    const before = new Date(t).getTimezoneOffset();
    const after = new Date(t + 3_600_000).getTimezoneOffset();
    if (direction === 'back' ? after > before : after < before) return t + 3_600_000;
  }
  return null;
};

describe('a session from start to end (REL-H3)', () => {
  it('a plain evening reads as before', () => {
    assert.equal(
      sessionClockSpan(at(2026, 6, 1, 18, 1), at(2026, 6, 1, 20, 10), '24h'),
      '18:01 to 20:10',
    );
    assert.equal(sessionEndClock(at(2026, 6, 1, 18, 1), at(2026, 6, 1, 20, 10), '24h'), '20:10');
    assert.equal(clockChangeNote(at(2026, 6, 1, 18, 1), at(2026, 6, 1, 20, 10)), null);
  });

  it('a night past midnight is not a clock change', () => {
    assert.equal(
      sessionClockSpan(at(2026, 11, 2, 23, 50), at(2026, 11, 3, 0, 40), '24h'),
      '23:50 to 00:40',
    );
  });

  it('the autumn change says why the end reads earlier', (context) => {
    const change = findChange('back');
    if (change === null) {
      context.skip('this time zone has no daylight saving');
      return;
    }
    // 02:58 (summer time) to 02:01 (winter time): three real minutes.
    const start = new Date(change - 2 * 60_000);
    const end = new Date(change + 61_000);
    assert.equal(clocksWentBack(start, end), true);
    const span = sessionClockSpan(start, end, '24h');
    assert.match(span, /^\d\d:\d\d to \d\d:\d\d \(clocks went back\)$/);
    // The TV and overlay rows say it the same way.
    assert.equal(
      sessionEndTimeOf({ startedAt: start, endedAt: end, datePrecision: 'datetime' }, '24h'),
      sessionEndClock(start, end, '24h'),
    );
  });

  it('the spring change says so too, without calling it wrong', (context) => {
    const change = findChange('forward');
    if (change === null) {
      context.skip('this time zone has no daylight saving');
      return;
    }
    const start = new Date(change - 60_000);
    const end = new Date(change + 60_000);
    assert.equal(clocksWentBack(start, end), false);
    assert.match(sessionClockSpan(start, end, '24h'), /\(clocks went forward\)$/);
  });

  it('a row with no end time, or no clock time, has nothing to add', () => {
    const startedAt = at(2026, 6, 1, 18, 1);
    const endedAt = at(2026, 6, 1, 20, 10);
    assert.equal(
      sessionEndTimeOf({ startedAt, endedAt, datePrecision: 'datetime' }, '24h'),
      '20:10',
    );
    assert.equal(
      sessionEndTimeOf({ startedAt, endedAt: null, datePrecision: 'datetime' }, '24h'),
      null,
    );
    assert.equal(sessionEndTimeOf({ startedAt, endedAt, datePrecision: 'day' }, '24h'), null);
  });
});
