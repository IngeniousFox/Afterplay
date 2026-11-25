import { useQueries } from '@tanstack/react-query';
import type { AchievementId, GameId } from '../../../../../shared/entityIds';
import type { GameListItem } from '../../../../../shared/types';
import { queryKeys } from '../../../hooks/queryKeys';

// Los últimos logros desbloqueados de la biblioteca, para Home.
//
// No hay una consulta global de "últimos desbloqueos" en el main, y Home no
// abre una nueva: lee los logros de los juegos tocados más recientemente con
// la MISMA query que la ficha (queryKeys.achievements.game, staleTime
// Infinity e invalidada desde la raíz por useAchievementsActivitySync), así
// que abrir una ficha después no pide nada otra vez. Un logro se consigue
// jugando, así que los juegos con la última partida más reciente son donde
// están los desbloqueos recientes. Solo fechas FIABLES: un rescate de
// historial no es "lo último que conseguiste".

// Cuántos juegos recientes se miran y cuántos logros se enseñan.
const GAMES_TO_SCAN = 10;

export type RecentUnlock = {
  achievementId: AchievementId;
  gameId: GameId;
  gameTitle: string;
  displayName: string;
  iconUrl: string | null;
  globalPercent: number | null;
  unlockedAt: Date;
};

export const useRecentUnlocks = (
  games: GameListItem[],
  limit: number,
): { unlocks: RecentUnlock[]; isLoading: boolean } => {
  const recent = games
    .filter((game) => game.lastPlayedAt !== null)
    .sort((a, b) => (b.lastPlayedAt?.getTime() ?? 0) - (a.lastPlayedAt?.getTime() ?? 0))
    .slice(0, GAMES_TO_SCAN);

  const results = useQueries({
    queries: recent.map((game) => ({
      queryKey: queryKeys.achievements.game(game.id),
      queryFn: () => window.api.achievements.getForGame(game.id),
      staleTime: Infinity,
    })),
  });

  const unlocks: RecentUnlock[] = [];
  results.forEach((result, index) => {
    const game = recent[index];
    for (const entry of result.data?.entries ?? []) {
      if (entry.unlockedAt === null || !entry.dateReliable) continue;
      unlocks.push({
        achievementId: entry.id,
        gameId: game.id,
        gameTitle: game.title,
        displayName: entry.displayName,
        iconUrl: entry.iconUrl,
        globalPercent: entry.globalPercent,
        unlockedAt: entry.unlockedAt,
      });
    }
  });
  unlocks.sort((a, b) => b.unlockedAt.getTime() - a.unlockedAt.getTime());

  return {
    unlocks: unlocks.slice(0, limit),
    isLoading: results.some((result) => result.isLoading),
  };
};
