import { DAY_MS, startOfDayMs } from '../../shared/dateMath';
import { hasMeasuredDuration } from '../../shared/domain/sessionMeasure';
import type { StatsSessionRow } from '../../shared/domain/sessionStats';
import { longestStreak } from '../../shared/domain/streaks';
import {
  formatPlayerDnaValue,
  weekdayName,
  type PlayerDnaDetails,
  type PlayerDnaFact,
  type PlayerDnaUnit,
} from '../../shared/playerDna';
import type { GameListItem, SpendEventSummary, StateEventSummary } from '../../shared/types';

// EL RESUMEN QUE LEE EL MODELO (puro, sin base ni red: se prueba sin nada).
//
// La frontera de privacidad es esta función: entra la biblioteca ya leída por
// las consultas de Stats que existen, y sale una lista CORTA de hechos con
// cifras ya calculadas. Ni notas, ni rutas, ni ejecutables, ni la lista
// entera: títulos solo en el top 10 y en dos récords. El modelo redacta; no
// cuenta, no deriva, no ordena (la lección de las memories, v3/v4).
//
// Cada hecho lleva un id estable que el modelo cita y una etiqueta que hace
// de pie de cifra en la UI ("of your hours go to RPG"). Solo se emiten los
// hechos que tienen base suficiente: un porcentaje sobre dos juegos no es un
// rasgo, es ruido.

export type PlayerDnaGame = Pick<
  GameListItem<string>,
  | 'id'
  | 'title'
  | 'genres'
  | 'releaseYear'
  | 'totalHours'
  | 'hltbMain'
  | 'currentState'
  | 'manualIterations'
> & {
  /** Solo para la UI (portada de los juegos firma y la némesis); el modelo no la ve. */
  coverUrl?: string | null;
};

/** Un juego del Plan: el modelo ve SOLO título, géneros y HLTB (nunca notas). */
export type PlayerDnaPlannedGame = Pick<
  GameListItem<string>,
  'id' | 'title' | 'genres' | 'hltbMain' | 'coverUrl'
> & { planPinnedAt: Date | null };

export type PlayerDnaInput = {
  games: readonly PlayerDnaGame[];
  sessions: readonly StatsSessionRow<string>[];
  stateEvents: readonly Pick<
    StateEventSummary<string>,
    'gameId' | 'iterationId' | 'type' | 'occurredAt'
  >[];
  spend: readonly Pick<SpendEventSummary<string>, 'amount'>[];
  /** Los juegos del Plan, para la «siguiente misión». Opcional. */
  planned?: readonly PlayerDnaPlannedGame[];
};

/**
 * Las cifras crudas de las que salen los atributos (attributes.ts). Cada una
 * es null cuando no hay base, igual que su hecho.
 */
export type PlayerDnaMetrics = {
  totalHours: number;
  /** % de horas en el top 3 (hecho focus.top3_share). */
  top3Share: number | null;
  /** % de jugados terminados (hecho library.finish_rate). */
  finishRate: number | null;
  /** % de horas medidas que empiezan entre las 22:00 y las 6:00 (time.late_share). */
  lateShare: number | null;
  /** Horas por género principal (para la variedad). */
  genreHours: number[];
  /** Mediana de tus horas frente a HLTB, redondeada a 1 decimal (finish.hltb_ratio). */
  hltbRatio: number | null;
  /** Racha más larga en días (streak.longest). */
  longestStreak: number | null;
  /** Juegos terminados más de una vez (library.replayed). */
  replayed: number;
};

/** Sujeto determinista de la némesis o del género alma gemela. */
export type PlayerDnaRivalSubject = {
  kind: 'genre' | 'game';
  name: string;
  coverUrl: string | null;
  factId: string;
  secondaryFactId: string | null;
};

/** Un candidato del Plan para la siguiente misión, con su clave en el prompt. */
export type PlayerDnaPlanCandidate = {
  key: string;
  gameId: string;
  title: string;
  genres: string[];
  hltbMain: number | null;
  coverUrl: string | null;
};

