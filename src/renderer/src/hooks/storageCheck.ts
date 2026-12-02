import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CheckableKey, KeyHealth, KeyState } from '../../../shared/keyHealth';
import type { StorageCheck } from '../../../shared/types';
import { queryKeys } from './queryKeys';

// CLV-H5: whether the saved cloud-save destination answered the last «Check
// now» (null: not checked with these keys). Only the button asks the network.
// Apart from hooks/settings.ts: only Settings › Integrations, which loads on
// demand, uses it.
export const useStorageCheck = (): UseQueryResult<StorageCheck | null, Error> =>
  useQuery({
    queryKey: queryKeys.settings.storageCheck,
    queryFn: () => window.api.settings.getStorageCheck(),
  });

// V19-8: what is known about each saved key (shared/keyHealth.ts). Read when
// Integrations opens; a key used elsewhere since then shows on the next visit.
export const useKeyHealth = (): UseQueryResult<KeyHealth, Error> =>
  useQuery({
    queryKey: queryKeys.settings.keyHealth,
    queryFn: () => window.api.settings.getKeyHealth(),
    staleTime: 0,
  });

/** «Check now» for one service with a free request (CHECKABLE_KEYS). */
export const useCheckKey = (): UseMutationResult<KeyState, Error, CheckableKey, unknown> => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (service: CheckableKey) => window.api.settings.checkKey(service),
    onSuccess: (state, service) => {
      queryClient.setQueryData<KeyHealth>(queryKeys.settings.keyHealth, (current) =>
        current ? { ...current, [service]: state } : current,
      );
    },
  });
};

export const useCheckStorage = (): UseMutationResult<StorageCheck, Error, void, unknown> => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => window.api.settings.checkStorage(),
    onSuccess: (result) => {
      queryClient.setQueryData(queryKeys.settings.storageCheck, result);
    },
  });
};
