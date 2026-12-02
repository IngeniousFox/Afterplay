import type { UseMutationResult } from '@tanstack/react-query';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type {
  CredentialsImportResult,
  CredentialsValues,
  SaveCredentialsResult,
  SaveStorageProvider,
} from '../../../shared/types';
import { queryKeys } from './queryKeys';

// Saving, exporting and importing the keys. Apart from hooks/settings.ts,
// which is in the startup bundle: only Settings › Integrations, loaded on
// demand, uses these.

// useSetCredentials no usa useSettingMutation: su mutation devuelve el valor
// ya normalizado por el main, así que fija ESE resultado, no la entrada.
export const useSetCredentials = (): UseMutationResult<
  SaveCredentialsResult,
  Error,
  { values: CredentialsValues; provider: SaveStorageProvider },
  unknown
> => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ values, provider }) => window.api.settings.setCredentials(values, provider),
    onSuccess: (saved, { provider }) => {
      // El main devuelve los valores ya normalizados — se fijan directos.
      queryClient.setQueryData(queryKeys.settings.credentials, saved.values);
      // CLV-H6: el destino solo cambia si sus claves se guardaron.
      if (saved.storageProblem === null) {
        queryClient.setQueryData(queryKeys.settings.saveStorageProvider, provider);
      }
      // Otras claves, otra respuesta: «Not checked yet» hasta otro «Check now».
      void queryClient.invalidateQueries({ queryKey: queryKeys.settings.storageCheck });
      void queryClient.invalidateQueries({ queryKey: queryKeys.settings.keyHealth });
    },
  });
};

// Exportar no cambia NADA de la app: solo escribe un fichero fuera de ella,
// igual que el backup manual — nada que invalidar ni que fijar.
export const useExportCredentials = (): UseMutationResult<string, Error, string, unknown> =>
  useMutation({
    mutationFn: (directory: string) => window.api.settings.exportCredentials(directory),
  });

// Importar sí: deja las credenciales en otro sitio, y el main devuelve las
// resultantes ya fusionadas y normalizadas, así que se fijan igual que en
// useSetCredentials en vez de invalidar y volver a pedirlas.
export const useImportCredentials = (): UseMutationResult<
  CredentialsImportResult,
  Error,
  string,
  unknown
> => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (filePath: string) => window.api.settings.importCredentials(filePath),
    onSuccess: (result) => {
      queryClient.setQueryData(queryKeys.settings.credentials, result.values);
      // Un fichero puede traer también el destino elegido (CLV-H8).
      void queryClient.invalidateQueries({ queryKey: queryKeys.settings.saveStorageProvider });
      void queryClient.invalidateQueries({ queryKey: queryKeys.settings.storageCheck });
      void queryClient.invalidateQueries({ queryKey: queryKeys.settings.keyHealth });
    },
  });
};
