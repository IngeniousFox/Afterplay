import { useMemo } from 'react';
import type { GameId } from '../../../../../shared/entityIds';
import type { SessionStats } from '../../../../../shared/domain/sessionStats';
import type {
  GameListItem,
  SpendEventSummary,
  StateEventSummary,
} from '../../../../../shared/types';
import { useAchievementsOverview } from '../../../hooks/achievements';
import { yearTotals } from '../../../lib/statsTotals';
import { AchievementsShowcase } from '../AchievementsShowcase';
import { BacklogDebtCard } from '../BacklogDebtCard';
import { CompletedGallery } from '../CompletedGallery';
import { GameAgeDonut } from '../GameAgeDonut';
import { MostPlayedList } from '../MostPlayedList';
import { spendInRange } from '../chartWindows';
import { SpendByMonthChart } from '../SpendByMonthChart';
import { StatusBreakdown } from '../StatusBreakdown';
import type { Year } from '../YearPicker';
import {
  finishesHeadline,
  InsightLine,
  leaderShareHeadline,
  spendHeadline,
  useHeadlineCandidate,
} from '../kit';
import { B1TagFingerprint } from '../cards/B1TagFingerprint';
import { D3InGameSpend } from '../cards/D3InGameSpend';
import { F2Platforms } from '../cards/F2Platforms';
import { G1Devices } from '../cards/G1Devices';
import { ChapterRow, ChapterSection } from './ChapterSection';

// CAPÍTULO 2 DE OVERVIEW: «WHAT YOU PLAYED». Los juegos del periodo. Responde
// a Year (y a Device en lo que sale de horas: más jugados, géneros, edad).
//
// SLOTS, en este orden (ver kit/README.md). Jerarquía: manda la tira de
// terminados (de lado a lado, portadas grandes); los más jugados y tus
// máquinas van sin caja; el resto, tarjetas de anchos distintos.
//   1. Más jugados (top 6, sin caja, portadas)         [hecho]
//   2. Estados · edad                                  [hecho]
//   3. Terminados del periodo (destacado + tira)      [hecho; la pieza principal]
//   4. B1 «Tu huella de etiquetas»                     [hecho: sustituye al radar de géneros]
//   5. Movimiento del backlog del año                  [hecho; solo con un año elegido]
//   6. Gasto del periodo                               [hecho; sin gasto, una línea]
//   7. Logros del año (la vitrina filtrada por año)    [hecho; solo con un año elegido:
//      con «All time» la vitrina vive en You › The cabinet]
//   Al final, las ideas `x` de este capítulo (WF), cada una con su cálculo:
//   8. F2 «Dónde juegas»: plataformas, origen y emulación   [hecho]
//   9. D3 «Compras frente a gasto dentro del juego»          [hecho; sin gasto, nada]
//  10. G1 «Tus máquinas, tus costumbres» (sin caja)    [hecho; aparece cuando un PC
//      de la 2.0 tiene sesiones en el periodo]

// La vitrina filtrada por un año, con su rótulo. Misma regla de silencio que
// AchievementsShowcase: sin logros ni juegos perfectos ese año, nada.
const YearAchievements = ({
  year,
  onOpenGame,
}: {
  year: number;
  onOpenGame: (gameId: GameId) => void;
}): React.JSX.Element | null => {
  const { data } = useAchievementsOverview(year);
  if (!data || ((data.yearTotals?.total ?? 0) === 0 && data.perfectGames.length === 0)) return null;
  return (
    <div className="afterplay-stats-year-achievements flex flex-col gap-3">
      <h3 className="mt-4 text-lead font-semibold text-bone">Achievements in {year}</h3>
      <AchievementsShowcase year={year} onOpenGame={onOpenGame} />
    </div>
  );
};

export type WhatYouPlayedChapterProps = {
  year: Year;
  deviceId: string | null;
  years: readonly number[];
  games: GameListItem[];
  /** Para el movimiento del backlog del año. */
  plannedGames: GameListItem[];
  hoursByGame: Map<GameId, number>;
  totalHours: number;
  sessionStats: Pick<SessionStats, 'gameYearSeconds'>;
  stateEvents: StateEventSummary[];
  spendEvents: SpendEventSummary[];
  onOpenGame: (gameId: GameId) => void;
};

