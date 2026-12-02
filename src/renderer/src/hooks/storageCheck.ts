import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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

export const useCheckStorage = (): UseMutationResult<StorageCheck, Error, void, unknown> => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => window.api.settings.checkStorage(),
    onSuccess: (result) => {
      queryClient.setQueryData(queryKeys.settings.storageCheck, result);
    },
  });
};
