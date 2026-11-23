import type { GameId } from '../../../../../shared/entityIds';
import { EMPTY_SESSION_STATS } from '../../../../../shared/domain/sessionStats';
import { useGames, usePlannedGames } from '../../../hooks/games';
import { useSessionStats } from '../../../hooks/stats';
import { CabinetChapter } from '../chapters/CabinetChapter';
import { HowYouFinishChapter } from '../chapters/HowYouFinishChapter';
import { WhatDrawsYouChapter } from '../chapters/WhatDrawsYouChapter';
import { WhatItCostsChapter } from '../chapters/WhatItCostsChapter';
import { WhatsNextChapter } from '../chapters/WhatsNextChapter';
import { YourHistoryChapter } from '../chapters/YourHistoryChapter';
import { YourSheetChapter } from '../chapters/YourSheetChapter';

// LA PESTAÑA YOU: cómo eres. Usa TODO tu historial y no cambia con el año ni
// con el dispositivo (por eso la cabecera no enseña esos filtros aquí).
//
//   3. Your history     4. What draws you    5. How you finish
//   6. What it costs    7. The cabinet       8. What's next
//   9. Your sheet (Player DNA, siempre al final)
//
// Los capítulos sin tarjetas no se pintan. Las tarjetas nuevas leen los hechos
// compartidos con `useStatsInsights()`.

export const YouTab = ({
  onOpenGame,
}: {
  onOpenGame: (gameId: GameId) => void;
}): React.JSX.Element => {
  const { data: games = [] } = useGames();
  // Para «Still waiting» y la previsión de What's next.
  const { data: plannedGames = [] } = usePlannedGames();
  const { data: sessionStats = EMPTY_SESSION_STATS } = useSessionStats();

  return (
    <>
      <p className="afterplay-stats-you-intro text-lead text-dust">
        Traits from your whole history. This page does not change with the year.
      </p>
      <YourHistoryChapter />
      <WhatDrawsYouChapter />
      <HowYouFinishChapter />
      <WhatItCostsChapter />
      <CabinetChapter onOpenGame={onOpenGame} />
      <WhatsNextChapter games={games} plannedGames={plannedGames} pace={sessionStats.pace} />
      <YourSheetChapter />
    </>
  );
};
