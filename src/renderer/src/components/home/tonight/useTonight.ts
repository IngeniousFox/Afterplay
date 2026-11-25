import { useMemo } from 'react';
import type { AchievementId, GameId } from '../../../../../shared/entityIds';
import {
  buildTonight,
  type Tonight,
  type TonightInput,
} from '../../../../../shared/domain/home/tonight';
import { isLiveElsewhere } from '../../../../../shared/liveSession';
import { isQuietRecap, isRecapV6, recapParagraphs } from '../../../../../shared/memory/payload';
import type { GameListItem, PlannedGameListItem } from '../../../../../shared/types';
import { useCuriosities } from '../../../hooks/curiosities';
import { useDeviceContext } from '../../../hooks/devices';
import { useGames, usePlannedGames, usePlannedGamesWithExtras } from '../../../hooks/games';
import { useMemories } from '../../../hooks/memories';
import { useHomeFact } from '../../../hooks/personalInsights';
import { useRadarGames } from '../../../hooks/radar';
import { useUpcomingFeed } from '../../../hooks/upcoming';
import { statusKeyOf } from '../../../lib/gameFilters';
import type { HomeFact } from '../../../lib/personalInsights';
import { useAllSessions } from '../../stats/cards/useAllSessions';
import { useRecentUnlocks } from '../useRecentUnlocks';

// LOS DATOS DEL TELEVISOR DE HOME. Solo junta lo que ya leían los paneles del
// Home anterior (juegos, Plan, sesiones, radar, recaps, curiosidades, el dato
// «About you», los últimos logros) más el calendario de Upcoming (caché local)
// y se lo pasa a `buildTonight` (shared/domain/home), que decide todo.
//
// El Plan va por los dos canales: el escueto llega antes y basta para decidir;
// los extras traen el banner real (`heroUrl` viaja null en el escueto) y las
// fechas de salida que necesita Premiere.

const WORDS_PER_MINUTE = 220;

const NO_PLANNED: PlannedGameListItem[] = [];

const ms = (date: Date | null): number | null => (date === null ? null : date.getTime());

export type TonightData = {
  tonight: Tonight<HomeFact>;
  games: GameListItem[];
  isLoading: boolean;
};

export const useTonight = (now: number): TonightData => {
  const { data: games = [], isLoading } = useGames();
  const { data: plannedList } = usePlannedGames();
  const { data: plannedFull } = usePlannedGamesWithExtras();
  const { data: sessions } = useAllSessions();
  const { data: radar } = useRadarGames();
  const { feed } = useUpcomingFeed();
  const { data: memories } = useMemories();
  const { data: curiosities } = useCuriosities();
  const fact = useHomeFact(now);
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

  // El minuto decide las frases («los créditos a las 21:10»); el resto de la
  // entrada solo cambia con los datos.
  const minute = Math.floor(now / 60_000) * 60_000;

  const input = useMemo((): TonightInput<HomeFact> => {
    const upcoming = feed.releases.map((release) => {
      const days = release.dates
        .filter((date) => date.precision === 'day' && date.date !== null)
        .map((date) => {
          // Medianoche UTC del día de salida → el mismo día en hora local.
          const utc = new Date(date.date as number);
          return new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate()).getTime();
        });
      return {
        id: release.id,
        igdbId: release.igdbId,
        title: release.title,
        collectionName: release.collection?.name ?? null,
        day: days.length > 0 ? Math.min(...days) : null,
      };
    });

    const recaps = (memories ?? [])
      .filter((memory) => memory.scopeType === 'month' && !isQuietRecap(memory.payload))
      .map((memory) => {
        const words = recapParagraphs(memory.payload).join(' ').split(/\s+/).filter(Boolean).length;
        const body =
          (isRecapV6(memory.payload) && memory.payload.kind === 'month'
            ? memory.payload.standfirst
            : '') ||
          memory.payload.closingLine ||
          null;
        return {
          scopeKey: memory.scopeKey,
          headline: memory.payload.headline,
          body,
          readMinutes: words > 0 ? Math.max(1, Math.round(words / WORDS_PER_MINUTE)) : null,
        };
      });

    return {
      now: minute,
      games: games.map((game) => ({
        id: game.id,
        title: game.title,
        coverUrl: game.coverUrl,
        heroUrl: game.heroUrl,
        status: statusKeyOf(game),
        endless: game.endless,
        hltbMain: game.hltbMain,
        totalHours: game.totalHours,
        lastPlayedAt: ms(game.lastPlayedAt),
        sessionCount: game.sessionCount,
        live:
          game.isLive && game.liveSince
            ? {
                since: game.liveSince.getTime(),
                remote: isLiveElsewhere(game, thisDeviceId),
                deviceName: isLiveElsewhere(game, thisDeviceId)
                  ? game.liveDeviceId
                    ? nameOf(game.liveDeviceId)
                    : null
                  : thisDeviceId
                    ? nameOf(thisDeviceId)
                    : null,
              }
            : null,
        canLaunch: game.executablePath !== null,
      })),
      planned: planned.map((game) => ({
        id: game.id,
        igdbId: game.igdbId,
        title: game.title,
        coverUrl: game.coverUrl,
        heroUrl: game.heroUrl,
        hltbMain: game.hltbMain,
        pinnedAt: ms(game.planPinnedAt),
        release: {
          releaseDate: ms(game.releaseDate ?? null),
          releaseDatePrecision: game.releaseDatePrecision ?? null,
          releaseYear: game.releaseYear,
        },
      })),
      sessions: (sessions ?? []).map((session) => ({
        gameId: session.gameId,
        startedAt: session.startedAt.getTime(),
        endedAt: ms(session.endedAt),
        durationSec: session.durationSec,
        manual: session.isManual,
        note: session.note,
      })),
      radar: (radar ?? []).map((game) => ({
        igdbId: game.igdbId,
        title: game.title,
        coverUrl: game.coverUrl,
        collectionName: game.collectionName,
        release: {
          releaseDate: ms(game.releaseDate),
          releaseDatePrecision: game.releaseDatePrecision,
          releaseYear: game.releaseYear,
        },
        dismissed: game.dismissedAt !== null,
      })),
      upcoming,
      recaps,
      fact,
      curiosities: (curiosities ?? []).map((row) => ({ gameId: row.gameId, text: row.text })),
      unlocks: unlocks.map((unlock) => ({
        gameId: unlock.gameId,
        gameTitle: unlock.gameTitle,
        achievementId: unlock.achievementId,
        name: unlock.displayName,
        at: unlock.unlockedAt.getTime(),
      })),
    };
  }, [
    minute,
    games,
    planned,
    sessions,
    radar,
    feed,
    memories,
    curiosities,
    fact,
    unlocks,
    thisDeviceId,
    nameOf,
  ]);

  const tonight = useMemo(() => buildTonight(input), [input]);
  return { tonight, games, isLoading };
};

/** Los ids del dominio vuelven a ser ids tipados al navegar. */
export const asGameId = (id: string): GameId => id as GameId;
export const asAchievementId = (id: string): AchievementId => id as AchievementId;
