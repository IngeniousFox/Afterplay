import type { GameId } from '../../../../../shared/entityIds';
import { useAchievementsOverview } from '../../../hooks/achievements';
import { useStatsInsights } from '../../../hooks/stats';
import { AchievementsShowcase } from '../AchievementsShowcase';
import { E1AchievementTiming } from '../cards/E1AchievementTiming';
import { E3RarestPerYear } from '../cards/E3RarestPerYear';
import { ChapterSection } from './ChapterSection';

// CAPÍTULO 7 (YOU): «THE CABINET». Los logros de todo el historial (la vitrina
// de siempre, sin filtro de año; la de un año concreto sale en Overview).
//
// SLOTS, en este orden (ver kit/README.md):
//   1. La vitrina actual (fama, rareza, 100 %, casi)   [hecho]
//   2. E1 «Cuándo caen tus logros»                     [hecho] cards/E1AchievementTiming
//   3. E3 «La línea de tus hazañas»                    [hecho] cards/E3RarestPerYear
//   (E2 «Logros por hora», marcada `x`: su cálculo existe (`achievementRate`)
//   pero necesita el tamaño del catálogo de logros de cada juego, que no está
//   en el DTO; queda fuera hasta que lo esté.)
//
// Las series de fechas de desbloqueo (`reliableAt` / `unreliableAt`, por
// juego) llegan en `useStatsInsights().insights.achievements`; el adaptador
// está en cards/cabinetAdapter.ts.

export const CabinetChapter = ({
  onOpenGame,
}: {
  onOpenGame: (gameId: GameId) => void;
}): React.JSX.Element | null => {
  // Sin ningún logro no se pinta nada, y sin tarjetas el capítulo tampoco
  // (ChapterSection): nada de un encabezado sobre el vacío.
  const { data } = useAchievementsOverview('all');
  const { insights } = useStatsInsights();
  const hasUnlocks = (data?.totalUnlocked ?? 0) > 0;
  return (
    <ChapterSection
      id="cabinet"
      title="The cabinet"
      description="Rare unlocks, perfect games and the moments that stood out."
      order={5}
    >
      {/* 1. La vitrina */}
      {hasUnlocks && <AchievementsShowcase year="all" onOpenGame={onOpenGame} />}
      {/* 2. E1 */}
      {hasUnlocks && <E1AchievementTiming insights={insights} />}
      {/* 3. E3 */}
      {hasUnlocks && (
        <E3RarestPerYear
          insights={insights}
          unlockedByYear={data?.unlockedByYear}
          onOpenGame={onOpenGame}
        />
      )}
    </ChapterSection>
  );
};
