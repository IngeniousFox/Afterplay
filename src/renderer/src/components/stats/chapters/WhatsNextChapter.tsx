import { useMemo } from 'react';
import type { SessionStats } from '../../../../../shared/domain/sessionStats';
import type { GameListItem } from '../../../../../shared/types';
import { returns } from '../../../../../shared/domain/insights/returns';
import { sagas } from '../../../../../shared/domain/insights/sagas';
import { finishChances } from '../../../../../shared/domain/insights/survival';
import { waitingPurchases } from '../../../../../shared/domain/insights/dh/library';
import { whatIf } from '../../../../../shared/domain/insights/dh/whatIf';
import { usePlannedGames } from '../../../hooks/games';
import { useDayNow } from '../../../hooks/useDayNow';
import { useRadarGames } from '../../../hooks/radar';
import { useAllSessions } from '../cards/useAllSessions';
import { useStatsInsights } from '../../../hooks/stats';
import { C8WillYouFinish } from '../cards/C8WillYouFinish';
import { F4StillWaiting } from '../cards/F4StillWaiting';
import { H3WaitingSummary } from '../cards/H3WaitingSummary';
import { H3WhatIf } from '../cards/H3WhatIf';
import { WhatsNextSagaReleases } from '../cards/WhatsNextSagaReleases';
import {
  activeForWhatIf,
  lastActivityByGame,
  ratiosForWhatIf,
  recentHoursPerWeek,
  toDhPlanEntries,
  toDhPlaythroughs,
  toDhPurchases,
  toInsightLibrary,
  toInsightPlaythroughs,
  toInsightSessions,
  upcomingEntries,
  waitingSummary,
} from '../cards/whatsNextAdapter';
import { ChapterRow, ChapterSection } from './ChapterSection';

// CAPÍTULO 8 (YOU): «WHAT'S NEXT». Posibilidad, no deuda: foto de hoy.
//
// SLOTS, en este orden (ver kit/README.md):
//   1. H3 «¿Y si…?»                    [hecho] con «Everything waiting» al lado:
//      la previsión de «Backlog debt» resumida (cards/H3WaitingSummary)
//   2. C8 «¿Lo terminarás?»            [hecho]
//   3. F4 «Lo que compraste y sigue esperando»   [hecho]
//   4. Próximas entregas de tus sagas (radar_games + B4)   [hecho]
//
// Jerarquía: H3 manda (pieza principal, de lado a lado, con las portadas de
// la cola en la tira). Debajo, C8 sin caja y a lo ancho (fila de portadas con
// su «8 in 10»); luego F4 y «Everything waiting» en caja, de anchos
// distintos; y al final las próximas entregas, sin caja, con sus portadas
// grandes.
//
// Las tarjetas sin muestra se reducen a una línea y van al final, juntas,
// para no dejar una caja punteada estirada al lado de una tarjeta llena.

export type WhatsNextChapterProps = {
  games: GameListItem[];
  plannedGames: GameListItem[];
  pace: SessionStats['pace'];
};

const EMPTY_SESSIONS: never[] = [];

