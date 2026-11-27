import type { GameId } from '../../../../shared/entityIds';
import { useGame } from '../../hooks/games';
import { useImageSrc } from '../../hooks/useImageSrc';

/** La carátula de un juego de la biblioteca (o del Plan), por su id: la caja y el farolillo. */
export const useCoverSrc = (gameId: string | null): string | null => {
  const { data } = useGame((gameId as GameId | null) ?? null);
  return useImageSrc(data?.coverUrl ?? null, 'covers');
};
