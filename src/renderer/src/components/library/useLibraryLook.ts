import { useCallback, useMemo } from 'react';
import { playDayMsOf } from '../../../../shared/playDay';
import { useSessionsInRange } from '../../hooks/sessions';
import { useNow } from '../../hooks/useNow';
import { fallbackLight } from '../sessions/tower/gameLight';
import { useGameLight, useGameLights, type GameLightSource } from '../sessions/tower/useGameLights';
import { weeklyPlayByGame, weeksRange } from './libraryLook';

const NO_WEEKS = new Map<string, number[]>();

/**
 * Las doce semanas de cada juego, de UNA consulta: las sesiones de la ventana
 * (`sessions:getRange`), repartidas por juego y semana en el renderer.
 */
export const useWeeklyPlay = (): Map<string, number[]> => {
  const today = playDayMsOf(useNow(true, 60_000));
  const range = useMemo(() => weeksRange(today), [today]);
  const { data } = useSessionsInRange(range);
  return useMemo(() => (data ? weeklyPlayByGame(data, today) : NO_WEEKS), [data, today]);
};

// La luz de un juego es la de su carátula (la misma lectura cacheada que las
// ventanas del edificio de Sesiones). Mientras no se sabe, o si la carátula no
// da color, null: quien la pinta usa un brillo neutro, no el color del id.
const settled = (gameId: string, light: string): string | null =>
  light === fallbackLight(gameId) ? null : light;

export const useCoverGlows = (
  games: readonly GameLightSource[],
): ((gameId: string) => string | null) => {
  const lightOf = useGameLights(games);
  return useCallback((gameId: string) => settled(gameId, lightOf(gameId)), [lightOf]);
};

export const useCoverGlow = (gameId: string, coverUrl: string | null): string | null =>
  settled(gameId, useGameLight(gameId, coverUrl));
