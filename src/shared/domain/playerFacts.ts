import { DAY_MS } from '../dateMath';
import { playWeekdayMonOf, sessionDayMsOf, sessionYearOf } from '../playDay';
import { hasMeasuredDuration } from './sessionMeasure';
import { longestStreak } from './streaks';

// LOS HECHOS DETERMINISTAS DEL JUGADOR, escritos UNA vez.
//
// Nacieron dentro de `main/playerDna/summary.ts` (el resumen que lee el
// modelo) y viven aquí para que Stats y Player DNA calculen exactamente lo
// mismo: la tasa de terminados de la pestaña You y la que cita la ficha no
// pueden divergir. Funciones puras, sin base ni red; cada una devuelve null (o
// una lista vacía) cuando no hay base suficiente, nunca un cero inventado.
//
// Las reglas de siempre:
//   · Las horas de un juego son `totalHours` (medidas + manuales).
//   · Lo «por hora del día» o «por día de la semana» solo usa sesiones medidas
//     y cerradas (`hasMeasuredDuration`): las horas manuales no tienen reloj.
//   · Las horas de UN playthrough suman sus sesiones (cualquier tipo) y sus
//     horas manuales, que son tiempos disjuntos.

/** Bases mínimas para emitir un porcentaje o una mediana. */
export const FACT_MINIMUMS = {
  /** Juegos de un género para dar su tasa. */
  genreGames: 2,
  /** Juegos jugados para dar una tasa de la biblioteca. */
  rateGames: 3,
  /** Muestras frente a HowLongToBeat para dar una mediana. */
  hltbSamples: 2,
  /** Sesiones medidas (o días activos) para hablar de cuándo juegas. */
  timedSessions: 5,
} as const;

/** Lo que estos hechos leen de un juego. `GameListItem` lo cumple. */
export type FactsGame = {
  id: string;
  title: string;
  genres: string[] | null;
  releaseYear: number | null;
  totalHours: number;
  hltbMain: number | null;
  currentState: string | null;
  manualIterations: readonly { iterationId: string; hours: number }[];
};

/** Lo que estos hechos leen de una sesión. `StatsSessionRow` lo cumple. */
export type FactsSession = {
  gameId: string;
  iterationId: string;
  gameTitle: string;
  startedAt: Date;
  endedAt: Date | null;
  durationSec: number | null;
  isManual: boolean;
};

/** Lo que estos hechos leen de un cambio de estado. */
export type FactsStateEvent = {
  gameId: string;
  iterationId: string;
  type: string;
  occurredAt: Date;
};

export const medianOf = (values: readonly number[]): number | null => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
};

export const percentOf = (part: number, whole: number): number =>
  whole > 0 ? (part / whole) * 100 : 0;

export const round1 = (value: number): number => Math.round(value * 10) / 10;

export const genreSlug = (genre: string): string =>
  genre
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

/** Los nombres de IGDB son largos ("Role-playing (RPG)"): el corto de siempre. */
export const genreDisplayName = (genre: string): string => {
  const parenthesized = /\(([^)]+)\)/.exec(genre);
  return parenthesized ? parenthesized[1] : genre;
};

// ── La biblioteca en grande ─────────────────────────────────────────────

export type LibraryShape<G extends FactsGame> = {
  played: G[];
  finished: G[];
  dropped: G[];
  totalHours: number;
  /** % de jugados terminados; null con menos de `rateGames` jugados. */
  finishRate: number | null;
  dropRate: number | null;
};

/**
 * Lo que la historia dice de cada juego (STA-H12): terminado alguna vez,
 * abandonado alguna vez. El estado ACTUAL lo olvida: un juego terminado y
 * vuelto a empezar ya no está «completed», y uno soltado y retomado ya no está
 * «dropped», pero los dos pasaron (y Stats › Status changes los cuenta).
 */
export type GameHistory = { finished: ReadonlySet<string>; dropped: ReadonlySet<string> };

