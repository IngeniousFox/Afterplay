import { invoke } from '../ipc';
import type { JourneyEntrySummary } from '../../shared/domain/journeyEntries';
import type { SessionStats } from '../../shared/domain/sessionStats';
import type { JourneyTimeline } from '../../shared/memory/journeyMonths';
import type { StatsInsights } from '../../shared/domain/statsInsights';

// Agregados de las Estadísticas calculados en el main (§15.6, F-41).
export const statsApi = {
  getSessionStats: (): Promise<SessionStats> => invoke('stats:getSessionStats'),
  /** El mismo resumen, solo con las sesiones de un dispositivo (filtro Device de Stats). */
  getDeviceSessionStats: (deviceId: string): Promise<SessionStats> =>
    invoke('stats:getDeviceSessionStats', deviceId),
  getJourney: (): Promise<JourneyEntrySummary[]> => invoke('stats:getJourney'),
  getJourneyTimeline: (): Promise<JourneyTimeline> => invoke('stats:getJourneyTimeline'),
  // J9: guarda como PNG una región de la ventana (la tarjeta para compartir).
  exportPng: (rect: {
    x: number;
    y: number;
    width: number;
    height: number;
    name: string;
  }): Promise<string | null> => invoke('journey:exportPng', rect),
  /** Los hechos compartidos de las tarjetas de Stats (`StatsInsights`). */
  getInsights: (): Promise<StatsInsights> => invoke('stats:getInsights'),
};
