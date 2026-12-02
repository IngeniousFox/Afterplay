import type { QueryClient } from '@tanstack/react-query';
import { dayCheckDelay, dayKeyOf } from '../../../shared/dayClock';

// REL-H1, REL-H2: at each new day (local midnight for calendar days, 06:00 for
// play days) every query on screen is asked again. What the main process
// computed with «today» (the Journey's closed months, «Played today», the
// year's story) is as old as the day it was asked on, and the queries keep
// their data forever (staleTime: Infinity) until something says so.
//
// Plain timers, not a hook: Afterplay.tsx loads this after the first paint,
// outside the startup bundle. Looks at the clock just past each edge and at
// least once a minute (a clock moved by hand, a PC that slept), and when the
// window comes back into view.
export const startDayChangeRefresh = (queryClient: QueryClient): (() => void) => {
  let calendar = dayKeyOf(Date.now(), 'calendar');
  let play = dayKeyOf(Date.now(), 'play');
  let timer: ReturnType<typeof setTimeout> | null = null;

  const check = (): void => {
    const now = Date.now();
    const nextCalendar = dayKeyOf(now, 'calendar');
    const nextPlay = dayKeyOf(now, 'play');
    if (nextCalendar !== calendar || nextPlay !== play) {
      calendar = nextCalendar;
      play = nextPlay;
      void queryClient.invalidateQueries({ refetchType: 'active' });
    }
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(check, Math.min(dayCheckDelay(now, 'calendar'), dayCheckDelay(now, 'play')));
  };
  const onVisible = (): void => {
    if (document.visibilityState === 'visible') check();
  };

  check();
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    if (timer !== null) clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisible);
  };
};
