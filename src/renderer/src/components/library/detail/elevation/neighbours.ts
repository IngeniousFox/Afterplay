import type { GameListItem } from '../../../../../../shared/types';
import { applyFilters, EMPTY_FILTERS, statusKeyOf } from '../../../../lib/gameFilters';
import { STATUS_META } from '../../../../lib/gameStatus';
import { hrs } from './words';

// LOS VECINOS DE LA CALLE: el juego de antes y el de después en la Library,
// en su orden por defecto (el primero de SORTS en screens/Library.tsx: el
// último jugado arriba), sin filtros. Uno jugado se dibuja como edificio a la
// misma escala; uno sin jugar, como un solar a puntos. Debajo, su nombre y una
// línea de estado. Puro.

/** El orden por defecto de la Library (`SORTS[0]`). */
export const LIBRARY_DEFAULT_SORT = 'last-played' as const;

export type StreetNeighbour = {
  id: string;
  title: string;
  coverUrl: string | null;
  hours: number;
  /** Su duración habitual (para el alto del solar si no se ha jugado). */
  main: number | null;
  played: boolean;
  /** «Beaten, 12h», «Playing, 4h 20m», «Not started». */
  line: string;
  side: 'prev' | 'next';
};

const lineOf = (game: GameListItem): string => {
  if (game.totalHours <= 0) return 'Not started';
  const key = statusKeyOf(game);
  const label = key === 'unplayed' ? 'Played' : STATUS_META[key].label;
  return `${label}, ${hrs(game.totalHours)}`;
};

const toNeighbour = (game: GameListItem, side: 'prev' | 'next'): StreetNeighbour => ({
  id: game.id,
  title: game.title,
  coverUrl: game.coverUrl,
  hours: game.totalHours,
  main: game.hltbMain && game.hltbMain > 0 ? game.hltbMain : null,
  played: game.totalHours > 0,
  line: lineOf(game),
  side,
});

/** El anterior y el siguiente de `selfId` en la Library; null en el extremo o si no está. */
export const neighboursOf = (
  games: readonly GameListItem[],
  selfId: string,
): { prev: StreetNeighbour | null; next: StreetNeighbour | null } => {
  const ordered = applyFilters([...games], { ...EMPTY_FILTERS, sort: LIBRARY_DEFAULT_SORT });
  const index = ordered.findIndex((game) => game.id === selfId);
  if (index < 0) return { prev: null, next: null };
  const before = ordered[index - 1];
  const after = ordered[index + 1];
  return {
    prev: before ? toNeighbour(before, 'prev') : null,
    next: after ? toNeighbour(after, 'next') : null,
  };
};