export const WhatsNextChapter = ({
  games,
  plannedGames,
  pace,
}: WhatsNextChapterProps): React.JSX.Element | null => {
  // Una foto de hoy, que cambia con el día de juego (06:00) si Stats sigue abierta.
  const now = useDayNow('play');
  const { insights } = useStatsInsights();
  const { data: pinnedPlan = [] } = usePlannedGames();
  const { data: radar = [] } = useRadarGames();
  const { data: rawSessions = EMPTY_SESSIONS } = useAllSessions();

  const data = useMemo(() => {
    const covers = new Map(insights.games.map((game) => [game.gameId, game.coverUrl]));
    const titles = new Map(insights.games.map((game) => [game.gameId, game.title]));
    const insightPlaythroughs = toInsightPlaythroughs(insights);
    const dhPlaythroughs = toDhPlaythroughs(insights);
    const sessions = toInsightSessions(rawSessions);

    // H3
    const planEntries = toDhPlanEntries(pinnedPlan);
    const active = activeForWhatIf(insights, dhPlaythroughs, now);
    const ratios = ratiosForWhatIf(insightPlaythroughs);
    const queueSize = whatIf(planEntries, active.playthroughs, {
      hoursPerWeek: 1,
      ratioByGenre: ratios.ratioByGenre,
      defaultRatio: ratios.defaultRatio,
      now: new Date(now),
    }).queue.length;

    // C8, F4 y las sagas
    const chances = finishChances(insightPlaythroughs, sessions, returns(sessions, now), now);
    const waiting = waitingPurchases(toDhPurchases(insights), dhPlaythroughs, {
      now: new Date(now),
    });
    const library = toInsightLibrary(insights);
    const upcoming = upcomingEntries(radar, library, sagas(insightPlaythroughs, library).sagas);

    return {
      covers,
      titles,
      planEntries,
      active,
      ratios,
      queueSize,
      chances,
      waiting,
      upcoming,
      lastActivity: lastActivityByGame(insights),
    };
  }, [insights, rawSessions, pinnedPlan, radar, now]);

  const summary = useMemo(() => waitingSummary(games, plannedGames), [games, plannedGames]);
  const recentPerWeek = recentHoursPerWeek(pace, now);

  const h3 = (
    <H3WhatIf
      key="h3"
      planEntries={data.planEntries}
      playthroughs={data.active.playthroughs}
      parked={data.active.parked}
      ratioByGenre={data.ratios.ratioByGenre}
      defaultRatio={data.ratios.defaultRatio}
      ratioSample={data.ratios.ratioSample}
      queueSize={data.queueSize}
      recentPerWeek={recentPerWeek}
      covers={data.covers}
      now={now}
    />
  );
  const waitingCard = (
    <H3WaitingSummary key="waiting" summary={summary} recentPerWeek={recentPerWeek} />
  );
  const c8 = (
    <C8WillYouFinish
      key="c8"
      result={data.chances}
      lastActivity={data.lastActivity}
      covers={data.covers}
    />
  );
  const f4 = <F4StillWaiting key="f4" result={data.waiting} covers={data.covers} />;
  const releases = (
    <WhatsNextSagaReleases
      key="releases"
      entries={data.upcoming}
      libraryCovers={data.covers}
      libraryTitles={data.titles}
      now={now}
    />
  );

  // Qué tarjetas tienen muestra (mismas reglas que cada tarjeta).
  const ready = {
    h3: data.queueSize >= 1,
    waiting: summary.pendingCount >= 1,
    c8: data.chances.items.length >= 1,
    f4: data.waiting.enough && data.waiting.games.length > 0,
    releases: data.upcoming.length >= 1,
  };
  const lines = [
    !ready.h3 && h3,
    !ready.waiting && waitingCard,
    !ready.c8 && c8,
    !ready.f4 && f4,
    !ready.releases && releases,
  ].filter(Boolean);

  return (
    <ChapterSection
      id="whats-next"
      title="What's next"
      description="What waits for you, as possibility rather than debt."
      order={6}
    >
      {/* 1. H3, a lo ancho */}
      {ready.h3 && h3}
      {/* 2. C8, la fila de portadas, suelta y a lo ancho */}
      {ready.c8 && c8}
      {/* 3. F4 y lo que espera, las dos en caja y de anchos distintos */}
      {(ready.f4 || ready.waiting) && (
        <ChapterRow layout="wide-narrow">
          {ready.f4 && f4}
          {ready.waiting && waitingCard}
        </ChapterRow>
      )}
      {/* 4. Las próximas entregas, sueltas y a lo ancho */}
      {ready.releases && releases}
      {lines.length > 0 && <div className="flex flex-col gap-2">{lines}</div>}
    </ChapterSection>
  );
};