/** Lo que se compara para saber si el perfil guardado se ha quedado viejo. */
export type PlayerDnaFingerprint = {
  sessionCount: number;
  finishedCount: number;
  droppedCount: number;
};

export type PlayerDnaSummary = {
  facts: PlayerDnaFact[];
  fingerprint: PlayerDnaFingerprint;
  /** Juegos con horas: por debajo de MIN_PLAYED_GAMES no hay perfil que escribir. */
  playedGames: number;
  metrics: PlayerDnaMetrics;
  details: PlayerDnaDetails;
  /** El top 3 por horas: id del hecho `top.N` y lo que la UI necesita. */
  signature: { gameId: string; title: string; coverUrl: string | null; factId: string }[];
  nemesis: PlayerDnaRivalSubject | null;
  soulmate: PlayerDnaRivalSubject | null;
  planCandidates: PlayerDnaPlanCandidate[];
};

/** Con menos juegos jugados, el «ADN» sería una anécdota. */
export const MIN_PLAYED_GAMES = 3;

// Bases mínimas para emitir un porcentaje o una mediana.
const MIN_GENRE_GAMES = 2;
const MIN_RATE_GAMES = 3;
const MIN_HLTB_SAMPLES = 2;
const MIN_TIMED_SESSIONS = 5;
const TOP_GENRES = 5;
const TOP_GAMES = 10;
/**
 * Cuántos juegos del Plan ve el modelo. Un Plan real puede tener cientos;
 * mandarlos todos multiplicaría el coste. Se eligen de forma determinista:
 * primero los fijados en Up next, luego los que comparten género con lo que
 * más juegas, y luego por título.
 */
export const MAX_PLAN_CANDIDATES = 24;

const STATUS_LABEL: Record<string, string> = {
  started: 'playing',
  completed: 'finished',
  dropped: 'dropped',
  on_hold: 'on hold',
  resting: 'resting',
};

const median = (values: readonly number[]): number | null => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
};

const percent = (part: number, whole: number): number => (whole > 0 ? (part / whole) * 100 : 0);

const round1 = (value: number): number => Math.round(value * 10) / 10;

export const genreSlug = (genre: string): string =>
  genre
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

// Los nombres de IGDB son largos ("Role-playing (RPG)"): para una etiqueta,
// el corto de siempre.
const genreName = (genre: string): string => {
  const parenthesized = /\(([^)]+)\)/.exec(genre);
  return parenthesized ? parenthesized[1] : genre;
};

