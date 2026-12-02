import { useEffect, useState } from 'react';
import { dayCheckDelay, nextDayNow, type DayBoundary } from '../../../src/shared/dayClock';

/**
 * «Now» that changes when the day does (REL-H1, REL-H2), as on the desktop
 * (src/renderer/src/hooks/useDayNow.ts): at local midnight for 'calendar'
 * days (release dates, «Added today»), at 06:00 for 'play' days (sessions).
 * A screen that calls it re-renders at the edge, so its «Today», «Yesterday»
 * and countdowns move on with the phone left open. Looked at again just past
 * the edge, at least once a minute and when the page comes back into view.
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