export const gameHistoryOf = (
  games: readonly Pick<FactsGame, 'id' | 'currentState'>[],
  stateEvents: readonly Pick<FactsStateEvent, 'gameId' | 'type'>[] = [],
): GameHistory => {
  const finished = new Set<string>();
  const dropped = new Set<string>();
  for (const game of games) {
    if (game.currentState === 'completed') finished.add(game.id);
    if (game.currentState === 'dropped') dropped.add(game.id);
  }
  for (const event of stateEvents) {
    if (event.type === 'completed') finished.add(event.gameId);
    if (event.type === 'dropped') dropped.add(event.gameId);
  }
  return { finished, dropped };
};

/**
 * `finished` y `dropped` son los juegos terminados o abandonados ALGUNA VEZ
 * (por su historia de estados, `gameHistoryOf`), no solo los que lo están hoy.
 */
export const libraryShapeOf = <G extends FactsGame>(
  games: readonly G[],
  stateEvents: readonly Pick<FactsStateEvent, 'gameId' | 'type'>[] = [],
): LibraryShape<G> => {
  const history = gameHistoryOf(games, stateEvents);
  const played = games.filter((game) => game.totalHours > 0);
  const finished = games.filter((game) => history.finished.has(game.id));
  const dropped = games.filter((game) => history.dropped.has(game.id));
  const enough = played.length >= FACT_MINIMUMS.rateGames;
  const playedFinished = played.filter((game) => history.finished.has(game.id)).length;
  const playedDropped = played.filter((game) => history.dropped.has(game.id)).length;
  return {
    played,
    finished,
    dropped,
    totalHours: played.reduce((sum, game) => sum + game.totalHours, 0),
    finishRate: enough ? percentOf(playedFinished, played.length) : null,
    dropRate: enough ? percentOf(playedDropped, played.length) : null,
  };
};

/** Juegos terminados más de una vez (dos o más eventos `completed`). */
export const replayedCountOf = (stateEvents: readonly FactsStateEvent[]): number => {
  const replays = new Map<string, number>();
  for (const event of stateEvents) {
    if (event.type === 'completed') replays.set(event.gameId, (replays.get(event.gameId) ?? 0) + 1);
  }
  return [...replays.values()].filter((count) => count > 1).length;
};

// ── Foco: cuánto se lleva el líder ─────────────────────────────────────

/** Los jugados de más a menos horas (a igual horas, por título). */
export const byHoursDesc = <G extends FactsGame>(played: readonly G[]): G[] =>
  [...played].sort((a, b) => b.totalHours - a.totalHours || a.title.localeCompare(b.title));

export type FocusShares = { top1Share: number; top3Share: number } | null;

/** % de horas del primero y del top 3; null sin `rateGames` jugados. */
export const focusSharesOf = (byHours: readonly FactsGame[], totalHours: number): FocusShares => {
  if (byHours.length < FACT_MINIMUMS.rateGames || totalHours <= 0) return null;
  const top3 = byHours.slice(0, 3).reduce((sum, game) => sum + game.totalHours, 0);
  return {
    top1Share: percentOf(byHours[0].totalHours, totalHours),
    top3Share: percentOf(top3, totalHours),
  };
};

// ── Géneros (el principal de IGDB, genres[0]) ───────────────────────────

export type GenreRow = {
  /** El nombre tal cual de IGDB. */
  name: string;
  games: number;
  hours: number;
  finished: number;
  dropped: number;
};

/** Una fila por género principal, en el orden en que aparecen. Terminados y abandonados, por su historia. */
export const genreRowsOf = (
  played: readonly FactsGame[],
  history: GameHistory = gameHistoryOf(played),
): Map<string, GenreRow> => {
  const genres = new Map<string, GenreRow>();
  for (const game of played) {
    const genre = game.genres?.[0];
    if (!genre) continue;
    const row = genres.get(genre) ?? { name: genre, games: 0, hours: 0, finished: 0, dropped: 0 };
    row.games += 1;
    row.hours += game.totalHours;
    if (history.finished.has(game.id)) row.finished += 1;
    if (history.dropped.has(game.id)) row.dropped += 1;
    genres.set(genre, row);
  }
  return genres;
};

