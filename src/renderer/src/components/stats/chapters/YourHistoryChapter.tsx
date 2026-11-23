import type { GameListItem, StateEventSummary } from '../../../../../shared/types';
import { BacklogFlowChart } from '../BacklogFlowChart';
import { ChapterSection } from './ChapterSection';

// CAPÍTULO 3 (YOU): «YOUR HISTORY». De dónde vienes: todo el historial, no
// cambia con el año.
//
// SLOTS, en este orden (ver kit/README.md):
//   1. A6 «Tus eras»                                   [hueco]
//   2. A9 «Trece años de un vistazo»                   [hueco]
//   3. F1 «Tu estantería por estados»                  [hueco: sustituirá al Backlog flow]
//   4. Backlog flow (carriles con escala propia)       [hecho]
//   5. F5 «Tus juegos infinitos»                       [hueco]
//   6. A2 «Tu año tipo»                                [hueco]
//   7. H2 «Tus récords y cuándo los batiste»           [hueco]

export type YourHistoryChapterProps = {
  games: GameListItem[];
  plannedGames: GameListItem[];
  stateEvents: StateEventSummary[];
};

export const YourHistoryChapter = ({
  games,
  plannedGames,
  stateEvents,
}: YourHistoryChapterProps): React.JSX.Element | null => (
  <ChapterSection
    id="your-history"
    title="Your history"
    description="Where your library came from, across every year you have logged."
    order={1}
  >
    {/* 1-3. Huecos A6, A9 y F1 */}
    {/* 4. Backlog flow */}
    <BacklogFlowChart
      games={games}
      plannedGames={plannedGames}
      stateEvents={stateEvents}
      year="all"
    />
    {/* 5-7. Huecos F5, A2 y H2 */}
  </ChapterSection>
);
