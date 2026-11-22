import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PlayerDnaState } from '../../../shared/playerDna';
import { queryKeys } from './queryKeys';

// «Tu ADN de jugador» (Stats > Overview). El perfil vive en el main (una
// caché JSON en userData) y solo se escribe a petición. La query cuelga de
// ['stats'], así que cualquier cambio de sesiones o juegos vuelve a preguntar
// si el perfil se ha quedado viejo. Mientras el main está generando (por
// ejemplo, si volviste a Stats a mitad), se pregunta cada poco hasta que acaba.
export const usePlayerDna = (): UseQueryResult<PlayerDnaState, Error> =>
  useQuery({
    queryKey: queryKeys.stats.playerDna,
    queryFn: () => window.api.playerDna.get(),
    staleTime: Infinity,
    refetchInterval: (query) => (query.state.data?.running ? 1500 : false),
  });

export const useGeneratePlayerDna = (): UseMutationResult<PlayerDnaState, Error, void> => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => window.api.playerDna.generate(),
    onSuccess: (state) => queryClient.setQueryData(queryKeys.stats.playerDna, state),
  });
};