/** Los `limit` géneros con más horas (a igual horas, por nombre). */
export const topGenresOf = (genres: ReadonlyMap<string, GenreRow>, limit: number): GenreRow[] =>
  [...genres.values()]
    .sort((a, b) => b.hours - a.hours || a.name.localeCompare(b.name))
    .slice(0, limit);

/** El género con mayor tasa de abandono (con `rateGames` juegos o más y algún abandono). */
export const mostDroppedGenreOf = (genres: ReadonlyMap<string, GenreRow>): GenreRow | undefined =>
  [...genres.values()]
    .filter((row) => row.games >= FACT_MINIMUMS.rateGames && row.dropped > 0)
    .sort((a, b) => b.dropped / b.games - a.dropped / a.games || b.games - a.games)[0];

// ── Horas de UN playthrough ─────────────────────────────────────────────

/** Horas de un playthrough concreto: sus sesiones (de cualquier tipo) más sus horas manuales. */
export const playthroughHoursResolver = (
  sessions: readonly FactsSession[],
): ((game: FactsGame, iterationId: string) => number) => {
  const tracked = new Map<string, number>();
  for (const session of sessions) {
    tracked.set(
      session.iterationId,
      (tracked.get(session.iterationId) ?? 0) + (session.durationSec ?? 0) / 3600,
    );
  }
  return (game, iterationId) =>
    (tracked.get(iterationId) ?? 0) +
    game.manualIterations
      .filter((manual) => manual.iterationId === iterationId)
      .reduce((sum, manual) => sum + manual.hours, 0);
};

/** El playthrough del último evento de `type` de cada juego (el que deja el estado actual). */
export const lastEventPlaythroughOf = (
  stateEvents: readonly FactsStateEvent[],
  type: string,
): Map<string, string> => {
  const latest = new Map<string, { at: number; iterationId: string }>();
  for (const event of stateEvents) {
    if (event.type !== type) continue;
    const at = event.occurredAt.getTime();
    const seen = latest.get(event.gameId);
    if (!seen || at >= seen.at) latest.set(event.gameId, { at, iterationId: event.iterationId });
  }
  return new Map([...latest].map(([gameId, { iterationId }]) => [gameId, iterationId]));
};

// ── Abandono: cuándo sueltas ────────────────────────────────────────────

export type DropFacts = {
  /** Horas del playthrough abandonado de cada juego con horas. */
  hours: number[];
  /** Esas horas como % de su HLTB main, en los que lo tienen. */
  hltbShares: number[];
  /** Mediana de `hours`; null con menos de `hltbSamples`. */
  medianHours: number | null;
  /** Mediana de `hltbShares`; null con menos de `hltbSamples`. */
  medianHltbShare: number | null;
  /** Abandonos antes del 25 % del main story (solo si hay `medianHltbShare`). */
  earlyCount: number | null;
};

export const dropFactsOf = (
  dropped: readonly FactsGame[],
  sessions: readonly FactsSession[],
  stateEvents: readonly FactsStateEvent[],
): DropFacts => {
  const hoursOf = playthroughHoursResolver(sessions);
  const iterations = lastEventPlaythroughOf(stateEvents, 'dropped');
  const hours: number[] = [];
  const hltbShares: number[] = [];
  for (const game of dropped) {
    const iterationId = iterations.get(game.id);
    const value = iterationId ? hoursOf(game, iterationId) : game.totalHours;
    if (value <= 0) continue;
    hours.push(value);
    if (game.hltbMain && game.hltbMain > 0) hltbShares.push(percentOf(value, game.hltbMain));
  }
  const medianHours = medianOf(hours);
  const medianShare = medianOf(hltbShares);
  const shareOk = medianShare !== null && hltbShares.length >= FACT_MINIMUMS.hltbSamples;
  return {
    hours,
    hltbShares,
    medianHours:
      medianHours !== null && hours.length >= FACT_MINIMUMS.hltbSamples ? medianHours : null,
    medianHltbShare: shareOk ? medianShare : null,
    earlyCount: shareOk ? hltbShares.filter((share) => share < 25).length : null,
  };
};

