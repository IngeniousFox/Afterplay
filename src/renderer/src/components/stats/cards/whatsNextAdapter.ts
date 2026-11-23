import { PACE_WINDOW_DAYS, type SessionStats } from '../../../../../shared/domain/sessionStats';
import {
  lastDatedEventOf,
  libraryGamesOf,
  playthroughHoursOf,
  type StatsGameFacts,
  type StatsInsights,
  type StatsPlaythroughFact,
} from '../../../../../shared/domain/statsInsights';
import { hltbRatio } from '../../../../../shared/domain/insights/hltbRatio';
import type { Saga } from '../../../../../shared/domain/insights/sagas';
import type {
  InsightLibraryGame,
  InsightPlaythrough,
  InsightSession,
  InsightUpcoming,
} from '../../../../../shared/domain/insights/types';
import type {
  DhPlanEntry,
  DhPlaythrough,
  DhPurchase,
} from '../../../../../shared/domain/insights/dh/types';
import type { GameListItem, RadarGame } from '../../../../../shared/types';

// ADAPTADOR DE «WHAT'S NEXT» (You, capítulo 8): del DTO de Stats y de las
// listas que ya cachea el renderer a las entradas de los cálculos (H3, C8, F4
// y las sagas de B4). Puro: sin React ni reloj (el «ahora» entra por
// parámetro), para probarlo con datos sintéticos.
//
// Las horas: los cálculos de A-C llevan `hours` (total) y `measuredHours`; los
// de D-H separan `measuredHours` y `manualHours`. Aquí las importadas de la 1.x
// (`legacy_manual`, sin reloj) van con las manuales: son registradas, no
// medidas.

const DAY_MS = 86_400_000;

/** La forma mínima de una sesión que necesitan los cálculos (SessionWithGame la cumple). */
export type AdapterSession = {
  id: string;
  gameId: string;
  startedAt: Date;
  durationSec: number | null;
  isManual: boolean;
};

/**
 * El rango de `useSessionsInRange` que trae TODA la historia (hasta el final
 * de hoy). Lo comparten What's next y Compare: mismo rango, misma caché.
 */
export const allHistoryRange = (now: number): { from: Date; to: Date } => {
  const today = new Date(now);
  return {
    from: new Date(1990, 0, 1),
    to: new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1),
  };
};

// ── Partidas ───────────────────────────────────────────────────────────

const insightPlaythroughOf = (
  game: StatsGameFacts,
  playthrough: StatsPlaythroughFact,
): InsightPlaythrough => ({
  playthroughId: playthrough.id,
  gameId: game.gameId,
  title: game.title,
  genres: game.genres,
  steamTags: game.steamTags,
  hltbMain: game.hltb.main,
  hltbMainExtras: game.hltb.mainExtras,
  hltbCompletionist: game.hltb.completionist,
  ratingCritics: game.ratings.critics,
  ratingUsers: game.ratings.users,
  steamPositive: game.ratings.steamPositive,
  steamNegative: game.ratings.steamNegative,
  releaseDate: game.releaseDate,
  igdbCollections: game.collections.map((collection) => collection.name),
  developer: game.developer,
  origin: playthrough.origin || null,
  playedPlatform: playthrough.platform || null,
  rating: playthrough.rating,
  hours: playthroughHoursOf(playthrough),
  measuredHours: playthrough.measuredSeconds / 3600,
  endless: game.endless,
  events: playthrough.events.map((event) => ({
    type: event.type,
    at: event.at,
    precision: event.precision,
  })),
  spend: game.spend
    .filter((spend) => spend.type === 'purchase' && spend.playthroughId === playthrough.id)
    .map((spend) => ({ amount: spend.amount, at: spend.at })),
});

/** Las partidas de la biblioteca en la forma de los cálculos A-C. */
export const toInsightPlaythroughs = (insights: StatsInsights): InsightPlaythrough[] =>
  libraryGamesOf(insights).flatMap((game) =>
    game.playthroughs.map((playthrough) => insightPlaythroughOf(game, playthrough)),
  );

/** La biblioteca (jugada o no) para las sagas. */
export const toInsightLibrary = (insights: StatsInsights): InsightLibraryGame[] =>
  libraryGamesOf(insights).map((game) => ({
    gameId: game.gameId,
    title: game.title,
    genres: game.genres,
    steamTags: game.steamTags,
    igdbCollections: game.collections.map((collection) => collection.name),
    purchased: game.spend.some((spend) => spend.type === 'purchase'),
  }));

