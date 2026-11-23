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
// - El Plan: el DTO dice qué juegos ESTÁN en el Plan y cuáles de la
//   biblioteca pasaron por él (`fromPlan`: sello de promoción o entrada del
//   Plan con lápida, que también trae la importación de la 1.x cuando el juego
//   guardaba su `plan_to_play`). Uno promocionado en la 1.x sin ese evento no
//   deja rastro y no consta. `plannedAt` real no se usa (el de lo importado es
//   la fecha de la importación), así que B6 solo enseña el embudo.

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

/**
 * El Plan, presente y pasado: los juegos que ahora están en él y los de la
 * biblioteca que pasaron por él (`fromPlan`: sello de promoción o entrada del
 * Plan con lápida). `plannedAt` y `promotedAt` van a 0 (B6 no enseña esperas:
 * solo importa que salieron) y `pinnedAt` solo marca Up next.
 */
export const planEntriesOf = (insights: StatsInsights): InsightPlanEntry[] =>
  insights.games.flatMap((game): InsightPlanEntry[] => {
    if (game.planned)
      return [
        {
          gameId: game.gameId,
          plannedAt: 0,
          pinnedAt: game.upNext ? insights.generatedAt : null,
          promotedAt: null,
        },
      ];
    if (game.fromPlan)
      return [{ gameId: game.gameId, plannedAt: 0, pinnedAt: null, promotedAt: 0 }];
    return [];
  });

/** Portada y título por juego, para los desgloses. */
export const gameIndexOf = (insights: StatsInsights): Map<string, StatsGameFacts> =>
  new Map(insights.games.map((game) => [game.gameId, game]));
