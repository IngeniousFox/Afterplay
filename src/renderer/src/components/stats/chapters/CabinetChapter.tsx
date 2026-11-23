import type { GameId } from '../../../../../shared/entityIds';
import { useAchievementsOverview } from '../../../hooks/achievements';
import { AchievementsShowcase } from '../AchievementsShowcase';
import { ChapterSection } from './ChapterSection';

// CAPÍTULO 7 (YOU): «THE CABINET». Los logros de todo el historial (la vitrina
// de siempre, sin filtro de año; la de un año concreto sale en Overview).
//
// SLOTS, en este orden (ver kit/README.md):
//   1. La vitrina actual (fama, rareza, 100 %, casi)   [hecho]
//   2. E1 «Cuándo caen tus logros»                     [hueco]
//   3. E3 «La línea de tus hazañas»                    [hueco]
//   (E2 quedó fuera de la propuesta.)
//
// Las series de fechas de desbloqueo (`reliableAt` / `unreliableAt`, por
// juego) llegan en `useStatsInsights().insights.achievements`.

export const CabinetChapter = ({
  onOpenGame,
}: {
  onOpenGame: (gameId: GameId) => void;
}): React.JSX.Element | null => {
  // Sin ningún logro, la vitrina no se pinta, y sin tarjetas el capítulo
  // tampoco (ChapterSection): nada de un encabezado sobre el vacío.
  const { data } = useAchievementsOverview('all');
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
      {/* 2-3. Huecos E1 y E3 */}
    </ChapterSection>
  );
};