/**
 * Las partidas en la forma de los cálculos D-H. `manualYears` (por id de
 * partida) da el año al que se atribuyen sus horas manuales (lo resuelve el
 * main en `GameListItem.manualIterations`); solo lo usan los totales por año.
 */
export const toDhPlaythroughs = (
  insights: StatsInsights,
  manualYears: ReadonlyMap<string, number | null> = new Map(),
): DhPlaythrough[] =>
  libraryGamesOf(insights).flatMap((game) =>
    game.playthroughs.map((playthrough): DhPlaythrough => ({
      id: playthrough.id,
      gameId: game.gameId,
      title: game.title,
      measuredHours: playthrough.measuredSeconds / 3600,
      manualHours: playthrough.manualHours + playthrough.importedSeconds / 3600,
      manualYear: manualYears.get(playthrough.id) ?? null,
      events: playthrough.events.map((event) => ({
        type: event.type,
        occurredAt: new Date(event.at),
        precision: event.precision,
      })),
      origin: playthrough.origin || null,
      platform: playthrough.platform || null,
      endless: game.endless,
      isEmulated: game.isEmulated,
      genres: game.genres,
      hltbMainHours: game.hltb.main,
      releaseYear: game.releaseYear,
    })),
  );

/** Las compras (y gastos) de la biblioteca en la forma de D-H. */
export const toDhPurchases = (insights: StatsInsights): DhPurchase[] =>
  libraryGamesOf(insights).flatMap((game) =>
    game.spend.map((spend, index): DhPurchase => ({
      id: `${game.gameId}:${index}`,
      gameId: game.gameId,
      amount: spend.amount,
      occurredAt: new Date(spend.at),
      type: spend.type,
      precision: spend.precision,
    })),
  );

/** Las sesiones MEDIDAS y cerradas (las únicas con reloj) para A4 y C8. */
export const toInsightSessions = (sessions: readonly AdapterSession[]): InsightSession[] =>
  sessions
    .filter((session) => !session.isManual && (session.durationSec ?? 0) > 0)
    .map((session) => ({
      sessionId: session.id,
      gameId: session.gameId,
      startedAt: session.startedAt.getTime(),
      durationSec: session.durationSec ?? 0,
      deviceId: null,
    }));

// ── H3: la cola, el ritmo y tu ratio ───────────────────────────────────

/** Lo que el simulador necesita de un juego del Plan. */
export type PlanGameInput = Pick<GameListItem, 'id' | 'title' | 'hltbMain' | 'genres'> & {
  planPinnedAt: Date | null;
};

/** El Plan como entradas de H3: Up next = fijados, en el orden en que se fijaron. */
export const toDhPlanEntries = (planned: readonly PlanGameInput[]): DhPlanEntry[] =>
  planned.map((game) => ({
    gameId: game.id,
    title: game.title,
    hltbMainHours: game.hltbMain,
    pinned: game.planPinnedAt !== null,
    sortKey: game.planPinnedAt?.getTime(),
    genres: game.genres ?? [],
  }));

/**
 * Tu ratio frente a HowLongToBeat por género (C3) y el general, para que H3
 * estime con TU ritmo. Sin muestra general, el ratio por defecto es 1 (HLTB tal
 * cual); los géneros salen solo con su propio mínimo.
 */
export const ratiosForWhatIf = (
  playthroughs: readonly InsightPlaythrough[],
): { ratioByGenre: Record<string, number>; defaultRatio: number; ratioSample: number } => {
  const ratio = hltbRatio(playthroughs);
  const ratioByGenre: Record<string, number> = {};
  for (const genre of ratio.genres) ratioByGenre[genre.genre] = genre.medianRatio;
  return {
    ratioByGenre,
    defaultRatio:
      ratio.sample.enough && ratio.medianRatio !== null && ratio.medianRatio > 0
        ? ratio.medianRatio
        : 1,
    ratioSample: ratio.items.length,
  };
};

/** Días sin actividad a partir de los cuales una partida «empezada» se da por parada. */
export const IN_PROGRESS_ACTIVE_DAYS = PACE_WINDOW_DAYS;

/** La última actividad conocida de una partida: su última sesión medida o su último estado fechado. */
export const lastActivityOf = (playthrough: StatsPlaythroughFact): number | null => {
  const event = lastDatedEventOf(playthrough);
  const candidates = [playthrough.lastMeasuredAt, event?.at ?? null].filter(
    (value): value is number => value !== null,
  );
  return candidates.length > 0 ? Math.max(...candidates) : null;
};