export const buildPlayerDnaSummary = (input: PlayerDnaInput): PlayerDnaSummary => {
  const facts: PlayerDnaFact[] = [];
  const add = (id: string, label: string, value: number, unit: PlayerDnaUnit): void => {
    if (!Number.isFinite(value)) return;
    facts.push({ id, label, value: unit === 'hours' ? round1(value) : value, unit });
  };

  const played = input.games.filter((game) => game.totalHours > 0);
  const totalHours = played.reduce((sum, game) => sum + game.totalHours, 0);
  const finished = input.games.filter((game) => game.currentState === 'completed');
  const dropped = input.games.filter((game) => game.currentState === 'dropped');

  const fingerprint: PlayerDnaFingerprint = {
    sessionCount: input.sessions.length,
    finishedCount: finished.length,
    droppedCount: dropped.length,
  };

  const metrics: PlayerDnaMetrics = {
    totalHours,
    top3Share: null,
    finishRate: null,
    lateShare: null,
    genreHours: [],
    hltbRatio: null,
    longestStreak: null,
    replayed: 0,
  };
  const details: PlayerDnaDetails = {
    byHour: [],
    byWeekday: [],
    sessionBuckets: [],
    libraryFinishRate: null,
    libraryDropRate: null,
    genres: [],
    topShares: [],
    longestStreak: null,
  };

  // ── La biblioteca en grande ────────────────────────────────────────────
  add('library.games', 'games in your library', input.games.length, 'count');
  add('library.played', 'games with play time', played.length, 'count');
  add('library.hours', 'played in total', totalHours, 'hours');
  add('library.finished', 'games finished', finished.length, 'count');
  if (played.length >= MIN_RATE_GAMES) {
    metrics.finishRate = percent(finished.length, played.length);
    details.libraryFinishRate = metrics.finishRate;
    details.libraryDropRate = percent(dropped.length, played.length);
    add(
      'library.finish_rate',
      'of the games you played are finished',
      percent(finished.length, played.length),
      'percent',
    );
    add(
      'library.drop_rate',
      'of the games you played were dropped',
      percent(dropped.length, played.length),
      'percent',
    );
  }
  const replays = new Map<string, number>();
  for (const event of input.stateEvents) {
    if (event.type === 'completed') replays.set(event.gameId, (replays.get(event.gameId) ?? 0) + 1);
  }
  const replayed = [...replays.values()].filter((count) => count > 1).length;
  metrics.replayed = replayed;
  if (replayed > 0) add('library.replayed', 'games you finished more than once', replayed, 'count');

  // ── Foco: cuánto se lleva el líder ────────────────────────────────────
  const byHours = [...played].sort(
    (a, b) => b.totalHours - a.totalHours || a.title.localeCompare(b.title),
  );
  if (byHours.length >= MIN_RATE_GAMES && totalHours > 0) {
    add(
      'focus.top1_share',
      `of all your hours went to ${byHours[0].title}`,
      percent(byHours[0].totalHours, totalHours),
      'percent',
    );
    const top3 = byHours.slice(0, 3).reduce((sum, game) => sum + game.totalHours, 0);
    metrics.top3Share = percent(top3, totalHours);
    add(
      'focus.top3_share',
      'of all your hours went to your top 3 games',
      percent(top3, totalHours),
      'percent',
    );
  }

  // ── Géneros (el principal de IGDB, genres[0], como el radar) ───────────
  type GenreRow = { name: string; games: number; hours: number; finished: number; dropped: number };
  const genres = new Map<string, GenreRow>();
  for (const game of played) {
    const genre = game.genres?.[0];
    if (!genre) continue;
    const row = genres.get(genre) ?? { name: genre, games: 0, hours: 0, finished: 0, dropped: 0 };
    row.games += 1;
    row.hours += game.totalHours;
    if (game.currentState === 'completed') row.finished += 1;
    if (game.currentState === 'dropped') row.dropped += 1;
    genres.set(genre, row);
  }
  const topGenres = [...genres.values()]
    .sort((a, b) => b.hours - a.hours || a.name.localeCompare(b.name))
    .slice(0, TOP_GENRES);
  metrics.genreHours = [...genres.values()].map((row) => row.hours);
  if (played.length >= MIN_RATE_GAMES && genres.size > 0) {
    add('genre.distinct', 'different main genres among the games you played', genres.size, 'count');
  }
  details.genres = topGenres.map((row) => ({
    slug: genreSlug(row.name),
    name: genreName(row.name),
    hours: round1(row.hours),
    share: totalHours > 0 ? percent(row.hours, totalHours) : 0,
    games: row.games,
    finishRate: row.games >= MIN_GENRE_GAMES ? percent(row.finished, row.games) : null,
    dropRate: row.games >= MIN_GENRE_GAMES ? percent(row.dropped, row.games) : null,
  }));
  for (const row of topGenres) {
    const slug = genreSlug(row.name);
    const name = genreName(row.name);
    add(
      `genre.${slug}.hours`,
      `across ${row.games} ${name} ${row.games === 1 ? 'game' : 'games'}`,
      row.hours,
      'hours',
    );
    if (totalHours > 0)
      add(
        `genre.${slug}.share`,
        `of your hours go to ${name}`,
        percent(row.hours, totalHours),
        'percent',
      );
    if (row.games >= MIN_GENRE_GAMES) {
      add(
        `genre.${slug}.finish_rate`,
        `of your ${name} games are finished`,
        percent(row.finished, row.games),
        'percent',
      );
      add(
        `genre.${slug}.drop_rate`,
        `of your ${name} games were dropped`,
        percent(row.dropped, row.games),
        'percent',
      );
    }
  }
  const dropProne = [...genres.values()]
    .filter((row) => row.games >= MIN_RATE_GAMES && row.dropped > 0)
    .sort((a, b) => b.dropped / b.games - a.dropped / a.games || b.games - a.games)[0];
  if (dropProne) {
    add(
      'genre.most_dropped',
      `drop rate in ${genreName(dropProne.name)}, the genre you abandon most`,
      percent(dropProne.dropped, dropProne.games),
      'percent',
    );
  }

  // ── Horas de UN playthrough: el del evento (terminado o abandonado) ────
  const trackedByIteration = new Map<string, number>();
  for (const session of input.sessions) {
    trackedByIteration.set(
      session.iterationId,
      (trackedByIteration.get(session.iterationId) ?? 0) + (session.durationSec ?? 0) / 3600,
    );
  }
  const iterationHours = (game: PlayerDnaGame, iterationId: string): number =>
    (trackedByIteration.get(iterationId) ?? 0) +
    game.manualIterations
      .filter((manual) => manual.iterationId === iterationId)
      .reduce((sum, manual) => sum + manual.hours, 0);
  // El último evento de cada tipo por juego (el que deja el estado actual).
  const lastEventOf = (type: string): Map<string, string> => {
    const latest = new Map<string, { at: number; iterationId: string }>();
    for (const event of input.stateEvents) {
      if (event.type !== type) continue;
      const at = event.occurredAt.getTime();
      const seen = latest.get(event.gameId);
      if (!seen || at >= seen.at) latest.set(event.gameId, { at, iterationId: event.iterationId });
    }
    return new Map([...latest].map(([gameId, { iterationId }]) => [gameId, iterationId]));
  };

  // ── Abandono: cuándo sueltas ───────────────────────────────────────────
  add('drop.count', 'games dropped', dropped.length, 'count');
  const droppedIterations = lastEventOf('dropped');
  const dropHours: number[] = [];
  const dropHltbShare: number[] = [];
  for (const game of dropped) {
    const iterationId = droppedIterations.get(game.id);
    const hours = iterationId ? iterationHours(game, iterationId) : game.totalHours;
    if (hours <= 0) continue;
    dropHours.push(hours);
    if (game.hltbMain && game.hltbMain > 0) dropHltbShare.push(percent(hours, game.hltbMain));
  }
  const dropMedianHours = median(dropHours);
  if (dropMedianHours !== null && dropHours.length >= MIN_HLTB_SAMPLES) {
    add('drop.median_hours', 'played, typically, before you drop a game', dropMedianHours, 'hours');
  }
  const dropMedianShare = median(dropHltbShare);
  if (dropMedianShare !== null && dropHltbShare.length >= MIN_HLTB_SAMPLES) {
    add(
      'drop.median_hltb_share',
      "of a game's HowLongToBeat main story, typically, when you drop it",
      dropMedianShare,
      'percent',
    );
    add(
      'drop.early_count',
      'dropped games abandoned before a quarter of their main story',
      dropHltbShare.filter((share) => share < 25).length,
      'count',
    );
  }

  // ── Terminar frente a HowLongToBeat ────────────────────────────────────
  const finishedIterations = lastEventOf('completed');
  const ratios: number[] = [];
  for (const game of finished) {
    if (!game.hltbMain || game.hltbMain <= 0) continue;
    const iterationId = finishedIterations.get(game.id);
    const hours = iterationId ? iterationHours(game, iterationId) : game.totalHours;
    if (hours <= 0) continue;
    ratios.push(hours / game.hltbMain);
  }
  const ratioMedian = median(ratios);
  if (ratioMedian !== null && ratios.length >= MIN_HLTB_SAMPLES) {
    metrics.hltbRatio = round1(ratioMedian);
    add(
      'finish.hltb_ratio',
      'your typical finish time against the HowLongToBeat main story',
      round1(ratioMedian),
      'ratio',
    );
    add(
      'finish.faster_count',
      'finished games you beat faster than HowLongToBeat main story',
      ratios.filter((ratio) => ratio < 0.9).length,
      'count',
    );
    add(
      'finish.slower_count',
      'finished games where you took over 1.5 times the main story',
      ratios.filter((ratio) => ratio > 1.5).length,
      'count',
    );
    add(
      'finish.hltb_samples',
      'finished games with a HowLongToBeat estimate to compare',
      ratios.length,
      'count',
    );
  }

  // ── Cuándo juegas: franjas, hora punta, días ──────────────────────────
  const timed = input.sessions.filter(
    (session) => hasMeasuredDuration(session) && (session.durationSec ?? 0) > 0,
  );
  const timedHours = timed.reduce((sum, session) => sum + (session.durationSec ?? 0) / 3600, 0);
  if (timed.length >= MIN_TIMED_SESSIONS && timedHours > 0) {
    add('sessions.count', 'timed play sessions', timed.length, 'count');
    const byHour = Array.from({ length: 24 }, () => 0);
    const byWeekday = Array.from({ length: 7 }, () => 0);
    let afterMidnight = 0;
    for (const session of timed) {
      const hours = (session.durationSec ?? 0) / 3600;
      const hour = session.startedAt.getHours();
      byHour[hour] += hours;
      byWeekday[(session.startedAt.getDay() + 6) % 7] += hours;
      if (hour < 5) afterMidnight += 1;
    }
    const band = (from: number, to: number): number =>
      percent(
        byHour.slice(from, to).reduce((sum, hours) => sum + hours, 0),
        timedHours,
      );
    add('time.night_share', 'of your hours start between midnight and 6:00', band(0, 6), 'percent');
    add('time.morning_share', 'of your hours start between 6:00 and noon', band(6, 12), 'percent');
    add(
      'time.afternoon_share',
      'of your hours start between noon and 18:00',
      band(12, 18),
      'percent',
    );
    add(
      'time.evening_share',
      'of your hours start between 18:00 and midnight',
      band(18, 24),
      'percent',
    );
    // Para el atributo NIGHT OWL: de 22:00 a 6:00.
    metrics.lateShare = percent(
      byHour.slice(22).reduce((sum, hours) => sum + hours, 0) +
        byHour.slice(0, 6).reduce((sum, hours) => sum + hours, 0),
      timedHours,
    );
    add(
      'time.late_share',
      'of your hours start between 22:00 and 6:00',
      metrics.lateShare,
      'percent',
    );
    details.byHour = byHour.map(round1);
    details.byWeekday = byWeekday.map(round1);
    const peakHour = byHour.indexOf(Math.max(...byHour));
    add(
      'time.peak_hour',
      'is the hour when more of your play begins than any other',
      peakHour,
      'clock',
    );
    add(
      'time.after_midnight_sessions',
      'of your sessions start after midnight and before 5:00',
      percent(afterMidnight, timed.length),
      'percent',
    );

    const topDay = byWeekday.indexOf(Math.max(...byWeekday));
    add(
      'week.top_day_share',
      `of your hours land on ${weekdayName(topDay)}s, your biggest day`,
      percent(byWeekday[topDay], timedHours),
      'percent',
    );
    const quietDay = byWeekday.indexOf(Math.min(...byWeekday));
    add(
      'week.quiet_day_share',
      `of your hours land on ${weekdayName(quietDay)}s, your quietest day`,
      percent(byWeekday[quietDay], timedHours),
      'percent',
    );
    add(
      'week.weekend_share',
      'of your hours land on Saturday or Sunday',
      percent(byWeekday[5] + byWeekday[6], timedHours),
      'percent',
    );

    // Duración de las sesiones.
    const durations = timed.map((session) => (session.durationSec ?? 0) / 60);
    details.sessionBuckets = [0, 0, 0, 0, 0];
    for (const minutes of durations) {
      const bucket =
        minutes < 30 ? 0 : minutes < 60 ? 1 : minutes < 120 ? 2 : minutes < 180 ? 3 : 4;
      details.sessionBuckets[bucket] += 1;
    }
    add(
      'sessions.median_minutes',
      'is your typical session length',
      Math.round(median(durations) ?? 0),
      'minutes',
    );
    add(
      'sessions.under_hour_share',
      'of your sessions last under an hour',
      percent(durations.filter((minutes) => minutes < 60).length, durations.length),
      'percent',
    );
    const longest = timed.reduce((best, session) =>
      (session.durationSec ?? 0) > (best.durationSec ?? 0) ? session : best,
    );
    add(
      'sessions.longest_hours',
      `in one sitting, your longest session (${longest.gameTitle})`,
      (longest.durationSec ?? 0) / 3600,
      'hours',
    );
  }

  // ── Rachas y días activos (cuentan también las abiertas) ──────────────
  const dayKeys = new Set(
    input.sessions
      .filter((session) => !session.isManual)
      .map((session) => startOfDayMs(session.startedAt)),
  );
  if (dayKeys.size >= MIN_TIMED_SESSIONS) {
    add('days.active', 'days with at least one session', dayKeys.size, 'days');
    metrics.longestStreak = longestStreak(dayKeys);
    details.longestStreak = metrics.longestStreak;
    add('streak.longest', 'in a row, your longest playing streak', metrics.longestStreak, 'days');
    const first = Math.min(...dayKeys);
    const last = Math.max(...dayKeys);
    const span = Math.round((last - first) / DAY_MS) + 1;
    if (span >= 14)
      add(
        'days.active_share',
        'of the days since your first session had play in them',
        percent(dayKeys.size, span),
        'percent',
      );
  }

  // ── Antigüedad de lo que juegas (por horas, al año de la sesión) ──────
  const releaseOf = new Map(input.games.map((game) => [game.id, game.releaseYear]));
  let datedHours = 0;
  let newHours = 0;
  let retroHours = 0;
  for (const session of input.sessions) {
    const release = releaseOf.get(session.gameId);
    const hours = (session.durationSec ?? 0) / 3600;
    if (release == null || hours <= 0) continue;
    const age = session.startedAt.getFullYear() - release;
    datedHours += hours;
    if (age <= 0) newHours += hours;
    if (age >= 10) retroHours += hours;
  }
  if (datedHours > 0) {
    add(
      'age.new_release_share',
      'of your tracked hours went to games released that same year',
      percent(newHours, datedHours),
      'percent',
    );
    add(
      'age.retro_share',
      'of your tracked hours went to games already 10 or more years old',
      percent(retroHours, datedHours),
      'percent',
    );
  }
  const releaseYears = played.flatMap((game) => (game.releaseYear ? [game.releaseYear] : []));
  const medianRelease = median(releaseYears);
  if (medianRelease !== null && releaseYears.length >= MIN_RATE_GAMES) {
    add(
      'age.median_release_year',
      'is the median release year of the games you play',
      Math.round(medianRelease),
      'year',
    );
  }

  // ── Gasto, si lo hay ──────────────────────────────────────────────────
  const spent = input.spend.reduce((sum, event) => sum + event.amount, 0);
  if (spent > 0) {
    add('spend.total', 'spent on games you logged', Math.round(spent * 100) / 100, 'money');
    if (totalHours > 0)
      add(
        'spend.per_hour',
        'per hour played',
        Math.round((spent / totalHours) * 100) / 100,
        'money',
      );
  }

  // ── Top 10 por horas ──────────────────────────────────────────────────
  byHours.slice(0, TOP_GAMES).forEach((game, index) => {
    const status = game.currentState ? STATUS_LABEL[game.currentState] : 'not started';
    const genre = game.genres?.[0] ? `, ${genreName(game.genres[0])}` : '';
    add(
      `top.${index + 1}`,
      `on ${game.title} (#${index + 1} by hours, ${status}${genre})`,
      game.totalHours,
      'hours',
    );
  });

  if (totalHours > 0) {
    details.topShares = byHours
      .slice(0, TOP_GAMES)
      .map((game) => percent(game.totalHours, totalHours));
  }
  const signature = byHours.slice(0, 3).map((game, index) => ({
    gameId: game.id,
    title: game.title,
    coverUrl: game.coverUrl ?? null,
    factId: `top.${index + 1}`,
  }));

  // ── Némesis: el género que más abandonas o, si no, el abandonado con más horas ──
  let nemesis: PlayerDnaRivalSubject | null = null;
  if (dropProne) {
    nemesis = {
      kind: 'genre',
      name: genreName(dropProne.name),
      coverUrl: null,
      factId: 'genre.most_dropped',
      secondaryFactId: facts.some((fact) => fact.id === 'library.drop_rate')
        ? 'library.drop_rate'
        : null,
    };
  } else {
    const deepestDrop = [...dropped]
      .filter((game) => game.totalHours > 0)
      .sort((a, b) => b.totalHours - a.totalHours || a.title.localeCompare(b.title))[0];
    if (deepestDrop) {
      add(
        'drop.nemesis_hours',
        `on ${deepestDrop.title} before you dropped it`,
        deepestDrop.totalHours,
        'hours',
      );
      nemesis = {
        kind: 'game',
        name: deepestDrop.title,
        coverUrl: deepestDrop.coverUrl ?? null,
        factId: 'drop.nemesis_hours',
        secondaryFactId: null,
      };
    }
  }

  // ── Género alma gemela: el que más horas se lleva (que no sea la némesis) ──
  const soulRow = topGenres.find(
    (row) => !(nemesis?.kind === 'genre' && genreName(row.name) === nemesis.name),
  );
  const soulmate: PlayerDnaRivalSubject | null =
    soulRow && totalHours > 0
      ? {
          kind: 'genre',
          name: genreName(soulRow.name),
          coverUrl: null,
          factId: `genre.${genreSlug(soulRow.name)}.share`,
          secondaryFactId:
            soulRow.games >= MIN_GENRE_GAMES
              ? `genre.${genreSlug(soulRow.name)}.finish_rate`
              : null,
        }
      : null;

  return {
    facts,
    fingerprint,
    playedGames: played.length,
    metrics,
    details,
    signature,
    nemesis,
    soulmate,
    planCandidates: pickPlanCandidates(input.planned ?? [], genres),
  };
};

