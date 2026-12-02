import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';
import type { InfiniteData, UseInfiniteQueryResult } from '@tanstack/react-query';
import type { SessionsSummary } from '../../../shared/domain/sessionsSummary';
import type {
  PendingSession,
  Session,
  SessionsFilter,
  SessionsJournalPage,
  SessionsRangeRequest,
  SessionWithGame,
} from '../../../shared/types';
import { queryKeys } from './queryKeys';
import { useNow } from './useNow';
import { playDayMsOf } from '../../../shared/playDay';
import type { GameId, SessionId } from '../../../shared/entityIds';

// Ninguna pantalla pide todas las sesiones de la biblioteca (F-41, §15.6): cada
// una lee lo que pinta. Misma historia que useGames(): staleTime Infinity porque
// lo único que las pone al día es el aviso 'data:changed' del main (mutaciones,
// watcher y bajadas del sync; ver useDataChangedSync y domainQueryKeys).

// Las sesiones abiertas ahora mismo, de todos los dispositivos (la tarjeta de
// "Now playing"). Quien necesite separar la propia de las ajenas lo hace con el
// dispositivo de cada sesión (§10.8).
export const openSessionsQueryOptions = {
  queryKey: queryKeys.sessions.open,
  queryFn: () => window.api.sessions.getOpen(),
  staleTime: Infinity,
};

export const useOpenSessions = (): UseQueryResult<SessionWithGame[], Error> =>
  useQuery(openSessionsQueryOptions);

// Todas las sesiones de UN juego (más reciente primero, la abierta incluida):
// el historial del overlay, las notas de la TV, las frases del modo ambiente.
// Sin juego (`null`) no pide nada.
export const useGameSessions = (gameId: GameId | null): UseQueryResult<SessionWithGame[], Error> =>
  useQuery({
    queryKey: queryKeys.sessions.game(gameId),
    queryFn: () => window.api.sessions.getForGame(gameId as GameId),
    enabled: gameId !== null,
    staleTime: Infinity,
  });

// Las sesiones que ARRANCARON en `[from, to)`: lo que pintan un heatmap de un
// año o el mes en curso. Sin rango (`null`) no pide nada. Los extremos van a la
// clave en ms, así que dos Date iguales comparten consulta.
export const useSessionsInRange = (
  range: SessionsRangeRequest | null,
): UseQueryResult<SessionWithGame[], Error> =>
  useQuery({
    queryKey: range
      ? queryKeys.sessions.range(range.from, range.to)
      : ([...queryKeys.sessions.all, 'range', 'none'] as const),
    queryFn: () => window.api.sessions.getRange(range as SessionsRangeRequest),
    enabled: range !== null,
    staleTime: Infinity,
  });

// Las sesiones que necesita un heatmap de actividad (global o de la TV) para un
// año o para "las últimas 52 semanas" ('all'): solo las de la ventana que pinta,
// no toda la historia (F-41). El rango es un superconjunto de lo PINTADO a
// propósito: el propio heatmap recorta por día (isPainted), así que aquí basta
// con que no se quede corto.
const EMPTY_SESSIONS: SessionWithGame[] = [];

export const heatmapRange = (
  year: 'all' | number,
  today: Date = new Date(),
): SessionsRangeRequest => {
  // Hasta las 06:00 del día siguiente: la madrugada del 1 de enero (o de
  // mañana) es aún del día de juego anterior (`shared/playDay`).
  if (year !== 'all') return { from: new Date(year, 0, 1), to: new Date(year + 1, 0, 1, 6) };
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 52 * 7);
  return {
    from: start,
    to: new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1, 6),
  };
};

// La ventana de 'all' termina mañana a las 06:00: con el día de juego de la
// pantalla (REL-H2), y no con la hora del primer render, que el compilador
// guardaba y dejaba fuera las sesiones del día nuevo.
// (El reloj por minuto de la casa reducido a su día de juego: la ventana, y con
// ella la consulta, solo cambia al cambiar el día. Este módulo va en el
// arranque, y useNow ya está en él.)
export const useHeatmapSessions = (year: 'all' | number): SessionWithGame[] => {
  const playDay = playDayMsOf(useNow(true, 60_000));
  return useSessionsInRange(heatmapRange(year, new Date(playDay))).data ?? EMPTY_SESSIONS;
};

// El diario de la pestaña Sessions, por días y a tramos (carga progresiva): cada
// tramo trae el día entero de su última sesión y el cursor del siguiente. Al
// cambiar de filtro se conserva lo pintado hasta que llega lo nuevo solo si
// es el mismo filtro.
export const useSessionsJournal = (
  filter: SessionsFilter,
  minSessions: number,
): UseInfiniteQueryResult<InfiniteData<SessionsJournalPage, Date | null>, Error> =>
  useInfiniteQuery({
    queryKey: queryKeys.sessions.journal(filter),
    queryFn: ({ pageParam }) =>
      window.api.sessions.getJournal({ ...filter, before: pageParam, minSessions }),
    initialPageParam: null as Date | null,
    getNextPageParam: (last) => last.nextBefore ?? undefined,
    staleTime: Infinity,
  });

