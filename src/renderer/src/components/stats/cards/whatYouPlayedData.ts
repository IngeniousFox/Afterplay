import { useMemo } from 'react';
import type { H4Result } from '../../../../../shared/domain/insights/dh';
import type { SessionWithGame } from '../../../../../shared/types';
import { useGames } from '../../../hooks/games';
import { useSessionsInRange } from '../../../hooks/sessions';
import { useStatsInsights } from '../../../hooks/stats';
import { useHeadlineCandidate } from '../kit';
import { yearPhraseCandidates, yearPhrasesOf } from './whatYouPlayedHeadlines';

// LOS DATOS CON REACT de «What you played» y del hero.
//
// LAS SESIONES SUELTAS que necesitan G1 (tus máquinas) y H4 (la frase del
// año): el DTO de Stats trae segundos por partida y dispositivo, pero no cada
// sesión con su hora de inicio. Una sola consulta de todo el historial,
// compartida (misma clave) por el hero y el capítulo. Incluye las
// `legacy_manual` (isManual): el adaptador las marca como no medidas.

const NO_SESSIONS: SessionWithGame[] = [];

export const useAllSessions = (): SessionWithGame[] => {
  // El rango se fija al montar: hasta el final de hoy. Una sesión de mañana
  // llegará con la invalidación de `sessions` de siempre al remontar.
  const range = useMemo(() => {
    const today = new Date();
    return {
      from: new Date(2000, 0, 1),
      to: new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1),
    };
  }, []);
  return useSessionsInRange(range).data ?? NO_SESSIONS;
};

/** H4 del año elegido; null con «All time» o con un dispositivo (la historia no es por PC). */
export const useYearPhrases = (year: number | 'all', deviceSelected: boolean): H4Result | null => {
  const { insights } = useStatsInsights();
  const { data: games } = useGames();
  const sessions = useAllSessions();
  return useMemo(
    () =>
      year === 'all' || deviceSelected || insights.games.length === 0
        ? null
        : yearPhrasesOf(insights, games ?? [], sessions, year),
    [year, deviceSelected, insights, games, sessions],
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
