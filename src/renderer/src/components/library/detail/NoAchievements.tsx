import { Trophy } from 'lucide-react';

// La pestaña Achievements sin logros, la MISMA en la biblioteca y en el Plan
// (BIB-H27: el Plan decía «No achievements found for this game.» aunque al
// juego le faltara el Steam App ID, que es justo lo que explica el porqué).
export const NoAchievements = ({
  steamAppId,
}: {
  steamAppId: number | null;
}): React.JSX.Element => (
  <div className="flex items-center gap-3 rounded-md border border-dashed border-line-strong px-5 py-6 text-body text-dust">
    <Trophy size={16} className="flex-none" />
    {steamAppId === null
      ? 'No achievements yet. Afterplay finds them through the game’s Steam App ID (see What it is, in Overview).'
      : 'No achievements found for this game.'}
  </div>
);
