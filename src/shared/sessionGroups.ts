import { DAY_MS, monthKey } from './dateMath';
import {
  asDate,
  placesInMonth,
  placesOnDay,
  type DateValue,
  type StateEventDatePrecision,
} from './dateTypes';
import { playDayOf, sessionDayOf } from './playDay';

// Only whole, closed months carry a scope for the desktop diary recap.
// Week buckets win even when their sessions fall in the previous month.
export type SessionBucket = { label: string; monthScopeKey: string | null };
export type SessionGroup<T> = SessionBucket & { sessions: T[] };

// Days follow the play day (06:00 to 06:00, `playDay.ts`): a session at 02:00
// still belongs to the evening before, so "Today" only turns at 06:00.
const createBucketReader = (
  now: Date,
): ((value: DateValue, datePrecision?: string | null) => SessionBucket) => {
  const todayDate = playDayOf(now);
  const today = todayDate.getTime();
  const currentMonth = monthKey(todayDate);
  const currentYear = todayDate.getFullYear();
  const months = new Map<number, SessionBucket>();

  return (value, datePrecision) => {
    const date = sessionDayOf({ startedAt: asDate(value), datePrecision });
    const precision = datePrecision as StateEventDatePrecision | null | undefined;
    // Dated by the year alone: under its year, in no month; by the month
    // alone: in its month, on no day (decision of 2026-12-02).
    if (!placesInMonth(precision)) {
      return { label: String(date.getFullYear()), monthScopeKey: null };
    }
    const diffDays = Math.round((today - date.getTime()) / DAY_MS);

    if (placesOnDay(precision)) {
      if (diffDays <= 0) return { label: 'Today', monthScopeKey: null };
      if (diffDays === 1) return { label: 'Yesterday', monthScopeKey: null };
      if (diffDays <= 7) return { label: 'This Week', monthScopeKey: null };
      if (diffDays <= 14) return { label: 'Last Week', monthScopeKey: null };
    }

    const month = monthKey(date);
    if (month === currentMonth) return { label: 'This Month', monthScopeKey: null };

    const cached = months.get(month);
    if (cached) return cached;

    const bucket: SessionBucket = {
      label:
        month === currentMonth - 1
          ? 'Last Month'
          : date.toLocaleDateString('en-US', {
              month: 'long',
              ...(date.getFullYear() === currentYear ? {} : { year: 'numeric' }),
            }),
      monthScopeKey: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
    };
    months.set(month, bucket);
    return bucket;
  };
};

export const getSessionGroup = (
  date: DateValue,
  now: Date,
  datePrecision?: string | null,
): SessionBucket => createBucketReader(now)(date, datePrecision);

/**
 * El total (en segundos) de cada grupo con TODAS las sesiones, no las de una
 * página (SYN-H1): el hub lo calcula sobre la lista entera para los grupos que
 * salen en la página pedida, con las mismas etiquetas que `groupPageByDate`.
 * `labels` limita qué grupos se suman (los de la página); sin él, todos.
 */
export const totalsByGroup = <
  T extends { startedAt: DateValue; datePrecision?: string | null; durationSec: number | null },
>(
  sessions: Iterable<T>,
  now: Date,
  labels?: ReadonlySet<string>,
): Map<string, number> => {
  const bucketFor = createBucketReader(now);
  const totals = new Map<string, number>();
  for (const session of sessions) {
    const { label } = bucketFor(session.startedAt, session.datePrecision);
    if (labels && !labels.has(label)) continue;
    totals.set(label, (totals.get(label) ?? 0) + (session.durationSec ?? 0));
  }
  return totals;
};

// Group only consecutive rows of this page: a page always starts with its
// own heading, even when the previous page ended in the same bucket.
export const groupPageByDate = <T extends { startedAt: DateValue; datePrecision?: string | null }>(
  sessions: readonly T[],
  now: Date,
): SessionGroup<T>[] => {
  // The reference date and localized month labels are computed once per
  // page, instead of rebuilding them for every session in a long history.
  const bucketFor = createBucketReader(now);
  const groups: SessionGroup<T>[] = [];
  for (const session of sessions) {
    const bucket = bucketFor(session.startedAt, session.datePrecision);
    const last = groups[groups.length - 1];
    if (last && last.label === bucket.label) last.sessions.push(session);
    else groups.push({ ...bucket, sessions: [session] });
  }
  return groups;
};
