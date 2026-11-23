import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import {
  EMPTY_UPCOMING_FEED,
  UPCOMING_PLATFORMS,
  type UpcomingFeed,
  type UpcomingPlatform,
  type UpcomingStatus,
} from '../../../shared/upcoming';
import { queryKeys } from './queryKeys';

// Plan > Upcoming. El calendario es una caché local que arma el main en una
// pasada de fondo: aquí solo se lee. Mientras la pasada corre, el estado se
// vuelve a preguntar cada pocos segundos y, al terminar, se relee el feed.

const RUNNING_POLL_MS = 3000;

/** El calendario guardado. `feed` nunca es undefined: mientras llega, es el vacío. */
export const useUpcomingFeed = (): { feed: UpcomingFeed; isLoading: boolean } => {
  const query = useQuery({
    queryKey: queryKeys.upcoming.feed,
    queryFn: () => window.api.upcoming.getFeed(),
    staleTime: Infinity,
  });
  return { feed: query.data ?? EMPTY_UPCOMING_FEED, isLoading: query.isLoading };
};

/** El estado de la pasada. Al pasar de running a otra cosa, relee el feed. */
export const useUpcomingStatus = (): UseQueryResult<UpcomingStatus, Error> => {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: queryKeys.upcoming.status,
    queryFn: async () => {
      const previous = queryClient.getQueryData<UpcomingStatus>(queryKeys.upcoming.status);
      const next = await window.api.upcoming.getStatus();
      if (previous?.state === 'running' && next.state !== 'running')
        void queryClient.invalidateQueries({ queryKey: queryKeys.upcoming.feed });
      return next;
    },
    refetchInterval: (query) => (query.state.data?.state === 'running' ? RUNNING_POLL_MS : false),
  });
};

/** Pide una pasada nueva (el botón «Refresh»). */
export const useRefreshUpcoming = (): UseMutationResult<UpcomingStatus, Error, void> => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => window.api.upcoming.refresh(),
    onSuccess: (status) => queryClient.setQueryData(queryKeys.upcoming.status, status),
  });
};

/** Las plataformas que este PC quiere ver (todas de serie) y cómo cambiarlas. */
export const useUpcomingPlatforms = (): {
  platforms: UpcomingPlatform[];
  setPlatforms: (next: UpcomingPlatform[]) => void;
} => {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.upcoming.platforms,
    queryFn: () => window.api.upcoming.getPlatforms(),
    staleTime: Infinity,
  });
  const mutation = useMutation({
    mutationFn: (next: UpcomingPlatform[]) => window.api.upcoming.setPlatforms(next),
    onMutate: (next) => queryClient.setQueryData(queryKeys.upcoming.platforms, next),
  });
  return {
    platforms: query.data ?? [...UPCOMING_PLATFORMS],
    setPlatforms: (next) => mutation.mutate(next),
  };
};
