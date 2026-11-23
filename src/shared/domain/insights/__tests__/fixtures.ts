// Datos sintéticos para los tests de los cálculos de Stats. Nada de red ni de
// datos reales: juegos y fechas inventados.
//
// La zona horaria se clava aquí, al importar, antes de que ningún test cree
// una fecha: Madrid tiene cambio de hora (último domingo de marzo y de
// octubre), y los cálculos agrupan en hora local.
process.env.TZ = 'Europe/Madrid';

import type {
  InsightEventType,
  InsightLibraryGame,
  InsightPlaythrough,
  InsightPrecision,
  InsightSession,
  InsightStateEvent,
  InsightUnlock,
  Ms,
} from '../types';

/** Instante local (mes 1-12). */
export const at = (y: number, m: number, d: number, h = 0, min = 0): Ms =>
  new Date(y, m - 1, d, h, min).getTime();

export const ev = (
  type: InsightEventType,
  when: Ms,
  precision: InsightPrecision = 'day',
): InsightStateEvent => ({ type, at: when, precision });

let seq = 0;

export const pt = (over: Partial<InsightPlaythrough> = {}): InsightPlaythrough => {
  seq++;
  const gameId = over.gameId ?? `g${seq}`;
  return {
    playthroughId: over.playthroughId ?? `p${seq}`,
    gameId,
    title: over.title ?? `Game ${gameId}`,
    genres: [],
    steamTags: [],
    hltbMain: null,
    hltbMainExtras: null,
    hltbCompletionist: null,
    ratingCritics: null,
    ratingUsers: null,
    steamPositive: null,
    steamNegative: null,
    releaseDate: null,
    igdbCollections: [],
    developer: null,
    origin: null,
    playedPlatform: null,
    rating: null,
    hours: 0,
    measuredHours: 0,
    endless: false,
    events: [],
    spend: [],
    ...over,
  };
};

/** Partida terminada o abandonada con `hours` horas y HLTB `hltb`. */
export const closed = (
  outcome: 'completed' | 'dropped',
  over: Partial<InsightPlaythrough> = {},
): InsightPlaythrough =>
  pt({
    hours: 10,
    events: [ev('started', at(2020, 1, 1)), ev(outcome, at(2020, 2, 1))],
    ...over,
  });

export const session = (
  sessionId: string,
  gameId: string,
  startedAt: Ms,
  minutes: number,
  over: Partial<InsightSession> = {},
): InsightSession => ({
  sessionId,
  gameId,
  startedAt,
  durationSec: minutes * 60,
  deviceId: 'pc',
  ...over,
});

export const unlock = (gameId: string, when: Ms, dateReliable = true): InsightUnlock => ({
  gameId,
  unlockedAt: when,
  dateReliable,
});

export const libGame = (
  gameId: string,
  over: Partial<InsightLibraryGame> = {},
): InsightLibraryGame => ({
  gameId,
  title: `Game ${gameId}`,
  genres: [],
  steamTags: [],
  igdbCollections: [],
  purchased: false,
  ...over,
});

/** `n` repeticiones de una fábrica. */
export const times = <T>(n: number, make: (i: number) => T): T[] =>
  Array.from({ length: n }, (_, i) => make(i));
