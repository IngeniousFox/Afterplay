import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type { SessionLights, SessionsFilter } from '../../../../../shared/types';
import { queryKeys } from '../../../hooks/queryKeys';

// La fachada del edificio de Sesiones: cada sesión del filtro en ligero, sus
// juegos y el instante de cada logro (ver sessionLights.ts en el main). Vive
// aquí y no en hooks/sessions.ts para no pesar en el arranque: solo la piden
// las pantallas del edificio, que se cargan aparte.
//
// La anterior se queda mientras llega la nueva: cambiar de dispositivo no apaga
// el edificio. Cuelga de ['sessions'], así que el aviso de cambios la refresca;
// los logros que llegan solos los recoge quien la usa (Sessions.tsx).
export const useSessionLights = (
  filter: SessionsFilter | null,
): UseQueryResult<SessionLights, Error> =>
  useQuery({
    queryKey: filter
      ? queryKeys.sessions.lights(filter)
      : ([...queryKeys.sessions.all, 'lights', 'none'] as const),
    queryFn: () => window.api.sessions.getLights(filter as SessionsFilter),
    enabled: filter !== null,
    staleTime: Infinity,
    placeholderData: (previous) => previous,
  });
