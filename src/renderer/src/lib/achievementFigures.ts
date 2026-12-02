import type { AchievementsStatus } from '../../../shared/types';
import { formatInteger } from '../../../shared/format';

// THE THREE FIGURES OF SETTINGS → ACHIEVEMENTS (INT-H4).
//
// After a failed run the card said «33 games synced of 40» next to «39 games
// failed»: the first was everything ever synced, the second was that run.
// Once a run has finished in this session, the figures describe that run —
// what it synced and what it couldn't — and the lifetime count is said as
// what it is.

export type AchievementFigure = { value: number; label: string; accent: boolean };

export const achievementFigures = (status: AchievementsStatus): AchievementFigure[] => {
  const unlocked = {
    value: status.unlockedAchievements,
    label: 'achievements unlocked',
    accent: false,
  };
  const run = status.lastRun;
  if (run) {
    return [
      {
        value: run.synced,
        label: `games synced in the last sync, of ${formatInteger(run.synced + run.failed)}`,
        accent: true,
      },
      unlocked,
      { value: run.failed, label: 'games failed in the last sync', accent: false },
    ];
  }
  return [
    {
      value: status.syncedGames,
      label: `games synced of ${formatInteger(status.eligibleGames)}`,
      accent: true,
    },
    unlocked,
    { value: status.failedGames, label: 'games failed', accent: false },
  ];
};
