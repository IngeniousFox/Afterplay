import { useMemo } from 'react';
import type { GameId } from '../../../../../shared/entityIds';
import { EMPTY_SESSION_STATS } from '../../../../../shared/domain/sessionStats';
import { useGames, usePlannedGames } from '../../../hooks/games';
import { useHeatmapSessions } from '../../../hooks/sessions';
import { useSpendEvents } from '../../../hooks/spend';
import { useSessionStatsFor } from '../../../hooks/stats';
import { useStateEvents } from '../../../hooks/stateEvents';
import {
  deviceYearTotals,
  finishedGamesIn,
  measuredHoursIn,
  yearTotals,
} from '../../../lib/statsTotals';
import { revealClass, revealStyle } from '../../../lib/styles';
import { OverviewHero, type HeadlineGame } from '../chapters/OverviewHero';
import { WhatYouPlayedChapter } from '../chapters/WhatYouPlayedChapter';
import { WhenYouPlayedChapter } from '../chapters/WhenYouPlayedChapter';
import type { Year } from '../YearPicker';
import { firstMeasuredDay, HeadlinesProvider, measuredCoverageLabel } from '../kit';

// LA PESTAÑA OVERVIEW: el periodo elegido. Responde a Year y Device.
//
//   0. Hero (cifra, medido/registrado, cifras, líder, tres titulares)
//   1. When you played  (chapters/WhenYouPlayedChapter)
//   2. What you played  (chapters/WhatYouPlayedChapter)
//
// Lee los datos comunes una vez y se los pasa a los capítulos; una tarjeta
// nueva que necesite los hechos compartidos los pide con `useStatsInsights()`.
// `HeadlinesProvider` recoge los titulares que registran las tarjetas.

export type OverviewTabProps = {
  year: Year;
  /** El filtro Device (null = todos). */
  deviceId: string | null;
  deviceName: string | null;
  years: readonly number[];
  onOpenGame: (gameId: GameId) => void;
};

export const OverviewTab = ({
  year,
  deviceId,
  deviceName,
  years,
  onOpenGame,
}: OverviewTabProps): React.JSX.Element => {
  const { data: games = [] } = useGames();
  // Solo para el movimiento del backlog de un año (capítulo 2).
  const { data: plannedGames = [] } = usePlannedGames();
  const { data: sessionStats = EMPTY_SESSION_STATS } = useSessionStatsFor(deviceId);
  const heatmapAll = useHeatmapSessions(year);
  const heatmapSessions = useMemo(
    () =>
      deviceId === null
        ? heatmapAll
        : heatmapAll.filter((session) => session.deviceId === deviceId),
    [heatmapAll, deviceId],
  );
  const { data: spendEvents = [] } = useSpendEvents();
  const { data: stateEvents = [] } = useStateEvents();

  // Las cifras de cabecera del periodo: con un dispositivo, solo lo medido allí.
  const totals = useMemo(
    () =>
      deviceId === null
        ? yearTotals(games, sessionStats, spendEvents, year)
        : deviceYearTotals(games, sessionStats, year),
    [games, sessionStats, spendEvents, year, deviceId],
  );
  const { hoursByGame, totalGames, totalHours, totalSpent, costPerHour } = totals;
  const measuredHours = useMemo(
    () => (deviceId === null ? measuredHoursIn(sessionStats, year) : totalHours),
    [sessionStats, year, deviceId, totalHours],
  );

  // Comparación con el año anterior: solo con un año concreto, sin
  // dispositivo, y si ese año tiene alguna actividad registrada.
  const previousYear = year === 'all' ? null : year - 1;
  const previousTotals = useMemo(
    () =>
      previousYear === null || deviceId !== null
        ? null
        : yearTotals(games, sessionStats, spendEvents, previousYear),
    [previousYear, deviceId, games, sessionStats, spendEvents],
  );
  const comparison =
    previousYear !== null && previousTotals !== null && years.includes(previousYear)
      ? { year: previousYear, metrics: previousTotals }
      : undefined;

  // STA-H6: «Games finished» cuenta JUEGOS, no finales: un juego terminado
  // tres veces en el año es un juego (la galería «Finished» sí enseña cada
  // final). La fecha del final es de calendario (la eligió el usuario).
  const finishedCount = useMemo(() => finishedGamesIn(stateEvents, year), [stateEvents, year]);

  // El líder del periodo: el arte y el titular salen del juego que de verdad
  // lo lidera; hasta el tono de «deep dive» depende de su cuota.
  const headlineGame = useMemo<HeadlineGame | null>(() => {
    let leader: { id: GameId; hours: number; title: string } | null = null;
    for (const game of games) {
      const hours = hoursByGame.get(game.id) ?? 0;
      if (hours <= 0) continue;
      if (
        !leader ||
        hours > leader.hours ||
        (hours === leader.hours && game.title.localeCompare(leader.title) < 0)
      ) {
        leader = { id: game.id, hours, title: game.title };
      }
    }
    const game = leader ? games.find((candidate) => candidate.id === leader.id) : undefined;
    return game && leader
      ? {
          id: game.id,
          title: game.title,
          heroUrl: game.heroUrl,
          coverUrl: game.coverUrl,
          hours: leader.hours,
        }
      : null;
  }, [games, hoursByGame]);

  const coverage = measuredCoverageLabel(sessionStats.days);

  // Horas a mano sin fecha: no son de ningún año (manualHoursAnchor).
  const undatedHours = games.reduce(
    (sum, game) =>
      sum +
      game.manualIterations.reduce(
        (hours, manual) => hours + (manual.year === null ? manual.hours : 0),
        0,
      ),
    0,
  );

  return (
    <HeadlinesProvider>
      <div className={revealClass} style={revealStyle(0)}>
        <OverviewHero
          year={year}
          deviceName={deviceName}
          totalGames={totalGames}
          totalHours={totalHours}
          measuredHours={measuredHours}
          finishedCount={finishedCount}
          totalSpent={totalSpent}
          costPerHour={costPerHour}
          gamesLabel={year === 'all' ? 'Games tracked' : 'Games played'}
          spentLabel={year === 'all' ? 'Total spent' : `Spent in ${year}`}
          measuredSince={firstMeasuredDay(sessionStats.days)}
          undatedHours={undatedHours}
          headlineGame={headlineGame}
          onOpenGame={onOpenGame}
          comparison={comparison}
        />
      </div>
      <WhenYouPlayedChapter
        year={year}
        deviceId={deviceId}
        sessionStats={sessionStats}
        heatmapSessions={heatmapSessions}
        coverage={coverage}
      />
      <WhatYouPlayedChapter
        year={year}
        deviceId={deviceId}
        years={years}
        games={games}
        plannedGames={plannedGames}
        hoursByGame={hoursByGame}
        totalHours={totalHours}
        sessionStats={sessionStats}
        stateEvents={stateEvents}
        spendEvents={spendEvents}
        onOpenGame={onOpenGame}
      />
    </HeadlinesProvider>
  );
};