// Las cifras, los insights y los días (calendario) de un filtro del diario.
// Con `null` no pide nada. La anterior se queda mientras llega la nueva: el
// calendario no parpadea al pasar de mes.
export const useSessionsSummary = (
  filter: SessionsFilter | null,
): UseQueryResult<SessionsSummary, Error> =>
  useQuery({
    queryKey: filter
      ? queryKeys.sessions.summary(filter)
      : ([...queryKeys.sessions.all, 'summary', 'none'] as const),
    queryFn: () => window.api.sessions.getSummary(filter as SessionsFilter),
    enabled: filter !== null,
    staleTime: Infinity,
    placeholderData: (previous) => previous,
  });

// EMULADORES.md §6 — la bandeja "Pending": sesiones de emulador sin asignar.
// Su key vive bajo ['sessions'], así que el dominio 'sessions' de 'data:changed'
// la refresca sin tocarla explícitamente.
export const usePendingSessions = (): UseQueryResult<PendingSession[], Error> =>
  useQuery({
    queryKey: queryKeys.sessions.pending,
    queryFn: () => window.api.sessions.getPending(),
    staleTime: Infinity,
  });

// Asignar una sesión pendiente a un juego emulado — el juego recibe las
// horas (y puede pasar a "Playing"/crear playthrough, ver assignSession),
// así que invalida el árbol entero de juegos además de las sesiones.
export const useAssignSession = (): UseMutationResult<
  Session | null,
  Error,
  { sessionId: SessionId; gameId: GameId },
  unknown
> =>
  useMutation({
    mutationFn: ({ sessionId, gameId }: { sessionId: SessionId; gameId: GameId }) =>
      window.api.sessions.assign(sessionId, gameId),
  });

// Descartar una sesión de emulador sin asignar (se abrió el emulador solo
// para configurarlo, no para jugar) — nunca tocó ningún juego, así que solo
// hace falta refrescar la propia bandeja de pendientes.
export const useDeletePendingSession = (): UseMutationResult<boolean, Error, SessionId, unknown> =>
  useMutation({
    mutationFn: (sessionId: SessionId) => window.api.sessions.deletePending(sessionId),
  });

// Borrar una sesión real cerrada — cambia horas/contadores/fechas derivadas
// del juego (games) y la propia lista (sessions). stateEvents no se toca:
// el borrado deja el historial de estados intacto a propósito (ver
// deleteSession.ts en el main).
export const useDeleteSession = (): UseMutationResult<boolean, Error, SessionId, unknown> =>
  useMutation({ mutationFn: (id: SessionId) => window.api.sessions.delete(id) });

export const useCloseSession = (): UseMutationResult<
  Session | null,
  Error,
  { id: SessionId; endedAt: Date },
  unknown
> =>
  useMutation({
    mutationFn: ({ id, endedAt }: { id: SessionId; endedAt: Date }) =>
      window.api.sessions.close(id, endedAt),
  });

// Botón Play (ActionBar) — misma función que el watcher (startGameSession),
// vía IPC. Sustituye a la orquestación manual de addIteration/addStateEvent/
// addSession que había antes en el propio ActionBar: aquella marcaba la
// sesión como manual (era la vía de registrar el pasado) — pero un Play que
// lanza el .exe de verdad es tan automático como lo que detecta el watcher,
// así que debe contar igual (dentro del heatmap, las rachas, etc.).
// El aviso de la escritura trae los tres dominios que tocaban las tres
// mutations por separado (games: currentState/totalHours; sessions: la lista
// global; stateEvents: el nuevo 'started' si tocó abrir/reanudar playthrough).
export const useStartGameSession = (): UseMutationResult<Session | null, Error, GameId, unknown> =>
  useMutation({ mutationFn: (gameId: GameId) => window.api.sessions.startForGame(gameId) });

// Diario de sesión ("dónde lo dejé"). Solo toca el texto de una sesión.
//
// No invalida nada: la escritura pasa por la puerta del main y esta avisa con
// 'data:changed' (dominio 'sessions') a las DOS ventanas. Este mismo hook lo usa
// el HUD del overlay, que corre en otra ventana con OTRO QueryClient: antes una
// nota escrita allí no llegaba a la principal (el handler no emitía nada) y,
// con ['sessions'] a staleTime Infinity, esta se quedaba enseñando la sesión
// "sin nota". Con el aviso único cada ventana se pone al día sola.
//
// Lo que cuesta, y es la contrapartida de no tener una lista a mano: el dominio
// 'sessions' refresca también la lista de juegos (horas y última vez jugada
// salen de las sesiones), que antes esta mutación se ahorraba con un predicate.
// Corre justo al cerrar cada partida, cuando el aviso de sesión cerrada trae el
// campo de la nota; son unas pocas consultas locales.
//
// OJO con el borrador: que la caché se ponga al día CON EL EDITOR ABIERTO
// cambia el prop `note` bajo SessionNote, que no resincroniza. Es el fallo que
// OverlayHud parchea en su fila viva con `key={session.note ?? ''}`; las listas
// de la ventana principal no llevan esa key.
export const useSetSessionNote = (): UseMutationResult<
  Session | null,
  Error,
  { id: SessionId; note: string },
  unknown
> =>
  useMutation({
    mutationFn: ({ id, note }: { id: SessionId; note: string }) =>
      window.api.sessions.setNote(id, note),
  });
