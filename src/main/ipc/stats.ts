import { handle } from './contractHandlers';
import { appCtx } from '../db/v2/appDb';
import {
  getDeviceSessionStats,
  getJourneyEntries,
  getSessionStats,
  getStatsInsights,
} from '../db/v2/queries/stats';

// Estadísticas agregadas en el main (AFTERPLAY-2.0.md §15.6, F-41): el
// renderer deja de recorrer todas las sesiones y recibe el resumen ya hecho.
export const registerStatsHandlers = (): void => {
  handle('stats:getSessionStats', async () => {
    return getSessionStats(appCtx());
  });

  // El mismo resumen con las sesiones de un dispositivo (filtro Device).
  handle('stats:getDeviceSessionStats', async (_event, deviceId: string) => {
    return getDeviceSessionStats(appCtx(), deviceId);
  });

  handle('stats:getJourney', async () => {
    return getJourneyEntries(appCtx());
  });

  // Los hechos compartidos de las tarjetas de Stats (solo lectura).
  handle('stats:getInsights', async () => {
    return getStatsInsights(appCtx());
  });
};
