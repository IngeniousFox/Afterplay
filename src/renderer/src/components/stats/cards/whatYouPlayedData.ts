import type { SessionWithGame } from '../../../../../shared/types';
import { useAllSessions } from './useAllSessions';

// LOS DATOS CON REACT de «What you played» y del hero.
//
// LAS SESIONES SUELTAS que necesitan G1 (tus máquinas) y H4 (la frase del
// año): el DTO de Stats trae segundos por partida y dispositivo, pero no cada
// sesión con su hora de inicio. Salen de la consulta compartida de toda la
// pantalla (`useAllSessions`). Incluye las `legacy_manual` (isManual): el
// adaptador las marca como no medidas.
//
// H4 vive en `yearPhraseData.ts`: este módulo lo importan Home y Plan al
// arrancar (`useAllSessionsList`), y H4 arrastra las cifras de Overview.

const NO_SESSIONS: SessionWithGame[] = [];

/** Todas las sesiones (la consulta compartida), o una lista vacía mientras carga. */
export const useAllSessionsList = (): SessionWithGame[] => useAllSessions().data ?? NO_SESSIONS;