// Los candidatos del Plan, deterministas: fijados primero, luego los que
// comparten género (cualquiera de los suyos) con tus horas, luego por título.
const pickPlanCandidates = (
  planned: readonly PlayerDnaPlannedGame[],
  genres: ReadonlyMap<string, { hours: number }>,
): PlayerDnaPlanCandidate[] => {
  const affinity = (game: PlayerDnaPlannedGame): number =>
    Math.max(0, ...(game.genres ?? []).map((genre) => genres.get(genre)?.hours ?? 0));
  return [...planned]
    .filter((game) => game.title.trim().length > 0)
    .sort(
      (a, b) =>
        Number(b.planPinnedAt !== null) - Number(a.planPinnedAt !== null) ||
        affinity(b) - affinity(a) ||
        a.title.localeCompare(b.title),
    )
    .slice(0, MAX_PLAN_CANDIDATES)
    .map((game, index) => ({
      key: `plan.${index + 1}`,
      gameId: game.id,
      title: game.title,
      genres: (game.genres ?? []).slice(0, 3).map(genreName),
      hltbMain: game.hltbMain && game.hltbMain > 0 ? round1(game.hltbMain) : null,
      coverUrl: game.coverUrl ?? null,
    }));
};

/** El Plan en líneas para el modelo: `[plan.N] Título | géneros | HLTB`. Sin notas. */
export const renderPlanForPrompt = (candidates: readonly PlayerDnaPlanCandidate[]): string =>
  candidates
    .map(
      (candidate) =>
        `[${candidate.key}] ${candidate.title} | ${
          candidate.genres.length > 0 ? candidate.genres.join(', ') : 'no genre'
        } | ${
          candidate.hltbMain !== null
            ? `HowLongToBeat main story ${formatPlayerDnaValue('hours', candidate.hltbMain)}`
            : 'no HowLongToBeat estimate'
        }`,
    )
    .join('\n');

/** El resumen en líneas para el modelo: `[id] cifra: significado`. */
export const renderFactsForPrompt = (facts: readonly PlayerDnaFact[]): string =>
  facts
    .map((fact) => `[${fact.id}] ${formatPlayerDnaValue(fact.unit, fact.value)} ${fact.label}`)
    .join('\n');
