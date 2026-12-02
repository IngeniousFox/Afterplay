import { useEffect, useState } from 'react';
import { dayCheckDelay, nextDayNow, type DayBoundary } from '../../../shared/dayClock';

/**
 * «Now» for a screen that says today / in N days / this month / this year
 * (REL-H1, REL-H2). It is the time the screen mounted, and it changes only
 * when the day changes: at local midnight for 'calendar' days (release dates,
 * days in the Plan) and at 06:00 for 'play' days (played time). Same value
 * within a day, so nothing re-renders for nothing. The clock is looked at
 * again just past the edge, at least once a minute, and when the window comes
 * back into view, so a clock moved by hand or a PC that slept is noticed too.
 *
 * Use it instead of a render-time `new Date()`: the React Compiler keeps that
 * value from the first render, and the screen never noticed a new day.
 */
export const useDayNow = (boundary: DayBoundary): number => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const check = (): void => {
      const current = Date.now();
      setNow((previous) => nextDayNow(previous, current, boundary));
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(check, dayCheckDelay(current, boundary));
    };
    timer = setTimeout(check, dayCheckDelay(Date.now(), boundary));
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') check();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      if (timer !== null) clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [boundary]);

  return now;
};
