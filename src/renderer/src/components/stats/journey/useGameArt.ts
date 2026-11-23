import { useMemo } from 'react';
import { useGames } from '../../../hooks/games';

// Portada, arte de fondo y título de cada juego de la biblioteca, por id: lo
// que pintan el mosaico, las viñetas y la tarjeta para compartir.
export type GameArt = { title: string; coverUrl: string | null; heroUrl: string | null };

export const useGameArt = (): ReadonlyMap<string, GameArt> => {
  const { data: games = [] } = useGames();
  return useMemo(
    () =>
      new Map(
        games.map((game) => [
          game.id,
          { title: game.title, coverUrl: game.coverUrl, heroUrl: game.heroUrl },
        ]),
      ),
    [games],
  );
};