// ── Terminar frente a HowLongToBeat ─────────────────────────────────────

export type FinishPaceFacts = {
  /** Horas del playthrough terminado / HLTB main, de cada juego comparable. */
  ratios: number[];
  /** Mediana redondeada a 1 decimal; null con menos de `hltbSamples`. */
  medianRatio: number | null;
};

export const finishPaceOf = (
  finished: readonly FactsGame[],
  sessions: readonly FactsSession[],
  stateEvents: readonly FactsStateEvent[],
): FinishPaceFacts => {
  const hoursOf = playthroughHoursResolver(sessions);
  const iterations = lastEventPlaythroughOf(stateEvents, 'completed');
  const ratios: number[] = [];
  for (const game of finished) {
    if (!game.hltbMain || game.hltbMain <= 0) continue;
    const iterationId = iterations.get(game.id);
    const hours = iterationId ? hoursOf(game, iterationId) : game.totalHours;
    if (hours <= 0) continue;
    ratios.push(hours / game.hltbMain);
  }
  const median = medianOf(ratios);
  return {
    ratios,
    medianRatio:
      median !== null && ratios.length >= FACT_MINIMUMS.hltbSamples ? round1(median) : null,
  };
};

// ── Cuándo juegas: franjas, hora punta, días de la semana, duración ─────

export type TimeOfDayFacts = {
  /** Las sesiones medidas, cerradas y con duración. */
  timedCount: number;
  timedHours: number;
  /** Horas por hora de INICIO (0-23). */
  byHour: number[];
  /** Horas por día de la semana de inicio, lunes = 0. */
  byWeekday: number[];
  /** Sesiones que empiezan entre las 0:00 y las 5:00. */
  afterMidnightCount: number;
  /** % de horas que empiezan en [from, to). */
  bandShare: (from: number, to: number) => number;
  /** % de horas que empiezan entre las 22:00 y las 6:00. */
  lateShare: number;
  peakHour: number;
  topWeekday: number;
  quietWeekday: number;
  weekendShare: number;
  /** Duraciones en minutos. */
  durationsMinutes: number[];
  /** <30 min, 30-60, 1-2 h, 2-3 h, 3 h+. */
  durationBuckets: number[];
  medianMinutes: number;
  underHourShare: number;
  longest: { durationSec: number; gameTitle: string };
};

/** Null con menos de `timedSessions` sesiones medidas o sin horas. */
export const timeOfDayFactsOf = (sessions: readonly FactsSession[]): TimeOfDayFacts | null => {
  const timed = sessions.filter(
    (session) => hasMeasuredDuration(session) && (session.durationSec ?? 0) > 0,
  );
  const timedHours = timed.reduce((sum, session) => sum + (session.durationSec ?? 0) / 3600, 0);
  if (timed.length < FACT_MINIMUMS.timedSessions || timedHours <= 0) return null;

  const byHour = Array.from({ length: 24 }, () => 0);
  const byWeekday = Array.from({ length: 7 }, () => 0);
  let afterMidnightCount = 0;
  for (const session of timed) {
    const hours = (session.durationSec ?? 0) / 3600;
    const hour = session.startedAt.getHours();
    byHour[hour] += hours;
    // El día de la semana de juego: las 02:00 del sábado son la noche del viernes.
    byWeekday[playWeekdayMonOf(session.startedAt)] += hours;
    if (hour < 5) afterMidnightCount += 1;
  }
  const sumOf = (values: number[]): number => values.reduce((sum, hours) => sum + hours, 0);
  const bandShare = (from: number, to: number): number =>
    percentOf(sumOf(byHour.slice(from, to)), timedHours);
  const lateShare = percentOf(sumOf(byHour.slice(22)) + sumOf(byHour.slice(0, 6)), timedHours);
  const topWeekday = byWeekday.indexOf(Math.max(...byWeekday));
  const quietWeekday = byWeekday.indexOf(Math.min(...byWeekday));

  const durationsMinutes = timed.map((session) => (session.durationSec ?? 0) / 60);
  const durationBuckets = [0, 0, 0, 0, 0];
  for (const minutes of durationsMinutes) {
    const bucket = minutes < 30 ? 0 : minutes < 60 ? 1 : minutes < 120 ? 2 : minutes < 180 ? 3 : 4;
    durationBuckets[bucket] += 1;
  }
  const longest = timed.reduce((best, session) =>
    (session.durationSec ?? 0) > (best.durationSec ?? 0) ? session : best,
  );

  return {
    timedCount: timed.length,
    timedHours,
    byHour,
    byWeekday,
    afterMidnightCount,
    bandShare,
    lateShare,
    peakHour: byHour.indexOf(Math.max(...byHour)),
    topWeekday,
    quietWeekday,
    weekendShare: percentOf(byWeekday[5] + byWeekday[6], timedHours),
    durationsMinutes,
    durationBuckets,
    medianMinutes: Math.round(medianOf(durationsMinutes) ?? 0),
    underHourShare: percentOf(
      durationsMinutes.filter((minutes) => minutes < 60).length,
      durationsMinutes.length,
    ),
    longest: { durationSec: longest.durationSec ?? 0, gameTitle: longest.gameTitle },
  };
};

