import { formatMonthYear } from '../../../../../shared/format';
import { useMemo } from 'react';
import type {
  InsightPlaythrough,
  InsightSession,
  InsightUnlock,
} from '../../../../../shared/domain/insights';
import type {
  DhAchievement,
  DhPlaythrough,
  DhSession,
} from '../../../../../shared/domain/insights/dh';
import type { StatsDay } from '../../../../../shared/domain/sessionStats';
import type { StatsInsights } from '../../../../../shared/domain/statsInsights';
import { useAllSessions } from './useAllSessions';
import { useSessionStats, useStatsInsights } from '../../../hooks/stats';
import {
  gameIdByPlaythrough,
  gameLookupOf,
  toDhAchievements,
  toDhPlaythroughs,
  toDhSessions,
  toInsightPlaythroughs,
  toInsightSessions,
  toInsightUnlocks,
  type GameLookup,
} from './yourHistoryAdapter';

// LOS DATOS DEL CAPÍTULO «YOUR HISTORY», leídos una vez y adaptados para sus
// seis tarjetas. Todo el historial: no responde a Year ni a Device.
//
// Las sesiones salen de la consulta compartida de toda la pantalla
// (`useAllSessions`), que cubre toda la historia: A6 y H2
// necesitan cada sesión medida (no el resumen por días).

export type YourHistoryData = {
  ready: boolean;
  insights: StatsInsights;
  games: GameLookup;
  playthroughOwner: Map<string, string>;
  playthroughs: InsightPlaythrough[];
  sessions: InsightSession[];
  unlocks: InsightUnlock[];
  dhPlaythroughs: DhPlaythrough[];
  dhSessions: DhSession[];
  dhAchievements: DhAchievement[];
  /** Días medidos (cobertura de las gráficas de sesiones). */
  days: StatsDay[];
  /** Sesión → juego, para el desglose. */
  sessionGame: Map<string, string>;
};

const EMPTY_DAYS: StatsDay[] = [];

export const useYourHistoryData = (): YourHistoryData => {
  const { insights, isLoading } = useStatsInsights();
  const { data: sessionStats } = useSessionStats();
  const sessionsQuery = useAllSessions();
  const rawSessions = sessionsQuery.data;

  return useMemo(() => {
    const raw = rawSessions ?? [];
    return {
      ready: !isLoading && !sessionsQuery.isLoading,
      insights,
      games: gameLookupOf(insights),
      playthroughOwner: gameIdByPlaythrough(insights),
      playthroughs: toInsightPlaythroughs(insights),
      sessions: toInsightSessions(raw),
      unlocks: toInsightUnlocks(insights),
      dhPlaythroughs: toDhPlaythroughs(insights),
      dhSessions: toDhSessions(raw),
      dhAchievements: toDhAchievements(insights),
      days: sessionStats?.days ?? EMPTY_DAYS,
      sessionGame: new Map(raw.map((s) => [s.id as string, s.gameId as string])),
    };
  }, [insights, isLoading, rawSessions, sessionsQuery.isLoading, sessionStats]);
};

/** «Mar 2019» de una clave de mes `año * 12 + mes`. */
export const monthKeyLabel = (key: number): string =>
  formatMonthYear(new Date(Math.floor(key / 12), key % 12, 1));

/** «Mar 2019 – Sep 2019», o un solo mes. */
export const monthRangeLabel = (start: number, end: number): string =>
  start === end ? monthKeyLabel(start) : `${monthKeyLabel(start)} – ${monthKeyLabel(end)}`;
