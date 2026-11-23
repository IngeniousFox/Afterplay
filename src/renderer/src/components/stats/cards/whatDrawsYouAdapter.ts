import type {
  InsightLibraryGame,
  InsightPlanEntry,
  InsightPlaythrough,
  InsightSession,
  InsightUpcoming,
} from '../../../../../shared/domain/insights';
import {
  libraryGamesOf,
  playthroughHoursOf,
  measuredHoursOf,
  type StatsGameFacts,
  type StatsInsights,
} from '../../../../../shared/domain/statsInsights';

// EL ADAPTADOR DEL CAPÍTULO «WHAT DRAWS YOU» (B3, B2, B8, B4, B6, B5).
//
// Pasa el DTO de `stats:getInsights` (y, para B4 y B6, dos listas que el
// renderer ya tiene en caché: el radar de secuelas y la biblioteca) a las
// entradas planas de `shared/domain/insights`. Puro: sin React ni IPC.
//
// Decisiones (todas documentadas en el «How it's calculated» de su tarjeta):
// - Horas de una partida = medidas + importadas de la 1.x + manuales
//   (`playthroughHoursOf`), las mismas que enseña la biblioteca. Los cálculos
//   de este capítulo las usan como TOTAL (peso de un gusto, horas de una saga
//   o de un estudio), nunca repartidas en el tiempo.
// - El DTO no trae sesiones sueltas, solo `firstMeasuredAt` por partida. Para
//   la «primera partida» (B3, B6) basta con una sesión sintética por partida
//   con ese arranque: es lo único que esos cálculos miran de las sesiones.
// - Una fecha de salida conocida solo por el año no entra (`releaseDate`
//   null): el retraso de B3 podría errar casi un año y caer en otro tramo.
// - El Plan: el DTO dice qué juegos ESTÁN en el Plan; los que pasaron a la
//   biblioteca se reconocen por `promotedAt` (lista de la biblioteca). Un
//   juego promocionado antes de que existiera ese sello no consta como
//   promocionado. `plannedAt` real no se usa (el de lo importado es la fecha
//   de la importación), así que B6 solo enseña el embudo.

/** Una partida de la biblioteca en la forma de los cálculos. */
export const toInsightPlaythrough = (
  game: StatsGameFacts,
  index: number,
): InsightPlaythrough | null => {
  const playthrough = game.playthroughs[index];
  if (!playthrough) return null;
  const purchases = game.spend.filter(
    (spend) =>
      spend.type === 'purchase' &&
      (spend.playthroughId === playthrough.id || (spend.playthroughId === null && index === 0)),
  );
  return {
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
    releaseDate: game.releaseDatePrecision === 'year' ? null : game.releaseDate,
    igdbCollections: game.collections.map((collection) => collection.name),
    developer: game.developer,
    origin: playthrough.origin || null,
    playedPlatform: playthrough.platform || null,
    rating: playthrough.rating,
    hours: playthroughHoursOf(playthrough),
    measuredHours: measuredHoursOf(playthrough),
    endless: game.endless,
    events: playthrough.events.map((event) => ({
      type: event.type,
      at: event.at,
      precision: event.precision,
    })),
    spend: purchases.map((spend) => ({ amount: spend.amount, at: spend.at })),
  };
};

/** Todas las partidas de la biblioteca (los juegos del Plan no tienen). */
export const playthroughsOf = (insights: StatsInsights): InsightPlaythrough[] =>
  libraryGamesOf(insights).flatMap((game) =>
    game.playthroughs
      .map((_, index) => toInsightPlaythrough(game, index))
      .filter((playthrough): playthrough is InsightPlaythrough => playthrough !== null),
  );

/**
 * Una sesión sintética por partida con sesiones medidas: su primer arranque y
 * sus segundos medidos. Solo sirve para «primera partida»; no la uses para
 * repartir tiempo.
 */
export const firstSessionsOf = (insights: StatsInsights): InsightSession[] =>
  libraryGamesOf(insights).flatMap((game) =>
    game.playthroughs
      .filter(
        (playthrough) => playthrough.firstMeasuredAt !== null && playthrough.measuredSeconds > 0,
      )
      .map((playthrough) => ({
        sessionId: `first:${playthrough.id}`,
        gameId: game.gameId,
        startedAt: playthrough.firstMeasuredAt!,
        durationSec: playthrough.measuredSeconds,
        deviceId: null,
      })),
  );

/** Los juegos de la biblioteca, jugados o no (referencia de B8 y B4). */
export const libraryOf = (insights: StatsInsights): InsightLibraryGame[] =>
  libraryGamesOf(insights).map((game) => ({
    gameId: game.gameId,
    title: game.title,
    genres: game.genres,
    steamTags: game.steamTags,
    igdbCollections: game.collections.map((collection) => collection.name),
    purchased: game.spend.some((spend) => spend.type === 'purchase'),
  }));

/** Lo mínimo del radar de secuelas que lee B4. */
export type RadarEntry = {
  title: string;
  collectionName: string | null;
  releaseDate: Date | null;
  dismissedAt: Date | null;
};

/** Las entregas anunciadas de tus sagas (sin las descartadas). */
export const upcomingOf = (radar: readonly RadarEntry[]): InsightUpcoming[] =>
  radar
    .filter((entry) => entry.collectionName !== null && entry.dismissedAt === null)
    .map((entry) => ({
      collection: entry.collectionName!,
      title: entry.title,
      releaseDate: entry.releaseDate?.getTime() ?? null,
    }));

/** Lo mínimo de la lista de la biblioteca que lee B6. */
export type PromotedEntry = { id: string; promotedAt: Date | null };

/**
 * El Plan, presente y pasado: los juegos que ahora están en él (DTO) y los de
 * la biblioteca con sello de promoción. `plannedAt` va a 0 (no se conoce una
 * fecha real) y `pinnedAt` solo marca Up next: B6 enseña solo el embudo.
 */
export const planEntriesOf = (
  insights: StatsInsights,
  library: readonly PromotedEntry[],
): InsightPlanEntry[] => {
  const inLibrary = new Set(libraryGamesOf(insights).map((game) => game.gameId));
  const entries: InsightPlanEntry[] = insights.games
    .filter((game) => game.planned)
    .map((game) => ({
      gameId: game.gameId,
      plannedAt: 0,
      pinnedAt: game.upNext ? insights.generatedAt : null,
      promotedAt: null,
    }));
  for (const game of library) {
    if (game.promotedAt === null || !inLibrary.has(game.id)) continue;
    entries.push({
      gameId: game.id,
      plannedAt: 0,
      pinnedAt: null,
      promotedAt: game.promotedAt.getTime(),
    });
  }
  return entries;
};

/** Portada y título por juego, para los desgloses. */
export const gameIndexOf = (insights: StatsInsights): Map<string, StatsGameFacts> =>
  new Map(insights.games.map((game) => [game.gameId, game]));