// ── Rachas y días activos (cuentan también las abiertas) ───────────────

export type ActiveDayFacts = {
  activeDays: number;
  longestStreak: number;
  /** % de días con juego desde la primera sesión; null si el lapso es de menos de 14 días. */
  activeShare: number | null;
};

/** Null con menos de `timedSessions` días con sesión medida. */
export const activeDayFactsOf = (sessions: readonly FactsSession[]): ActiveDayFacts | null => {
  const dayKeys = new Set(
    sessions.filter((session) => !session.isManual).map((session) => sessionDayMsOf(session)),
  );
  if (dayKeys.size < FACT_MINIMUMS.timedSessions) return null;
  const first = Math.min(...dayKeys);
  const last = Math.max(...dayKeys);
  const span = Math.round((last - first) / DAY_MS) + 1;
  return {
    activeDays: dayKeys.size,
    longestStreak: longestStreak(dayKeys),
    activeShare: span >= 14 ? percentOf(dayKeys.size, span) : null,
  };
};

// ── Antigüedad de lo que juegas ─────────────────────────────────────────

export type ReleaseAgeFacts = {
  /** % de horas (sesiones con fecha de salida conocida) a juegos del mismo año. */
  newReleaseShare: number;
  /** % a juegos de 10 años o más en el momento de la sesión. */
  retroShare: number;
};

/** Por horas de sesión, al año de la sesión. Null sin horas con fecha de salida. */
export const releaseAgeFactsOf = (
  sessions: readonly FactsSession[],
  games: readonly FactsGame[],
): ReleaseAgeFacts | null => {
  const releaseOf = new Map(games.map((game) => [game.id, game.releaseYear]));
  let datedHours = 0;
  let newHours = 0;
  let retroHours = 0;
  for (const session of sessions) {
    const release = releaseOf.get(session.gameId);
    const hours = (session.durationSec ?? 0) / 3600;
    if (release == null || hours <= 0) continue;
    const age = sessionYearOf(session) - release;
    datedHours += hours;
    if (age <= 0) newHours += hours;
    if (age >= 10) retroHours += hours;
  }
  if (datedHours <= 0) return null;
  return {
    newReleaseShare: percentOf(newHours, datedHours),
    retroShare: percentOf(retroHours, datedHours),
  };
};

/** Mediana del año de salida de lo jugado; null con menos de `rateGames` fechados. */
export const medianReleaseYearOf = (played: readonly FactsGame[]): number | null => {
  const years = played.flatMap((game) => (game.releaseYear ? [game.releaseYear] : []));
  const median = medianOf(years);
  return median !== null && years.length >= FACT_MINIMUMS.rateGames ? Math.round(median) : null;
};