/**
 * Lo que de verdad está en marcha para H3: las partidas cuyo último estado es
 * `started` y que se han tocado en los últimos `IN_PROGRESS_ACTIVE_DAYS` días.
 * Una partida empezada en 2016 y nunca cerrada no es «lo que estás jugando»:
 * meterla en la cola empujaría todas las fechas años hacia delante. Devuelve
 * las partidas para el cálculo (todas menos esas) y las que se quedan fuera.
 */
export const activeForWhatIf = (
  insights: StatsInsights,
  playthroughs: readonly DhPlaythrough[],
  now: number,
): { playthroughs: DhPlaythrough[]; parked: { gameId: string; title: string }[] } => {
  const facts = new Map<string, StatsPlaythroughFact>();
  for (const game of libraryGamesOf(insights))
    for (const playthrough of game.playthroughs) facts.set(playthrough.id, playthrough);
  const cutoff = now - IN_PROGRESS_ACTIVE_DAYS * DAY_MS;
  const parked: { gameId: string; title: string }[] = [];
  const kept = playthroughs.filter((playthrough) => {
    const fact = facts.get(playthrough.id);
    const last = fact?.events[fact.events.length - 1];
    if (!fact || playthrough.endless || last?.type !== 'started') return true;
    const activity = lastActivityOf(fact);
    if (activity !== null && activity >= cutoff) return true;
    parked.push({ gameId: playthrough.gameId, title: playthrough.title });
    return false;
  });
  return { playthroughs: kept, parked };
};

/** Con menos de una semana medida, una cifra por semana es ruido. */
export const MIN_TRACKED_DAYS = 7;
export const MIN_HOURS_PER_WEEK = 0.5;

/**
 * Tu ritmo reciente en horas por semana, con la misma regla que la previsión
 * de siempre: la ventana de `PACE_WINDOW_DAYS` días recortada a cuándo empezó
 * el tracking. `null` si hay menos de una semana medida o sale por debajo de
 * media hora.
 */
export const recentHoursPerWeek = (pace: SessionStats['pace'], now: number): number | null => {
  if (pace.firstSessionAt === null) return null;
  const start = Math.max(now - PACE_WINDOW_DAYS * DAY_MS, pace.firstSessionAt);
  const trackedDays = (now - start) / DAY_MS;
  if (trackedDays < MIN_TRACKED_DAYS) return null;
  const perWeek = pace.recentSeconds / 3600 / (trackedDays / 7);
  return perWeek >= MIN_HOURS_PER_WEEK ? perWeek : null;
};

export const SLIDER_MIN_HOURS = 1;
export const SLIDER_MAX_HOURS = 30;
export const SLIDER_FALLBACK_HOURS = 6;

/** Dónde arranca el deslizador: tu ritmo reciente redondeado, o 6 h sin ritmo. */
export const initialHoursPerWeek = (perWeek: number | null): number =>
  perWeek === null
    ? SLIDER_FALLBACK_HOURS
    : Math.min(SLIDER_MAX_HOURS, Math.max(SLIDER_MIN_HOURS, Math.round(perWeek)));

// ── Lo que espera (la previsión de siempre, resumida) ──────────────────

export type WaitingSummary = {
  unplayed: GameListItem[];
  planned: GameListItem[];
  unplayedHours: number;
  plannedHours: number;
  totalHours: number;
  pendingCount: number;
  estimatedCount: number;
  withoutEstimate: number;
};

/**
 * Todo lo que espera, en horas de HowLongToBeat: lo que tienes sin tocar
 * (ningún estado real) más lo que quieres jugar (el Plan). Los empezados y los
 * `endless` no cuentan. Sin estimación no se inventa nada: se cuentan aparte.
 */
export const waitingSummary = (
  games: readonly GameListItem[],
  plannedGames: readonly GameListItem[],
): WaitingSummary => {
  const unplayed = games.filter((game) => !game.endless && game.currentState === null);
  const planned = plannedGames.filter((game) => !game.endless);
  const hoursOf = (list: readonly GameListItem[]): number =>
    list.reduce((sum, game) => sum + (game.hltbMain ?? 0), 0);
  const pending = [...unplayed, ...planned];
  const estimatedCount = pending.filter((game) => game.hltbMain !== null).length;
  return {
    unplayed,
    planned,
    unplayedHours: hoursOf(unplayed),
    plannedHours: hoursOf(planned),
    totalHours: hoursOf(pending),
    pendingCount: pending.length,
    estimatedCount,
    withoutEstimate: pending.length - estimatedCount,
  };
};

