import { useMemo } from 'react';
import type { H4Result } from '../../../../../shared/domain/insights/dh';
import { EMPTY_SESSION_STATS } from '../../../../../shared/domain/sessionStats';
import type { SpendEventSummary, StateEventSummary } from '../../../../../shared/types';
import { useGames } from '../../../hooks/games';
import { useSpendEvents } from '../../../hooks/spend';
import { useStateEvents } from '../../../hooks/stateEvents';
import { useSessionStats, useStatsInsights } from '../../../hooks/stats';
import { useHeadlineCandidate } from '../kit';
import { officialYears } from './compareAdapter';
import { useAllSessionsList } from './whatYouPlayedData';
import { yearPhraseCandidates, yearPhrasesOf } from './whatYouPlayedHeadlines';

// H4 «LA FRASE DEL AÑO» CON REACT, para el hero de Overview. Aparte de
// `whatYouPlayedData` para no meter las cifras de Overview en el arranque.

const NO_SPEND: SpendEventSummary[] = [];
const NO_EVENTS: StateEventSummary[] = [];

/** H4 del año elegido; null con «All time» o con un dispositivo (la historia no es por PC). */
export const useYearPhrases = (year: number | 'all', deviceSelected: boolean): H4Result | null => {
  const { insights } = useStatsInsights();
  const { data: games } = useGames();
  const sessions = useAllSessionsList();
  // P2-H7: «You played…», «Each hour cost…» say Overview's figures.
  const { data: sessionStats = EMPTY_SESSION_STATS } = useSessionStats();
  const { data: spendEvents = NO_SPEND } = useSpendEvents();
  const { data: stateEvents = NO_EVENTS } = useStateEvents();
  return useMemo(
    () =>
      year === 'all' || deviceSelected || insights.games.length === 0
        ? null
        : yearPhrasesOf(
            insights,
            games ?? [],
            sessions,
            year,
            officialYears(games ?? [], sessionStats, spendEvents, stateEvents),
          ),
    [year, deviceSelected, insights, games, sessions, sessionStats, spendEvents, stateEvents],
  );
};

/** Registra las frases de H4 en los titulares del periodo (huecos fijos). */
export const useYearPhraseHeadlines = (year: number | 'all', deviceSelected: boolean): void => {
  const result = useYearPhrases(year, deviceSelected);
  const candidates = useMemo(() => yearPhraseCandidates(result), [result]);
  useHeadlineCandidate('overview.year-phrase.1', candidates[0] ?? null);
  useHeadlineCandidate('overview.year-phrase.2', candidates[1] ?? null);
  useHeadlineCandidate('overview.year-phrase.3', candidates[2] ?? null);
};
