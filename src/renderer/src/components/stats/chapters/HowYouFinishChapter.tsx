import type { GameId } from '../../../../../shared/entityIds';
import type { SessionStats } from '../../../../../shared/domain/sessionStats';
import type { GameListItem, StateEventSummary } from '../../../../../shared/types';
import { HltbCompareList } from '../HltbCompareList';
import { ChapterSection } from './ChapterSection';

// CAPÍTULO 5 (YOU): «HOW YOU FINISH». ¿Dónde se rompe una partida? Todo el
// historial. Los juegos `endless` van aparte en las tasas de terminados y
// abandonos (regla de la obra).
//
// SLOTS, en este orden (ver kit/README.md):
//   1. C7 «¿Terminas los largos?»                      [hueco]
//   2. C1 «Curva de supervivencia»                     [hueco]
//   3. C10 «¿Terminas más lo que pagas?»               [hueco]
//   4. C3 «HLTB por género y por tramo»                [hueco: sustituirá a «You vs HLTB»]
//   5. You vs HowLongToBeat (últimos terminados)       [hecho]
//   6. C2 «Sprint o fuego lento»                       [hueco]
//   7. C9 «La resaca»                                  [hueco]
//   8. A7 «Tu curva de enganche»                       [hueco]

export type HowYouFinishChapterProps = {
  games: GameListItem[];
  stateEvents: StateEventSummary[];
  sessionStats: Pick<SessionStats, 'iterationSeconds'>;
  onOpenGame: (gameId: GameId) => void;
};

export const HowYouFinishChapter = ({
  games,
  stateEvents,
  sessionStats,
  onOpenGame,
}: HowYouFinishChapterProps): React.JSX.Element | null => (
  <ChapterSection
    id="how-you-finish"
    title="How you finish"
    description="Where a playthrough holds and where it breaks, against the estimates."
    order={3}
  >
    {/* 1-4. Huecos C7, C1, C10 y C3 */}
    {/* 5. You vs HowLongToBeat */}
    <HltbCompareList
      games={games}
      stateEvents={stateEvents}
      stats={sessionStats}
      year="all"
      onOpenGame={onOpenGame}
    />
    {/* 6-8. Huecos C2, C9 y A7 */}
  </ChapterSection>
);
