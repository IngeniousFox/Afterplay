import type { GameId } from '../../../../../shared/entityIds';
import { useAchievementsOverview } from '../../../hooks/achievements';
import { useStatsInsights } from '../../../hooks/stats';
import { AchievementsShowcase } from '../AchievementsShowcase';
import { E1AchievementTiming } from '../cards/E1AchievementTiming';
import { E2AchievementRate } from '../cards/E2AchievementRate';
import { E3RarestPerYear } from '../cards/E3RarestPerYear';
import { ChapterRow, ChapterSection } from './ChapterSection';

// CAPÍTULO 7 (YOU): «THE CABINET». Los logros de todo el historial (la vitrina
// de siempre, sin filtro de año; la de un año concreto sale en Overview).
//
// SLOTS, en este orden (ver kit/README.md):
//   1. La vitrina actual (fama, rareza, 100 %, casi)   [hecho]
//   2. E1 «Cuándo caen tus logros»                     [hecho] cards/E1AchievementTiming
//   3. E3 «La línea de tus hazañas»                    [hecho] cards/E3RarestPerYear
//   La opcional («x» de la propuesta), al final:
//   4. E2 «Logros por hora»                            [hecho] cards/E2AchievementRate
//
// Las series de desbloqueos (fechas y rareza por juego, tamaño del catálogo)
// y los candidatos a hazaña de cada año llegan en
// `useStatsInsights().insights`; el adaptador está en cards/cabinetAdapter.ts.
//
// Jerarquía: la vitrina abre (es la pieza que manda). Detrás, E3 sin caja,
// la línea de hazañas con la portada de cada juego, y al final las dos
// gráficas en caja, de anchos distintos: E2 ancha y E1 estrecha.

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
      {/* 3. E3, suelta */}
      {hasUnlocks && <E3RarestPerYear insights={insights} onOpenGame={onOpenGame} />}
      {/* 4 y 2. E2 ancha, E1 estrecha */}
      {hasUnlocks && (
        <ChapterRow layout="wide-narrow">
          <E2AchievementRate insights={insights} />
          <E1AchievementTiming insights={insights} />
        </ChapterRow>
      )}
    </ChapterSection>
  );
};
