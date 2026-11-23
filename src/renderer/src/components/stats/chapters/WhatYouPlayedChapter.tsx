import { useMemo } from 'react';
import type { GameId } from '../../../../../shared/entityIds';
import type { SessionStats } from '../../../../../shared/domain/sessionStats';
import type {
  GameListItem,
  SpendEventSummary,
  StateEventSummary,
} from '../../../../../shared/types';
import { useAchievementsOverview } from '../../../hooks/achievements';
import { mapGenreToAxis } from '../../../lib/genreAxes';
import { yearTotals } from '../../../lib/statsTotals';
import { AchievementsShowcase } from '../AchievementsShowcase';
import { BacklogDebtCard } from '../BacklogDebtCard';
import { CompletedGallery } from '../CompletedGallery';
import { GameAgeDonut } from '../GameAgeDonut';
import { GenreRadar } from '../GenreRadar';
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
import { ChapterRow, ChapterSection } from './ChapterSection';

// CAPÍTULO 2 DE OVERVIEW: «WHAT YOU PLAYED». Los juegos del periodo. Responde
// a Year (y a Device en lo que sale de horas: más jugados, géneros, edad).
//
// SLOTS, en este orden (ver kit/README.md):
//   1. Más jugados (top 6) · géneros · estados        [hecho]
//   2. B1 «Tu huella de etiquetas»                     [hueco: sustituirá al radar de géneros]
//   3. Terminados del año (tira → Journey) · edad      [hecho]
//   4. Movimiento del backlog del año                  [hecho; solo con un año elegido]
//   5. Gasto del periodo                               [hecho; sin gasto, una línea]
//   6. Logros del año (la vitrina filtrada por año)    [hecho; solo con un año elegido:
//      con «All time» la vitrina vive en You › The cabinet]
//   (F2, D3 y G1 quedaron fuera de la propuesta.)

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

  // Edad de los juegos: misma base de horas que Most Played y el radar.
  const ageEntries = useMemo(
    () =>
      games.map((game) => ({
        hours: hoursByGame.get(game.id) ?? 0,
        releaseYear: game.releaseYear,
      })),
    [games, hoursByGame],
  );

  // Radar de géneros: cada juego cuenta para el eje de su género principal
  // (genres[0]) con las horas del periodo.
  const minutesByAxis = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const game of games) {
      const axis = mapGenreToAxis(game.genres?.[0] ?? null);
      if (axis === null) continue;
      totals[axis] = (totals[axis] ?? 0) + (hoursByGame.get(game.id) ?? 0) * 60;
    }
    return totals;
  }, [games, hoursByGame]);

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
      {/* 1. Más jugados · géneros · estados */}
      <ChapterRow layout="thirds">
        <MostPlayedList entries={playedEntries} onOpenGame={onOpenGame} />
        <GenreRadar minutesByAxis={minutesByAxis} />
        {year === 'all' ? (
          <StatusBreakdown mode="all-time" games={games} />
        ) : (
          <StatusBreakdown mode="year" stateEvents={stateEvents} year={year} />
        )}
      </ChapterRow>
      {/* 2. Hueco B1 */}
      {/* 3. Terminados · edad */}
      <ChapterRow>
        <CompletedGallery
          stateEvents={stateEvents}
          games={games}
          year={year}
          onOpenGame={onOpenGame}
        />
        <GameAgeDonut entries={ageEntries} year={year} />
      </ChapterRow>
      {/* 4. Movimiento del backlog del año (con «All time», la previsión vive en You) */}
      {year !== 'all' && (
        <BacklogDebtCard
          mode="year"
          games={games}
          plannedGames={plannedGames}
          stateEvents={stateEvents}
          year={year}
        />
      )}
      {/* 5. Gasto del periodo */}
      {hasSpend ? (
        <SpendByMonthChart spendEvents={spendEvents} year={year} />
      ) : (
        <InsightLine
          id="what-you-played.spend"
          title={year === 'all' ? 'Spent per year' : `Spent per month in ${year}`}
          text={
            deviceId !== null
              ? 'Spending is not tied to a device.'
              : `No purchases logged ${year === 'all' ? 'yet' : `in ${year}`}.`
          }
        />
      )}
      {/* 6. Logros del año (con «All time», en You › The cabinet) */}
      {year !== 'all' && <YearAchievements year={year} onOpenGame={onOpenGame} />}
    </ChapterSection>
  );
};
