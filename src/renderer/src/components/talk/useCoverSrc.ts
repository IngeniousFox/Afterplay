import { useQuery } from '@tanstack/react-query';
import type { GameId } from '../../../../shared/entityIds';
import { useGame } from '../../hooks/games';
import { useImageSrc } from '../../hooks/useImageSrc';
import { igdbIdOf } from './sand';

/** La carátula de un juego de la biblioteca (o del Plan), por su id: la caja y el farolillo. */
export const useCoverSrc = (gameId: string | null): string | null => {
  const { data } = useGame((gameId as GameId | null) ?? null);
  return useImageSrc(data?.coverUrl ?? null, 'covers');
};

/**
 * La carátula del juego de un pronóstico: la de Afterplay si el juego está en
 * la biblioteca o en el Plan; si es de fuera y se conoce su clave de catálogo
 * (`igdb:<n>`), la portada del catálogo (la misma ficha que abre la charla al
 * pulsar un juego de fuera, y por el mismo camino de imágenes). Sin clave, o
 * sin catálogo, ninguna: el farolillo queda de papel, con su título.
 */
export const useCallCoverSrc = (
  gameId: string | null,
  externalId: string | null,
): string | null => {
  const { data: own } = useGame((gameId as GameId | null) ?? null);
  const igdbId = gameId ? null : igdbIdOf(externalId);
  const { data: card } = useQuery({
    queryKey: ['talk', 'catalogGame', igdbId],
    queryFn: () => window.api.talk.catalogGame(igdbId as number),
    enabled: igdbId !== null,
    staleTime: 5 * 60 * 1000,
  });
  const outside = card && card !== 'unavailable' ? card.coverUrl : null;
  return useImageSrc(own?.coverUrl ?? outside ?? null, 'covers');
};
