import { useMemo } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import type { SessionsRangeRequest, SessionWithGame } from '../../../../../shared/types';
import { useSessionsInRange } from '../../../hooks/sessions';

// TODAS LAS SESIONES DE LA PANTALLA STATS, en UNA consulta con UNA clave.
//
// El DTO de Stats trae las sesiones agregadas por partida y dispositivo; las
// tarjetas que necesitan cada sesión con su hora (G1, H4, A1-A9, C1-C9, E1,
// What's next, Compare…) leen esta lista y la filtran en el renderer. Antes
// cada capítulo pedía su propio rango (2000→mañana, 1990→hoy, primera
// medida→mañana…) y la misma historia viajaba hasta cinco veces.
//
// El rango cubre cualquier sesión posible (las de la 1.x incluidas, que traen
// `isManual`) hasta el final de hoy. Depende solo del DÍA en que se monta,
// así que todos los capítulos montados el mismo día comparten la clave; una
// sesión nueva llega con la invalidación de `sessions` de siempre.

const HISTORY_START = new Date(1990, 0, 1);

/** El rango compartido: desde 1990 hasta el final del día de `today`. */
export const allSessionsRange = (today: Date): SessionsRangeRequest => ({
  from: HISTORY_START,
  to: new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1),
});

/**
 * La consulta compartida. `enabled: false` no pide nada (Compare sin dos años
 * que comparar), pero la clave sigue siendo la misma cuando se activa.
 */
export const useAllSessions = (enabled = true): UseQueryResult<SessionWithGame[], Error> => {
  const dayKey = new Date().toDateString();
  const range = useMemo(() => allSessionsRange(new Date(dayKey)), [dayKey]);
  return useSessionsInRange(enabled ? range : null);
};
