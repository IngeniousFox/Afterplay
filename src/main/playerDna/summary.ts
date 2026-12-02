import {
  FACT_MINIMUMS,
  activeDayFactsOf,
  byHoursDesc,
  dropFactsOf,
  finishPaceOf,
  focusSharesOf,
  genreDisplayName,
  gameHistoryOf,
  genreRowsOf,
  genreSlug,
  libraryShapeOf,
  medianReleaseYearOf,
  mostDroppedGenreOf,
  percentOf,
  releaseAgeFactsOf,
  replayedCountOf,
  round1,
  timeOfDayFactsOf,
  topGenresOf,
} from '../../shared/domain/playerFacts';
import type { StatsSessionRow } from '../../shared/domain/sessionStats';
import {
  formatPlayerDnaValue,
  weekdayName,
  type PlayerDnaDetails,
  type PlayerDnaFact,
  type PlayerDnaUnit,
} from '../../shared/playerDna';
import type { GameListItem, SpendEventSummary, StateEventSummary } from '../../shared/types';
import { moneyTotalsOf } from '../../shared/domain/spend';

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
  spend: readonly (Pick<SpendEventSummary<string>, 'amount'> & { currency?: string })[];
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

// Las bases mínimas viven con los hechos (shared/domain/playerFacts): Stats
// las comparte.
const MIN_GENRE_GAMES = FACT_MINIMUMS.genreGames;
const MIN_RATE_GAMES = FACT_MINIMUMS.rateGames;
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

export { genreSlug };
const genreName = genreDisplayName;
const percent = percentOf;

