import type { EntityId, EntityIdLike, GameId, SessionId } from '../entityIds';
import { startOfDayMs } from '../dateMath';
import {
  buildSessionStats,
  playedDayKeysOf,
  secondsByWeekdayOf,
  type StatsSessionRow,
} from './sessionStats';
import { hasMeasuredDuration, isMeasuredSession } from './sessionMeasure';
import { currentStreak, longestStreak } from './streaks';

// EL RESUMEN DEL DIARIO DE SESIONES: las cifras de la cabecera, los insights
// y el calendario de la pestaña Sessions, para un filtro (juego, dispositivo y
// ventana de inicio). Lo calcula el main sobre las filas del filtro; aquí solo
// la regla, pura.
//
// No duplica Stats: los días jugados, la sesión más larga, la distribución de
// duraciones, el reparto por día de la semana y las rachas salen del MISMO
// resumen (`buildSessionStats`) y de las MISMAS funciones de vista
// (`playedDayKeysOf`, `secondsByWeekdayOf`, `longestStreak`). Lo que añade es lo
// que Stats no tiene por filtro: la hora del día por horas, los juegos que
// más pesan y, por cada día, el juego que lo protagonizó (las portadas del
// calendario).

/** Una sesión del filtro con lo que necesita el resumen. `SessionWithGame` lo cumple. */
export type SummarySessionRow<Id extends EntityIdLike = EntityId> = StatsSessionRow<Id> & {
  coverUrl: string | null;
};

export type SummaryGame<Id extends EntityIdLike = EntityId> = {
  gameId: GameId<Id>;
  gameTitle: string;
  coverUrl: string | null;
  seconds: number;
  sessions: number;
};

/**
 * Un día con sesiones medidas. `seconds` suma las cerradas; el juego del día
 * es el que más segundos sumó (con abiertas, el primero que aparece).
 */
export type SummaryDay<Id extends EntityIdLike = EntityId> = {
  dayMs: number;
  seconds: number;
  sessions: number;
  top: { gameId: GameId<Id>; gameTitle: string; coverUrl: string | null };
};

export type SessionsSummary<Id extends EntityIdLike = EntityId> = {
  /** Segundos de las sesiones cerradas del filtro (medidas y manuales, como las horas de un juego). */
  seconds: number;
  sessions: number;
  games: number;
  /** La sesión medida y cerrada más larga. */
  longest: {
    sessionId: SessionId<Id>;
    gameId: GameId<Id>;
    gameTitle: string;
    durationSec: number;
    startedAt: Date;
  } | null;
  /** Media y mediana de las medidas y cerradas. */
  avgSec: number;
  medianSec: number;
  /** Cuántas medidas y cerradas caen en cada tramo de duración (`SESSION_LENGTH_LIMITS_SEC`). */
  lengthCounts: number[];
  /** Días jugados seguidos: la más larga dentro del filtro y la que sigue viva hoy. */
  streak: { longest: number; current: number };
  /** Los juegos que más pesan, de más a menos segundos (como mucho 5). */
  topGames: SummaryGame<Id>[];
  /** Segundos medidos y cerrados por hora de arranque (0–23). */
  hourSeconds: number[];
  /** Segundos medidos y cerrados por día de la semana, lunes primero. */
  weekdaySeconds: number[];
  /** Los días con sesiones medidas, de más reciente a más antiguo. */
  days: SummaryDay<Id>[];
};

export const TOP_GAMES = 5;

/** Reduce las sesiones del filtro (más reciente primero) al resumen del diario. */
export const buildSessionsSummary = <Id extends EntityIdLike>(
  rows: readonly SummarySessionRow<Id>[],
  now: Date,
): SessionsSummary<Id> => {
  const stats = buildSessionStats(rows, now);

  let seconds = 0;
  const games = new Map<GameId<Id>, SummaryGame<Id>>();
  const hourSeconds = Array.from({ length: 24 }, () => 0);
  // Por día: segundos de cada juego, para elegir el protagonista.
  const dayGames = new Map<
    number,
    Map<GameId<Id>, { gameTitle: string; coverUrl: string | null; seconds: number }>
  >();
  let longest: SessionsSummary<Id>['longest'] = null;
  const sessionsByDay = new Map<number, number>();

  for (const row of rows) {
    const duration = row.endedAt !== null ? (row.durationSec ?? 0) : 0;
    seconds += duration;
    const game = games.get(row.gameId) ?? {
      gameId: row.gameId,
      gameTitle: row.gameTitle,
      coverUrl: row.coverUrl,
      seconds: 0,
      sessions: 0,
    };
    game.seconds += duration;
    game.sessions += 1;
    games.set(row.gameId, game);

    if (!isMeasuredSession(row)) continue;
    const dayMs = startOfDayMs(row.startedAt);
    sessionsByDay.set(dayMs, (sessionsByDay.get(dayMs) ?? 0) + 1);
    const perGame = dayGames.get(dayMs) ?? new Map();
    const entry = perGame.get(row.gameId) ?? {
      gameTitle: row.gameTitle,
      coverUrl: row.coverUrl,
      seconds: 0,
    };
    entry.seconds += duration;
    perGame.set(row.gameId, entry);
    dayGames.set(dayMs, perGame);

    if (!hasMeasuredDuration(row)) continue;
    hourSeconds[row.startedAt.getHours()] += duration;
    // Mismo desempate que Stats: ante un empate, la que aparece antes.
    if (!longest || duration > longest.durationSec) {
      longest = {
        sessionId: row.id,
        gameId: row.gameId,
        gameTitle: row.gameTitle,
        durationSec: duration,
        startedAt: row.startedAt,
      };
    }
  }

  const days: SummaryDay<Id>[] = stats.days.map((day) => {
    let top: SummaryDay<Id>['top'] | null = null;
    let topSeconds = -1;
    for (const [gameId, entry] of dayGames.get(day.dayMs) ?? []) {
      if (entry.seconds > topSeconds) {
        topSeconds = entry.seconds;
        top = { gameId, gameTitle: entry.gameTitle, coverUrl: entry.coverUrl };
      }
    }
    return {
      dayMs: day.dayMs,
      seconds: day.seconds,
      sessions: sessionsByDay.get(day.dayMs) ?? day.opened,
      // Un día de stats.days siempre tiene al menos una sesión medida.
      top: top as SummaryDay<Id>['top'],
    };
  });

  const dayKeys = playedDayKeysOf(stats);
  const length = stats.lengthAll;
  const measuredSeconds = hourSeconds.reduce((sum, value) => sum + value, 0);

  return {
    seconds,
    sessions: rows.length,
    games: games.size,
    longest,
    avgSec: length.total > 0 ? measuredSeconds / length.total : 0,
    medianSec: length.medianSec,
    lengthCounts: length.counts,
    streak: { longest: longestStreak(dayKeys), current: currentStreak(dayKeys) },
    topGames: [...games.values()]
      .filter((game) => game.seconds > 0)
      .sort((a, b) => b.seconds - a.seconds || b.sessions - a.sessions)
      .slice(0, TOP_GAMES),
    hourSeconds,
    weekdaySeconds: secondsByWeekdayOf(stats, 'all'),
    days,
  };
};

/** El resumen sin sesiones: lo que se pinta mientras llega el del main. */
export const EMPTY_SESSIONS_SUMMARY: SessionsSummary = buildSessionsSummary([], new Date(0));
