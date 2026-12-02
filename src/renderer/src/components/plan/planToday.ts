import { createContext, useContext } from 'react';

// «Today» for the Plan screen (REL-H1): the calendar day of hooks/useDayNow,
// given once by PlanToPlay to every row, badge and header below it. Release
// countdowns («Out today!», «Out in 5 days») and «waiting N days» change at
// local midnight with the Plan left open, without a clock in each row.
export const PlanTodayContext = createContext<number | null>(null);

export const usePlanToday = (): Date => {
  const today = useContext(PlanTodayContext);
  if (today === null) throw new Error('usePlanToday needs PlanToPlay above it');
  return new Date(today);
};
