import type { DhPlaythrough, DhPurchase } from '../../../../../shared/domain/insights/dh/types';
import type {
  InsightPlaythrough,
  InsightSession,
  InsightSpend,
} from '../../../../../shared/domain/insights/types';
import {
  libraryGamesOf,
  loggedHoursOf,
  measuredHoursOf,
  playthroughHoursOf,
  type StatsGameFacts,
  type StatsInsights,
  type StatsPlaythroughFact,
} from '../../../../../shared/domain/statsInsights';

// ADAPTADOR DEL CAPÍTULO «WHAT IT COSTS»: el DTO de `stats:getInsights` en la
// forma de las entradas de los cálculos (D1, D2 y D4 en `insights/dh/money.ts`
// y B7 en `insights/purchaseToPlay.ts`). Puro: sin React ni IPC.
//
// Decisiones (todas con el DTO tal cual, sin campos nuevos):
//   · Las horas de una partida son medidas (`measuredSeconds`) por un lado y
//     «sin reloj» (importadas de la 1.x + tecleadas) por otro: D1 y D2 las
//     suman para el €/h (el coste se amortiza con todo lo jugado) pero las
//     reciben separadas.
//   · Cada gasto lleva un id estable `<gameId>#<índice>` para que el desglose
//     de D4 (que devuelve ids de compra) vuelva al juego.
//   · B7 trabaja con partidas que llevan sus compras: un gasto atado a una
//     partida va a esa; uno sin atar, a la primera partida del juego; y un
//     juego con compras y sin partidas (p. ej. del Plan) recibe una partida
//     vacía, para contar como «comprado y sin jugar».
//   · B7 solo necesita la PRIMERA sesión medida de cada juego: el DTO trae
//     `firstMeasuredAt` por partida, que entra como una sesión sintética con
//     los segundos medidos de la partida. No sirve para nada horario.

/** Moneda de las frases: la del primer gasto (la biblioteca usa una sola). */
export const spendCurrencyOf = (insights: StatsInsights): string => {
  for (const game of insights.games) {
    for (const spend of game.spend) if (spend.currency) return spend.currency;
  }
  return 'EUR';
};

/** ¿Hay algún gasto apuntado? Sin él, el capítulo entero se oculta. */
export const hasSpend = (insights: StatsInsights): boolean =>
  insights.games.some((game) => game.spend.some((spend) => spend.amount > 0));

/** Id estable de un gasto (su juego y su posición en `game.spend`). */
export const purchaseIdOf = (gameId: string, index: number): string => `${gameId}#${index}`;

/** El juego de un id de gasto. */
export const gameIdOfPurchase = (purchaseId: string): string =>
  purchaseId.slice(0, purchaseId.lastIndexOf('#'));

/** Todos los gastos (compras y gasto dentro del juego) de todos los juegos. */
export const toDhPurchases = (insights: StatsInsights): DhPurchase[] =>
  insights.games.flatMap((game) =>
    game.spend.map((spend, index) => ({
      id: purchaseIdOf(game.gameId, index),
      gameId: game.gameId,
      amount: spend.amount,
      occurredAt: new Date(spend.at),
      type: spend.type,
      precision: spend.precision,
    })),
  );

const toDhPlaythrough = (
  game: StatsGameFacts,
  playthrough: StatsPlaythroughFact,
): DhPlaythrough => ({
  id: playthrough.id,
  gameId: game.gameId,
  title: game.title,
  measuredHours: measuredHoursOf(playthrough),
  // Lo que no tiene reloj: importado de la 1.x + tecleado a mano.
  manualHours: loggedHoursOf(playthrough),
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
});

/** Las partidas de la biblioteca en la forma de los cálculos D-H. */
export const toDhPlaythroughs = (insights: StatsInsights): DhPlaythrough[] =>
  libraryGamesOf(insights).flatMap((game) =>
    game.playthroughs.map((playthrough) => toDhPlaythrough(game, playthrough)),
  );

const baseInsightPlaythrough = (
  game: StatsGameFacts,
): Omit<
  InsightPlaythrough,
  | 'playthroughId'
  | 'origin'
  | 'playedPlatform'
  | 'rating'
  | 'hours'
  | 'measuredHours'
  | 'events'
  | 'spend'
> => ({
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
  endless: game.endless,
});

/**
 * Las partidas con sus COMPRAS (solo `purchase`, con importe) para B7. Ver la
 * cabecera: gastos sin atar a la primera partida, juegos sin partidas con una
 * vacía.
 */
export const toPurchasePlaythroughs = (insights: StatsInsights): InsightPlaythrough[] => {
  const out: InsightPlaythrough[] = [];
  for (const game of insights.games) {
    const purchases = game.spend.filter((spend) => spend.type === 'purchase' && spend.amount > 0);
    const spendByPlaythrough = new Map<string | null, InsightSpend[]>();
    const known = new Set(game.playthroughs.map((playthrough) => playthrough.id));
    const fallback = game.playthroughs[0]?.id ?? null;
    for (const spend of purchases) {
      const owner =
        spend.playthroughId && known.has(spend.playthroughId) ? spend.playthroughId : fallback;
      const list = spendByPlaythrough.get(owner) ?? [];
      list.push({ amount: spend.amount, at: spend.at });
      spendByPlaythrough.set(owner, list);
    }
    const base = baseInsightPlaythrough(game);
    if (game.playthroughs.length === 0) {
      if (purchases.length === 0) continue;
      out.push({
        ...base,
        playthroughId: `${game.gameId}:none`,
        origin: null,
        playedPlatform: null,
        rating: null,
        hours: 0,
        measuredHours: 0,
        events: [],
        spend: spendByPlaythrough.get(null) ?? [],
      });
      continue;
    }
    for (const playthrough of game.playthroughs) {
      out.push({
        ...base,
        playthroughId: playthrough.id,
        origin: playthrough.origin || null,
        playedPlatform: playthrough.platform || null,
        rating: playthrough.rating,
        hours: playthroughHoursOf(playthrough),
        measuredHours: measuredHoursOf(playthrough),
        events: playthrough.events.map((event) => ({
          type: event.type,
          at: event.at,
          precision: event.precision,
        })),
        spend: spendByPlaythrough.get(playthrough.id) ?? [],
      });
    }
  }
  return out;
};

/**
 * Una sesión sintética por partida con sesiones medidas: empieza en su
 * `firstMeasuredAt` y dura sus segundos medidos. Solo para «primera
 * partida» (B7); no vale para nada que reparta horas en el tiempo.
 */
export const toFirstPlaySessions = (insights: StatsInsights): InsightSession[] => {
  const out: InsightSession[] = [];
  for (const game of libraryGamesOf(insights)) {
    for (const playthrough of game.playthroughs) {
      if (playthrough.firstMeasuredAt === null || playthrough.measuredSeconds <= 0) continue;
      out.push({
        sessionId: `${playthrough.id}:first`,
        gameId: game.gameId,
        startedAt: playthrough.firstMeasuredAt,
        durationSec: playthrough.measuredSeconds,
        deviceId: null,
      });
    }
  }
  return out;
};

/** Juego por id, para portadas y títulos del desglose. */
export const gamesById = (insights: StatsInsights): Map<string, StatsGameFacts> =>
  new Map(insights.games.map((game) => [game.gameId, game]));
