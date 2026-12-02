import type { SessionWithGame } from '../api';
import {
  getSessionGroup as getBucket,
  groupPageByDate as groupSharedPage,
} from '../../../src/shared/sessionGroups';

// The PWA needs the same labels but has no desktop diary recap to attach.
export const getSessionGroup = (date: Date, now: Date): string => getBucket(date, now).label;

export type SessionGroup = { label: string; sessions: SessionWithGame[] };

export const groupPageByDate = (sessions: SessionWithGame[], now: Date): SessionGroup[] =>
  groupSharedPage(sessions, now).map(({ label, sessions }) => ({ label, sessions }));

/**
 * The hours of a group: the WHOLE group as the hub summed it (SYN-H1), not the
 * rows of this page. If the hub has no total for that label (its "today" and
 * this browser's disagree right at the 06:00 turn), the visible rows are summed.
 */
export const groupTotalHours = (
  group: { label: string; sessions: readonly { durationSec: number | null }[] },
  totals: readonly { label: string; totalSec: number }[],
): number => {
  const fromHub = totals.find((total) => total.label === group.label);
  const seconds =
    fromHub?.totalSec ??
    group.sessions.reduce((sum, session) => sum + (session.durationSec ?? 0), 0);
  return seconds / 3600;
};

/**
 * The part of a group's hours logged by hand with a day (V18-1): the total
 * counts them, as the desktop's day does, and the screen says so beside it.
 * 0 from an older hub, which does not count them.
 */
export const groupHandLoggedHours = (
  group: { label: string },
  totals: readonly { label: string; handLoggedSec?: number }[],
): number => (totals.find((total) => total.label === group.label)?.handLoggedSec ?? 0) / 3600;
