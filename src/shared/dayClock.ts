import { DAY_EDGE_HOUR, playDayMsOf } from './playDay';

// WHEN «TODAY» CHANGES (REL-H1, REL-H2). Two different days live in the app:
//
//   - 'calendar': local midnight. Dates the person or a store wrote as a day:
//     release dates («Out today», «Out in 5 days»), the day a game entered the
//     Plan («waiting 27 days»), status changes, purchases.
//   - 'play': 06:00 local (shared/playDay.ts). Where played time is placed:
//     «Played today», the live month of the Journey, heatmaps, streaks, «this
//     year» in Stats.
//
// A screen left open across one of these edges has to notice it. The React
// Compiler caches a render-time `new Date()`, so a screen only changes day if
// it holds a clock that changes at the edge (hooks/useDayNow.ts). These are
// the pure rules that clock uses.
export type DayBoundary = 'calendar' | 'play';

/** The day an instant belongs to, as the local midnight that names it. */
export const dayKeyOf = (ms: number, boundary: DayBoundary): number => {
  if (boundary === 'play') return playDayMsOf(ms);
  const date = new Date(ms);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
};

/** Milliseconds from `ms` to the next edge of that kind of day (always > 0). */
export const msUntilNextDay = (ms: number, boundary: DayBoundary): number => {
  const date = new Date(ms);
  const y = date.getFullYear();
  const m = date.getMonth();
  const d = date.getDate();
  const next =
    boundary === 'calendar'
      ? new Date(y, m, d + 1)
      : date.getHours() < DAY_EDGE_HOUR
        ? new Date(y, m, d, DAY_EDGE_HOUR)
        : new Date(y, m, d + 1, DAY_EDGE_HOUR);
  return Math.max(1, next.getTime() - ms);
};

/**
 * How long to wait before looking at the clock again: just past the next
 * edge, but never more than `maxMs`. The cap is what notices a clock moved by
 * hand or a PC that slept: a timer counts elapsed time, not the wall clock.
 */
export const dayCheckDelay = (ms: number, boundary: DayBoundary, maxMs = 60_000): number =>
  Math.min(maxMs, msUntilNextDay(ms, boundary) + 250);

/** The new `now` to keep: the same one while the day is the same, else `current`. */
export const nextDayNow = (previous: number, current: number, boundary: DayBoundary): number =>
  dayKeyOf(previous, boundary) === dayKeyOf(current, boundary) ? previous : current;
