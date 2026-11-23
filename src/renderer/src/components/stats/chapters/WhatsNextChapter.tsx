import type { SessionStats } from '../../../../../shared/domain/sessionStats';
import type { GameListItem } from '../../../../../shared/types';
import { BacklogDebtCard } from '../BacklogDebtCard';
import { ChapterSection } from './ChapterSection';

// CAPÍTULO 8 (YOU): «WHAT'S NEXT». Posibilidad, no deuda: foto de hoy.
//
// SLOTS, en este orden (ver kit/README.md):
//   1. H3 «¿Y si…?»                                    [hueco: absorberá la previsión de abajo]
//   2. Backlog debt (horas pendientes y horizonte)     [hecho]
//   3. C8 «¿Lo terminarás?»                            [hueco]
//   4. F4 «Lo que compraste y sigue esperando»         [hueco]
//   5. Próximas entregas de tus sagas (radar_games)    [hueco]

export type WhatsNextChapterProps = {
  games: GameListItem[];
  plannedGames: GameListItem[];
  pace: SessionStats['pace'];
};

export const WhatsNextChapter = ({
  games,
  plannedGames,
  pace,
}: WhatsNextChapterProps): React.JSX.Element | null => (
  <ChapterSection
    id="whats-next"
    title="What's next"
    description="What waits for you, as possibility rather than debt."
    order={6}
  >
    {/* 1. Hueco H3 */}
    {/* 2. Backlog debt */}
    <BacklogDebtCard mode="all-time" games={games} plannedGames={plannedGames} pace={pace} />
    {/* 3-5. Huecos C8, F4 y las próximas entregas */}
  </ChapterSection>
);
