import type { UseQueryResult } from '@tanstack/react-query';
import { useQuery } from '@tanstack/react-query';
import type {
  CollectionGame,
  IgdbGameDetail,
  IgdbSearchResult,
  SteamSearchResult,
} from '../../../shared/types';
import { queryKeys } from './queryKeys';
import { useDebouncedValue } from './useDebouncedValue';

// Espera 300ms tras la última pulsación antes de disparar la búsqueda —
// si no, cada tecla mientras escribes el título dispararía su propia
// petición a IGDB.
export const useIgdbSearch = (query: string): UseQueryResult<IgdbSearchResult[], Error> =>
  useCatalogSearch(query).result;

// La misma búsqueda (misma espera, misma clave de caché) diciendo además a qué
// texto contesta: la paleta de Ctrl K solo enseña lo que corresponde a lo que
// hay escrito AHORA, no a lo de hace una tecla. Con `enabled` en false no
// pregunta nada (sin claves de IGDB, o mientras pregunta a la biblioteca).
// `retry`: cuántas veces reintenta antes de dar el fallo (la paleta no espera
// los siete segundos de los tres reintentos de serie para decir que no llega).
// Como comparte la clave con el alta, abrir «Add game» con ese texto encuentra
// los resultados ya en la caché. También puede ser una regla
// (lib/catalogKeys.ts, catalogRetry: sin reintento con claves rechazadas).
export const useCatalogSearch = (
  query: string,
  {
    enabled = true,
    retry,
  }: { enabled?: boolean; retry?: number | ((failures: number, error: Error) => boolean) } = {},
): { asked: string; result: UseQueryResult<IgdbSearchResult[], Error> } => {
  const debouncedQuery = useDebouncedValue(query, 300);
  const trimmed = debouncedQuery.trim();

  const result = useQuery({
    queryKey: queryKeys.igdb.search(trimmed),
    queryFn: () => window.api.igdb.search(trimmed),
    enabled: enabled && trimmed.length > 0,
    ...(retry === undefined ? {} : { retry }),
  });
  return { asked: trimmed, result };
};

// El respaldo del buscador: la tienda de Steam, SOLO cuando IGDB ha vuelto
// vacío (quien lo monta ya se encarga de eso, ver SteamFallback). Mismo
// debounce que el de IGDB por el mismo motivo — una petición por tecla no.
export const useSteamSearch = (query: string): UseQueryResult<SteamSearchResult[], Error> => {
  const debouncedQuery = useDebouncedValue(query, 300);
  const trimmed = debouncedQuery.trim();

  return useQuery({
    queryKey: queryKeys.igdb.steamSearch(trimmed),
    queryFn: () => window.api.igdb.searchSteam(trimmed),
    enabled: trimmed.length > 0,
    // La tienda no cambia de una tecla a otra: sin refetch al reenfocar.
    staleTime: 5 * 60 * 1000,
    // Si la tienda no contesta, un reintento y se dice (SteamFallback): con
    // los tres de serie, «asking Steam…» se quedaba siete segundos.
    retry: 1,
  });
};

// Trae covers/heroes/screenshots del detalle de IGDB — lo usa el CoverPicker
// (SPEC 4.6) para tener candidatas más allá de la única carátula que ya trae
// el resultado de búsqueda. El detalle de un igdbId no cambia durante la
// sesión, así que staleTime: Infinity evita refetch si se reabre el picker.
export const useIgdbDetails = (
  igdbId: number | null,
): UseQueryResult<IgdbGameDetail | null, Error> =>
  useQuery({
    queryKey: queryKeys.igdb.details(igdbId),
    queryFn: () => window.api.igdb.getById(igdbId as number),
    enabled: igdbId !== null,
    staleTime: Infinity,
  });

// Los juegos de la saga (PLAN-TO-PLAY.md §3.5) — bajo demanda al abrir la
// ficha. staleTime largo pero NO Infinity: es dato de catálogo ajeno que
// puede crecer cualquier semana (justo el caso que el radar existe para
// cazar), pero desde luego no cambia entre dos visitas seguidas a la ficha.
// El main tiene además su propia caché TTL, así que esto solo evita el
// viaje por IPC.
export const useCollectionGames = (
  collectionIds: number[],
): UseQueryResult<CollectionGame[], Error> => {
  // Ordenados en la key: el mismo juego devuelve sus colecciones en cualquier
  // orden y no queremos dos entradas de caché para la misma pregunta.
  const key = [...collectionIds].sort((a, b) => a - b);
  return useQuery({
    queryKey: queryKeys.igdb.collection(key),
    queryFn: () => window.api.igdb.collectionGames(key),
    enabled: key.length > 0,
    staleTime: 10 * 60 * 1000,
  });
};

// El refresco de notas de un juego vive ahora en hooks/external.ts
// (useRefreshGameRatings): dejó de ser cosa solo de IGDB cuando la card
// estrenó el tile de Steam.
