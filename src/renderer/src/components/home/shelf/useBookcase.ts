import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import {
  buildBookcase,
  type Bookcase,
  type BookcaseGame,
} from '../../../../../shared/domain/home/bookcase';
import { playthroughHoursOf, type StatsInsights } from '../../../../../shared/domain/statsInsights';
import { statsInsightsQueryOptions } from '../../../hooks/stats';

// LOS DATOS DEL MUEBLE ENTERO. Salen de los hechos de Stats
// (`stats:getInsights`, la misma caché que Stats y el resto de la app): cada
// partida trae ya su plataforma jugada (lo único fiable para «emulado»), sus
// eventos con fecha y precisión, y sus horas por origen; los logros vienen por
// fuente (`bySource`), que es como se puede decir «todos» sin sumar catálogos.
//
// `enabled: false` no pide nada: el mueble no se lee hasta que se abre.

export type BookcaseData = {
  bookcase: Bookcase | null;
  isLoading: boolean;
};

export const bookcaseGamesOf = (insights: StatsInsights): BookcaseGame[] => {
  const sourcesByGame = new Map(
    insights.achievements.map((series) => [series.gameId, series.bySource]),
  );
  return insights.games
    .filter((game) => !game.planned)
    .map((game) => ({
      id: game.gameId,
      title: game.title,
      coverUrl: game.coverUrl,
      hltbMain: game.hltb.main,
      endless: game.endless,
      playthroughs: game.playthroughs.map((playthrough) => ({
        id: playthrough.id,
        platform: playthrough.platform,
        hours: playthroughHoursOf(playthrough),
        events: playthrough.events,
      })),
      achievements: sourcesByGame.get(game.gameId) ?? [],
    }));
};

export const useBookcase = (enabled = true): BookcaseData => {
  const query = useQuery({ ...statsInsightsQueryOptions, enabled });
  // Solo el año de hoy entra en el cálculo (hasta dónde llegan los años vacíos).
  const year = new Date().getFullYear();
  const bookcase = useMemo(
    () =>
      query.data
        ? buildBookcase({
            now: new Date(year, 6, 1).getTime(),
            games: bookcaseGamesOf(query.data),
          })
        : null,
    [query.data, year],
  );
  return { bookcase, isLoading: enabled && query.isLoading };
};