// Los cálculos son los de shared/domain/playerFacts (los mismos que enseña
// Stats); aquí solo se convierten en hechos con id y etiqueta, en el orden de
// siempre.
export const buildPlayerDnaSummary = (input: PlayerDnaInput): PlayerDnaSummary => {
  const facts: PlayerDnaFact[] = [];
  const add = (id: string, label: string, value: number, unit: PlayerDnaUnit): void => {
    if (!Number.isFinite(value)) return;
    facts.push({ id, label, value: unit === 'hours' ? round1(value) : value, unit });
  };

  // Terminados y abandonados por su HISTORIA, no por el estado de hoy
  // (STA-H12): un juego dejado y retomado sí fue abandonado.
  const shape = libraryShapeOf(input.games, input.stateEvents);
  const { played, finished, dropped, totalHours } = shape;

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
  add('library.finished', 'games finished at least once', finished.length, 'count');
  if (shape.finishRate !== null && shape.dropRate !== null) {
    metrics.finishRate = shape.finishRate;
    details.libraryFinishRate = shape.finishRate;
    details.libraryDropRate = shape.dropRate;
    add(
      'library.finish_rate',
      'of the games you played have been finished at least once',
      shape.finishRate,
      'percent',
    );
    add(
      'library.drop_rate',
      'of the games you played were dropped at some point',
      shape.dropRate,
      'percent',
    );
  }
  const replayed = replayedCountOf(input.stateEvents);
  metrics.replayed = replayed;
  if (replayed > 0) add('library.replayed', 'games you finished more than once', replayed, 'count');

  // ── Foco: cuánto se lleva el líder ────────────────────────────────────
  const byHours = byHoursDesc(played);
  const focus = focusSharesOf(byHours, totalHours);
  if (focus) {
    add(
      'focus.top1_share',
      `of all your hours went to ${byHours[0].title}`,
      focus.top1Share,
      'percent',
    );
    metrics.top3Share = focus.top3Share;
    add(
      'focus.top3_share',
      'of all your hours went to your top 3 games',
      focus.top3Share,
      'percent',
    );
  }

  // ── Géneros (el principal de IGDB, genres[0], como el radar) ───────────
  const genres = genreRowsOf(played, gameHistoryOf(input.games, input.stateEvents));
  const topGenres = topGenresOf(genres, TOP_GENRES);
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
        `of your ${name} games have been finished at least once`,
        percent(row.finished, row.games),
        'percent',
      );
      add(
        `genre.${slug}.drop_rate`,
        `of your ${name} games were dropped at some point`,
        percent(row.dropped, row.games),
        'percent',
      );
    }
  }
  const dropProne = mostDroppedGenreOf(genres);
  if (dropProne) {
    add(
      'genre.most_dropped',
      `drop rate in ${genreName(dropProne.name)}, the genre you abandon most`,
      percent(dropProne.dropped, dropProne.games),
      'percent',
    );
  }

  // ── Abandono: cuándo sueltas ───────────────────────────────────────────
  add('drop.count', 'games dropped at some point', dropped.length, 'count');
  const drop = dropFactsOf(dropped, input.sessions, input.stateEvents);
  if (drop.medianHours !== null) {
    add(
      'drop.median_hours',
      'played, typically, before you drop a game',
      drop.medianHours,
      'hours',
    );
  }
  if (drop.medianHltbShare !== null && drop.earlyCount !== null) {
    add(
      'drop.median_hltb_share',
      "of a game's HowLongToBeat main story, typically, when you drop it",
      drop.medianHltbShare,
      'percent',
    );
    add(
      'drop.early_count',
      'dropped games abandoned before a quarter of their main story',
      drop.earlyCount,
      'count',
    );
  }

  // ── Terminar frente a HowLongToBeat ────────────────────────────────────
  const pace = finishPaceOf(finished, input.sessions, input.stateEvents);
  if (pace.medianRatio !== null) {
    metrics.hltbRatio = pace.medianRatio;
    add(
      'finish.hltb_ratio',
      'your typical finish time against the HowLongToBeat main story',
      pace.medianRatio,
      'ratio',
    );
    add(
      'finish.faster_count',
      'finished games you beat faster than HowLongToBeat main story',
      pace.ratios.filter((ratio) => ratio < 0.9).length,
      'count',
    );
    add(
      'finish.slower_count',
      'finished games where you took over 1.5 times the main story',
      pace.ratios.filter((ratio) => ratio > 1.5).length,
      'count',
    );
    add(
      'finish.hltb_samples',
      'finished games with a HowLongToBeat estimate to compare',
      pace.ratios.length,
      'count',
    );
  }

  // ── Cuándo juegas: franjas, hora punta, días ──────────────────────────
  const time = timeOfDayFactsOf(input.sessions);
  if (time) {
    add('sessions.count', 'timed play sessions', time.timedCount, 'count');
    add(
      'time.night_share',
      'of your hours start between midnight and 6:00',
      time.bandShare(0, 6),
      'percent',
    );
    add(
      'time.morning_share',
      'of your hours start between 6:00 and noon',
      time.bandShare(6, 12),
      'percent',
    );
    add(
      'time.afternoon_share',
      'of your hours start between noon and 18:00',
      time.bandShare(12, 18),
      'percent',
    );
    add(
      'time.evening_share',
      'of your hours start between 18:00 and midnight',
      time.bandShare(18, 24),
      'percent',
    );
    // Para el atributo NIGHT OWL: de 22:00 a 6:00.
    metrics.lateShare = time.lateShare;
    add('time.late_share', 'of your hours start between 22:00 and 6:00', time.lateShare, 'percent');
    details.byHour = time.byHour.map(round1);
    details.byWeekday = time.byWeekday.map(round1);
    add(
      'time.peak_hour',
      'is the hour when more of your play begins than any other',
      time.peakHour,
      'clock',
    );
    add(
      'time.after_midnight_sessions',
      'of your sessions start after midnight and before 5:00',
      percent(time.afterMidnightCount, time.timedCount),
      'percent',
    );

    add(
      'week.top_day_share',
      `of your hours land on ${weekdayName(time.topWeekday)}s, your biggest day`,
      percent(time.byWeekday[time.topWeekday], time.timedHours),
      'percent',
    );
    add(
      'week.quiet_day_share',
      `of your hours land on ${weekdayName(time.quietWeekday)}s, your quietest day`,
      percent(time.byWeekday[time.quietWeekday], time.timedHours),
      'percent',
    );
    add(
      'week.weekend_share',
      'of your hours land on Saturday or Sunday',
      time.weekendShare,
      'percent',
    );

    // Duración de las sesiones.
    details.sessionBuckets = time.durationBuckets;
    add('sessions.median_minutes', 'is your typical session length', time.medianMinutes, 'minutes');
    add(
      'sessions.under_hour_share',
      'of your sessions last under an hour',
      time.underHourShare,
      'percent',
    );
    add(
      'sessions.longest_hours',
      `in one sitting, your longest session (${time.longest.gameTitle})`,
      time.longest.durationSec / 3600,
      'hours',
    );
  }

  // ── Rachas y días activos (cuentan también las abiertas) ──────────────
  const days = activeDayFactsOf(input.sessions);
  if (days) {
    add('days.active', 'days with at least one session', days.activeDays, 'days');
    metrics.longestStreak = days.longestStreak;
    details.longestStreak = days.longestStreak;
    add('streak.longest', 'in a row, your longest playing streak', days.longestStreak, 'days');
    if (days.activeShare !== null)
      add(
        'days.active_share',
        'of the days since your first session had play in them',
        days.activeShare,
        'percent',
      );
  }

  // ── Antigüedad de lo que juegas (por horas, al año de la sesión) ──────
  const age = releaseAgeFactsOf(input.sessions, input.games);
  if (age) {
    add(
      'age.new_release_share',
      'of your tracked hours went to games released that same year',
      age.newReleaseShare,
      'percent',
    );
    add(
      'age.retro_share',
      'of your tracked hours went to games already 10 or more years old',
      age.retroShare,
      'percent',
    );
  }
  const medianRelease = medianReleaseYearOf(played);
  if (medianRelease !== null) {
    add(
      'age.median_release_year',
      'is the median release year of the games you play',
      medianRelease,
      'year',
    );
  }

  // ── Gasto, si lo hay ──────────────────────────────────────────────────
  // Per currency, never added across them (P2-H5): the most-used currency keeps
  // the plain ids, any other one gets its code («spend.total.usd»).
  moneyTotalsOf(input.spend).forEach((total, index) => {
    if (total.amount <= 0) return;
    const suffix = index === 0 ? '' : `.${total.currency.toLowerCase()}`;
    const money = (id: string, label: string, value: number): void => {
      if (!Number.isFinite(value)) return;
      facts.push({
        id,
        label,
        value: Math.round(value * 100) / 100,
        unit: 'money',
        currency: total.currency,
      });
    };
    money(`spend.total${suffix}`, 'spent on games you logged', total.amount);
    if (totalHours > 0)
      money(`spend.per_hour${suffix}`, 'per hour played', total.amount / totalHours);
  });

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
    const deepestDrop = byHoursDesc(dropped.filter((game) => game.totalHours > 0))[0];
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
    .map(
      (fact) =>
        `[${fact.id}] ${formatPlayerDnaValue(fact.unit, fact.value, fact.currency)} ${fact.label}`,
    )
    .join('\n');
