import type { UseQueryResult } from '@tanstack/react-query';
import { useQuery } from '@tanstack/react-query';
import type { JourneyEntrySummary } from '../../../shared/domain/journeyEntries';
import type { SessionStats } from '../../../shared/domain/sessionStats';
import type { JourneyTimeline } from '../../../shared/memory/journeyMonths';
import { EMPTY_STATS_INSIGHTS, type StatsInsights } from '../../../shared/domain/statsInsights';
import { queryKeys } from './queryKeys';

// Los agregados que el main calcula para las Estadísticas (§15.6, F-41): el
// renderer ya no recorre las sesiones de la biblioteca, lee este resumen.
// staleTime Infinity, como el resto: lo refresca 'data:changed' (ver
// domainQueryKeys: sesiones, juegos, playthroughs, eventos de estado y gasto).
export const sessionStatsQueryOptions = {
  queryKey: queryKeys.stats.sessions,
  queryFn: () => window.api.stats.getSessionStats(),
  staleTime: Infinity,
};

export const useSessionStats = (): UseQueryResult<SessionStats, Error> =>
  useQuery(sessionStatsQueryOptions);

/**
 * El resumen de sesiones para el filtro Device de Stats: con `null`, el de toda
 * la biblioteca (la misma caché que `useSessionStats`); con un id, solo las
 * sesiones medidas en ese dispositivo.
 */
export const useSessionStatsFor = (deviceId: string | null): UseQueryResult<SessionStats, Error> =>
  useQuery<SessionStats, Error, SessionStats, readonly unknown[]>({
    queryKey:
      deviceId === null ? queryKeys.stats.sessions : queryKeys.stats.deviceSessions(deviceId),
    queryFn: () =>
      deviceId === null
        ? window.api.stats.getSessionStats()
        : window.api.stats.getDeviceSessionStats(deviceId),
    staleTime: Infinity,
  });

// Las carátulas del Journey (sin sus sesiones: el rastro del panel flotante se
// pide por juego, ver useGameSessions).
export const journeyQueryOptions = {
  queryKey: queryKeys.stats.journey,
  queryFn: () => window.api.stats.getJourney(),
  staleTime: Infinity,
};

export const useJourneyEntries = (): UseQueryResult<JourneyEntrySummary[], Error> =>
  useQuery(journeyQueryOptions);

// Los meses del Journey con todo lo que pasó en cada uno (compras, logros,
// cambios de estado, calor y eras). Cuelga de stats.all: lo refresca el mismo
// 'data:changed' que a las carátulas.
export const useJourneyTimeline = (): UseQueryResult<JourneyTimeline, Error> =>
  useQuery({
    queryKey: queryKeys.stats.journeyTimeline,
    queryFn: () => window.api.stats.getJourneyTimeline(),
    staleTime: Infinity,
  });

// Los hechos compartidos de las tarjetas de Stats (`stats:getInsights`): un
// DTO por juego y partida, sin notas ni rutas. UNA consulta cacheada para todas
// las pestañas y tarjetas: cada tarjeta filtra por año o dispositivo en el
// renderer. Se refresca con los cinco dominios de `stats.all` y además con
// plan, achievements y devices (domainQueryKeys).
export const statsInsightsQueryOptions = {
  queryKey: queryKeys.stats.insights,
  queryFn: () => window.api.stats.getInsights(),
  staleTime: Infinity,
};

/**
 * Los hechos de Stats. `insights` nunca es undefined: mientras llega, es el DTO
 * vacío (`isLoading` lo distingue de una biblioteca vacía de verdad).
 */
export const useStatsInsights = (): {
  insights: StatsInsights;
  isLoading: boolean;
  error: Error | null;
} => {
  const query = useQuery(statsInsightsQueryOptions);
  return {
    insights: query.data ?? EMPTY_STATS_INSIGHTS,
    isLoading: query.isLoading,
    error: query.error,
  };
};
