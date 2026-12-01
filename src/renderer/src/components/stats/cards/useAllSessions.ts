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
// `isManual`), también las que empiezan después de ahora (STA-H5): una sesión
// con fecha futura —un reloj adelantado, una prueba— cuenta en TODAS las
// tarjetas o en ninguna, y el resumen del main (Hours per month, Session
// length, las rachas de GameStats) ya las cuenta todas. Una sola regla: la
// sesión es de su fecha, sin recortar por «ahora». La clave no cambia nunca,
// así que todos los capítulos la comparten; una sesión nueva llega con la
// invalidación de `sessions` de siempre.

const HISTORY_START = new Date(1990, 0, 1);

/** Sin tope: lo bastante lejos para que ninguna fecha real se quede fuera. */
const HISTORY_END = new Date(2200, 0, 1);

/** El rango compartido: toda la historia, sin recortar por hoy (STA-H5). */
export const allSessionsRange = (): SessionsRangeRequest => ({
  from: HISTORY_START,
  to: HISTORY_END,
});

/**
 * La consulta compartida. `enabled: false` no pide nada (Compare sin dos años
 * que comparar), pero la clave sigue siendo la misma cuando se activa.
 */
export const useAllSessions = (enabled = true): UseQueryResult<SessionWithGame[], Error> => {
  const range = useMemo(() => allSessionsRange(), []);
  return useSessionsInRange(enabled ? range : null);
};