export const WhatYouPlayedChapter = ({
  year,
  deviceId,
  years,
  games,
  plannedGames,
  hoursByGame,
  totalHours,
  sessionStats,
  stateEvents,
  spendEvents,
  onOpenGame,
}: WhatYouPlayedChapterProps): React.JSX.Element => {
  const playedEntries = useMemo(
    () =>
      games.map((game) => ({
        id: game.id,
        title: game.title,
        coverUrl: game.coverUrl,
        hours: hoursByGame.get(game.id) ?? 0,
      })),
    [games, hoursByGame],
  );

  // Edad de los juegos: misma base de horas que Most Played.
  const ageEntries = useMemo(
    () =>
      games.map((game) => ({
        hours: hoursByGame.get(game.id) ?? 0,
        releaseYear: game.releaseYear,
      })),
    [games, hoursByGame],
  );

  // Titulares: terminados, cuota del líder y gasto frente a tus otros años.
  const leader = useMemo(() => {
    const top = playedEntries
      .filter((entry) => entry.hours > 0)
      .sort((a, b) => b.hours - a.hours || a.title.localeCompare(b.title))[0];
    return top && totalHours > 0 ? { title: top.title, share: top.hours / totalHours } : null;
  }, [playedEntries, totalHours]);
  const otherLeaderShares = useMemo(() => {
    if (year === 'all' || deviceId !== null) return [];
    return years
      .filter((other) => other !== year)
      .flatMap((other) => {
        const totals = yearTotals(games, sessionStats, [], other);
        if (totals.totalHours <= 0) return [];
        const best = Math.max(...totals.hoursByGame.values());
        return [best / totals.totalHours];
      });
  }, [year, deviceId, years, games, sessionStats]);
  useHeadlineCandidate('what-you-played.finishes', finishesHeadline(stateEvents, year));
  useHeadlineCandidate(
    'what-you-played.leader-share',
    deviceId === null ? leaderShareHeadline(leader, otherLeaderShares, year) : null,
  );
  useHeadlineCandidate(
    'what-it-cost.spend',
    deviceId === null ? spendHeadline(spendEvents, year) : null,
  );

  const hasSpend = deviceId === null && spendInRange(spendEvents, year) > 0;

  return (
    <ChapterSection
      id="what-you-played"
      title="What you played"
      description="Leaders, finishes and the shape of the library behind the hours."
      order={2}
    >
      {/* 1. Más jugados: sin caja, portadas */}
      <MostPlayedList entries={playedEntries} year={year} onOpenGame={onOpenGame} />
      {/* 2. Estados · edad */}
      <ChapterRow>
        {year === 'all' ? (
          <StatusBreakdown mode="all-time" games={games} />
        ) : (
          <StatusBreakdown mode="year" stateEvents={stateEvents} year={year} />
        )}
        <GameAgeDonut entries={ageEntries} year={year} />
      </ChapterRow>
      {/* 3. Terminados: la pieza que manda, de lado a lado */}
      <CompletedGallery
        stateEvents={stateEvents}
        games={games}
        year={year}
        onOpenGame={onOpenGame}
      />
      {/* 4. B1 Tu huella de etiquetas */}
      <B1TagFingerprint year={year} deviceId={deviceId} />
      {/* 5. Movimiento del backlog del año (con «All time», la previsión vive en You) */}
      {year !== 'all' && (
        <BacklogDebtCard
          games={games}
          plannedGames={plannedGames}
          stateEvents={stateEvents}
          year={year}
        />
      )}
      {/* 6. Gasto del periodo */}
      {/* P2-H12: with a device picked, the hero already says once that
          spending is not tied to a device; the spend cards stay out. */}
      {hasSpend ? (
        <SpendByMonthChart spendEvents={spendEvents} year={year} />
      ) : (
        deviceId === null && (
          <InsightLine
            id="what-you-played.spend"
            title={year === 'all' ? 'Spent per year' : `Spent per month in ${year}`}
            text={`No purchases logged ${year === 'all' ? 'yet' : `in ${year}`}.`}
          />
        )
      )}
      {/* 7. Logros del año (con «All time», en You › The cabinet) */}
      {year !== 'all' && <YearAchievements year={year} onOpenGame={onOpenGame} />}
      {/* 8-10. Las ideas `x`: plataformas, gasto dentro del juego, tus máquinas */}
      <F2Platforms year={year} deviceId={deviceId} />
      <D3InGameSpend year={year} deviceId={deviceId} />
      <G1Devices year={year} deviceId={deviceId} />
    </ChapterSection>
  );
};
