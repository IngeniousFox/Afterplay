// CUÁNTO DIARIO SE GUARDA ENTRE VISITAS (P2-H2).
//
// El diario de Sessions se carga a tramos (una consulta infinita, staleTime
// Infinity). React Query guarda en su caché TODOS los tramos pedidos, y una
// visita nueva los pintaba todos de golpe. Además, el aviso «el final está
// cerca» arrancaba en `true` al montar (useNearViewport), así que cada visita
// pedía un tramo más antes de que el observador dijera que el final estaba
// lejos: con una biblioteca de años, 25 visitas eran 25 tramos y 115.000 nodos.
//
// La regla: una visita empieza con lo mismo que la primera (un tramo), salvo
// que se vuelva con «atrás» (entonces el diario vuelve a donde estaba). Lo que
// la persona pida en ESTA visita (bajar, elegir un piso lejano) se carga como
// siempre.

/** La forma de los datos de una consulta infinita de React Query. */
export type PagedData<TPage, TParam> = { pages: TPage[]; pageParams: TParam[] };

/** Los datos con solo su primer tramo (o tal cual, si no hay más). */
export const firstPageOnly = <TPage, TParam>(
  data: PagedData<TPage, TParam> | undefined,
): PagedData<TPage, TParam> | undefined => {
  if (!data || data.pages.length <= 1) return data;
  return { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) };
};

/**
 * ¿Se pide otro tramo? Solo si el final del diario se ha VISTO cerca (un aviso
 * real del observador, no un valor de partida), hay más y no se está pidiendo ya.
 */
export const shouldLoadMore = (state: {
  endSeenNear: boolean;
  hasNextPage: boolean;
  fetching: boolean;
}): boolean => state.endSeenNear && state.hasNextPage && !state.fetching;
