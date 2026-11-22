import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type { AskLibraryAvailability } from '../../../shared/askLibrary';
import { queryKeys } from './queryKeys';

// ¿Hay clave de Anthropic? La paleta lo pregunta al abrirse (staleTime 0 y
// refetch al montar): poner la clave en Ajustes y volver a abrir Ctrl K
// enciende la fila sin reiniciar nada.
export const useAskLibraryStatus = (): UseQueryResult<AskLibraryAvailability, Error> =>
  useQuery({
    queryKey: queryKeys.askLibrary.status,
    queryFn: () => window.api.askLibrary.status(),
    staleTime: 0,
  });
