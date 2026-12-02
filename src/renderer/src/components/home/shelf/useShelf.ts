import { useMemo } from 'react';
import { buildShelf, type Shelf, type ShelfInput } from '../../../../../shared/domain/home/shelf';
import {
  isLiveElsewhere,
  isOwnLiveSession,
  openSessionEndMs,
} from '../../../../../shared/liveSession';
import type { GameListItem, PlannedGameListItem } from '../../../../../shared/types';
import { useDeviceContext } from '../../../hooks/devices';
import { useGames, usePlannedGames, usePlannedGamesWithExtras } from '../../../hooks/games';
import { useStateEvents } from '../../../hooks/stateEvents';
import { statusKeyOf } from '../../../lib/gameFilters';
import { useAllSessions } from '../../stats/cards/useAllSessions';
import { useRecentUnlocks } from '../useRecentUnlocks';

// LOS DATOS DE LA ESTANTERÍA DE HOME. Solo junta lo que ya leían las
// consultas de siempre (juegos, Plan, todas las sesiones, el log de estados,
// los últimos logros y los dispositivos) y se lo pasa a `buildShelf`
// (shared/domain/home/shelf.ts), que decide qué va en cada sitio.
//
// El Plan va por los dos canales, como en el televisor: el escueto llega antes
// y ya basta para la pila; los extras traen el banner real (`heroUrl` viaja
// null en el escueto) y las fechas de salida de la puerta y lo encargado.

const NO_PLANNED: PlannedGameListItem[] = [];

const ms = (date: Date | null): number | null => (date === null ? null : date.getTime());

export type ShelfData = {
  shelf: Shelf;
  games: GameListItem[];
  /** Cuántos hay en el Plan: con alguno, Home ya tiene escena (VAC-H6). */
  plannedCount: number;
  isLoading: boolean;
  /**
   * Falta alguna de las consultas de las que sale la estantería (juegos,
   * Plan, sesiones, estados): mientras tanto no se dice que un sitio está
   * vacío (HOM-H7: «The pile is empty» salía ~55 ms antes de los datos).
   */
  pending: boolean;
};

export const useShelf = (now: number): ShelfData => {
  const { data: games = [], isLoading, isPending: gamesPending } = useGames();
  const { data: plannedList, isPending: plannedPending } = usePlannedGames();
  const { data: plannedFull, isLoading: extrasLoading } = usePlannedGamesWithExtras();
  const { data: sessions, isPending: sessionsPending } = useAllSessions();
  const { data: stateEvents, isPending: eventsPending } = useStateEvents();
  // `isPending` es «sin datos todavía»: una consulta que falla deja de estarlo.
  const pending =
    gamesPending || plannedPending || extrasLoading || sessionsPending || eventsPending;
  const { unlocks: recentUnlocks } = useRecentUnlocks(games, 1);
  // useRecentUnlocks devuelve una lista nueva en cada render: se fija por contenido.
  const unlockKey = recentUnlocks
    .map((unlock) => `${unlock.gameId}:${unlock.achievementId}`)
    .join();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const unlocks = useMemo(() => recentUnlocks, [unlockKey]);
  const { thisDeviceId, nameOf } = useDeviceContext();

  const planned: (PlannedGameListItem & {
    releaseDate?: Date | null;
    releaseDatePrecision?: 'day' | 'month' | 'year' | null;
  })[] = plannedFull ?? plannedList ?? NO_PLANNED;

  // Los días cuentan en las frases («hace 12 días») y la sesión en vivo suma
  // por minutos: basta con rehacer la estantería una vez por minuto.
  const minute = Math.floor(now / 60_000) * 60_000;

  const input = useMemo((): ShelfInput => {
    // La última señal de la sesión abierta de otro dispositivo, por juego: Home
    // dice si sigue en marcha o calla con la frase de todas partes (SYN-H10).
    const remoteSignal = new Map<string, number>();
    for (const session of sessions ?? []) {
      if (session.endedAt !== null || isOwnLiveSession(session, thisDeviceId)) continue;
      const signal = (session.lastHeartbeatAt ?? session.startedAt).getTime();
      const known = remoteSignal.get(session.gameId);
      if (known === undefined || signal > known) remoteSignal.set(session.gameId, signal);
    }
    return {
      now: minute,
      games: games.map((game) => {
        const remote = isLiveElsewhere(game, thisDeviceId);
        return {
          id: game.id,
          title: game.title,
          coverUrl: game.coverUrl,
          heroUrl: game.heroUrl,
          status: statusKeyOf(game),
          endless: game.endless,
          hltbMain: game.hltbMain,
          totalHours: game.totalHours,
          lastPlayedAt: ms(game.lastPlayedAt),
          addedAt: game.addedAt.getTime(),
          sessionCount: game.sessionCount,
          canLaunch: game.executablePath !== null,
          live:
            game.isLive && game.liveSince
              ? {
                  since: game.liveSince.getTime(),
                  remote,
                  deviceName: remote
                    ? game.liveDeviceId
                      ? nameOf(game.liveDeviceId)
                      : null
                    : thisDeviceId
                      ? nameOf(thisDeviceId)
                      : null,
                  lastSignal: remote ? (remoteSignal.get(game.id) ?? null) : null,
                }
              : null,
          manualHours: game.manualIterations.map((manual) => ({
            playthroughId: manual.iterationId,
            hours: manual.hours,
          })),
        };
      }),
      planned: planned.map((game) => ({
        id: game.id,
        title: game.title,
        coverUrl: game.coverUrl,
        heroUrl: game.heroUrl,
        endless: game.endless,
        hltbMain: game.hltbMain,
        pinnedAt: ms(game.planPinnedAt),
        release: {
          releaseDate: ms(game.releaseDate ?? null),
          releaseDatePrecision: game.releaseDatePrecision ?? null,
          releaseYear: game.releaseYear,
        },
        // En el Plan, `addedAt` ya es «esperando desde» (planWaitingSince).
        plannedAt: game.addedAt.getTime(),
      })),
      sessions: (sessions ?? []).map((session) => ({
        id: session.id,
        playthroughId: session.iterationId,
        gameId: session.gameId,
        deviceId: session.deviceId,
        startedAt: session.startedAt.getTime(),
        endedAt: ms(session.endedAt),
        durationSec: session.durationSec,
        manual: session.isManual,
        note: session.note,
        // Abierta en otro dispositivo: cuenta hasta su última señal (P3-H2).
        openUntil:
          session.endedAt === null && !isOwnLiveSession(session, thisDeviceId)
            ? openSessionEndMs(session, thisDeviceId, minute)
            : null,
      })),
      events: (stateEvents ?? []).map((event) => ({
        gameId: event.gameId,
        playthroughId: event.iterationId,
        type: event.type,
        at: event.occurredAt.getTime(),
        precision: event.datePrecision,
      })),
      unlocks: unlocks.map((unlock) => ({
        gameId: unlock.gameId,
        gameTitle: unlock.gameTitle,
        achievementId: unlock.achievementId,
        name: unlock.displayName,
        at: unlock.unlockedAt.getTime(),
      })),
      thisDeviceId,
    };
  }, [minute, games, planned, sessions, stateEvents, unlocks, thisDeviceId, nameOf]);

  const shelf = useMemo(() => buildShelf(input), [input]);
  return { shelf, games, plannedCount: planned.length, isLoading, pending };
};
