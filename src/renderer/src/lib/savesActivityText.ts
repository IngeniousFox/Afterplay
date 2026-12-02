import type { SavesActivityEvent } from '../../../shared/types';
import type { TimeFormat } from '../../../shared/dateTypes';
import { formatByPrecision } from '../../../shared/format';

// WHAT THE SAVES TAB SAYS ABOUT A BACKUP THAT RAN ON ITS OWN (PAR-H1, PAR-H2).
//
// Before, every 'done' was «Backed up just now» with a green check, whatever
// happened: cloud backup off, nothing changed, or a file that could not be
// read. A backup is announced as made only when a new version reached the
// cloud; everything else says what happened instead.

export type ActivityKind = 'working' | 'success' | 'neutral' | 'warning';

export type ActivityText = {
  readonly label: string;
  readonly detail: string | null;
  readonly kind: ActivityKind;
};

/** «Nothing changed since the last backup (17 Apr 2024, 21:05).» */
export const unchangedText = (
  lastBackupAt: string | null | undefined,
  timeFormat: TimeFormat,
): string =>
  lastBackupAt
    ? `Nothing changed since the last backup (${formatByPrecision(new Date(lastBackupAt), 'datetime', timeFormat)}).`
    : 'Nothing changed since the last backup.';

export const activityText = (
  activity: SavesActivityEvent,
  timeFormat: TimeFormat,
): ActivityText => {
  switch (activity.phase) {
    case 'scheduled':
      return { label: 'Session closed — backing up shortly', detail: null, kind: 'working' };
    case 'uploading':
      return { label: 'Uploading this save…', detail: null, kind: 'working' };
    case 'skipped':
      return {
        label: 'Cloud backup is off for this game — nothing was backed up.',
        detail: null,
        kind: 'neutral',
      };
    case 'failed':
      return {
        label: "Couldn't back up — it'll retry after your next session",
        detail: activity.message ?? null,
        kind: 'warning',
      };
    case 'done':
      if (activity.foundFiles === false) {
        return {
          label: 'No save files found where Afterplay is looking — nothing was backed up.',
          detail: null,
          kind: 'warning',
        };
      }
      if ((activity.uploaded ?? 0) > 0) {
        return { label: 'Backed up just now', detail: null, kind: 'success' };
      }
      return {
        label: unchangedText(activity.lastBackupAt, timeFormat),
        detail: null,
        kind: 'neutral',
      };
  }
};