/** Semanas → la unidad que se lee sin traducir. */
export const humanizeWeeks = (weeks: number): string => {
  if (weeks < 1) return 'less than a week';
  if (weeks < 9) return `${Math.round(weeks)} weeks`;
  const months = weeks / 4.345;
  if (months < 18) return `${Math.round(months)} months`;
  return `${(weeks / 52.18).toFixed(1)} years`;
};

// ── Frases ─────────────────────────────────────────────────────────────

/**
 * Una frase de plantilla de los cálculos D-H (`{ template, values }`) en
 * trozos, con las cifras marcadas para resaltarlas en fósforo.
 */
export const sentenceParts = (
  sentence: {
    template: string;
    values: Record<string, string>;
  },
  /** Valores que no son cifras («is/are») y van sin resaltar. */
  plain: readonly string[] = [],
): { text: string; strong: boolean }[] => {
  const parts: { text: string; strong: boolean }[] = [];
  const pattern = /\{(\w+)\}/g;
  let cursor = 0;
  for (
    let match = pattern.exec(sentence.template);
    match;
    match = pattern.exec(sentence.template)
  ) {
    if (match.index > cursor)
      parts.push({ text: sentence.template.slice(cursor, match.index), strong: false });
    const value = sentence.values[match[1]];
    parts.push(
      value === undefined
        ? { text: match[0], strong: false }
        : { text: value, strong: !plain.includes(match[1]) },
    );
    cursor = match.index + match[0].length;
  }
  if (cursor < sentence.template.length)
    parts.push({ text: sentence.template.slice(cursor), strong: false });
  return parts.filter((part) => part.text.length > 0);
};

// ── C8: el orden de lo que juegas ──────────────────────────────────────

/** La última actividad de cada juego (ms), para ordenar «lo que juegas» por lo más reciente. */
export const lastActivityByGame = (insights: StatsInsights): Map<string, number> => {
  const out = new Map<string, number>();
  for (const game of libraryGamesOf(insights))
    for (const playthrough of game.playthroughs) {
      const at = lastActivityOf(playthrough);
      if (at !== null) out.set(game.gameId, Math.max(out.get(game.gameId) ?? 0, at));
    }
  return out;
};

// ── Las próximas entregas de tus sagas ─────────────────────────────────

/** Las entregas anunciadas (radar) de una saga conocida, en la forma de B4. */
export const toInsightUpcoming = (radar: readonly RadarGame[]): InsightUpcoming[] =>
  radar
    .filter((game) => game.dismissedAt === null && game.collectionName)
    .map((game) => ({
      collection: game.collectionName as string,
      title: game.title,
      releaseDate: game.releaseDate?.getTime() ?? null,
    }));

export type UpcomingEntry = {
  key: string;
  title: string;
  coverUrl: string | null;
  collection: string;
  releaseDate: number | null;
  releaseDatePrecision: RadarGame['releaseDatePrecision'];
  releaseYear: number | null;
  /** La saga en tu biblioteca, si tiene al menos dos entregas y una jugada (B4). */
  saga: Saga | null;
  /** Juegos tuyos de esa saga (aunque B4 no la cuente). */
  ownedGameIds: string[];
};

/**
 * Cada entrega anunciada con el contexto de su saga en tu biblioteca, de lo
 * que antes sale (o ya salió) a lo que aún no tiene fecha.
 */
export const upcomingEntries = (
  radar: readonly RadarGame[],
  library: readonly InsightLibraryGame[],
  sagaList: readonly Saga[],
): UpcomingEntry[] => {
  const byCollection = new Map(sagaList.map((saga) => [saga.collection, saga]));
  const owned = new Map<string, string[]>();
  for (const game of library)
    for (const collection of game.igdbCollections) {
      const list = owned.get(collection) ?? [];
      list.push(game.gameId);
      owned.set(collection, list);
    }
  return radar
    .filter((game) => game.dismissedAt === null && game.collectionName)
    .map((game) => {
      const collection = game.collectionName as string;
      return {
        key: String(game.igdbId),
        title: game.title,
        coverUrl: game.coverUrl,
        collection,
        releaseDate: game.releaseDate?.getTime() ?? null,
        releaseDatePrecision: game.releaseDatePrecision,
        releaseYear: game.releaseYear,
        saga: byCollection.get(collection) ?? null,
        ownedGameIds: owned.get(collection) ?? [],
      };
    })
    .sort(
      (a, b) =>
        (a.releaseDate ?? (a.releaseYear ? new Date(a.releaseYear, 11, 31).getTime() : Infinity)) -
          (b.releaseDate ??
            (b.releaseYear ? new Date(b.releaseYear, 11, 31).getTime() : Infinity)) ||
        a.title.localeCompare(b.title),
    );
};
