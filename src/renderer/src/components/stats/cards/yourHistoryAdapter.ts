import type {
  InsightPlaythrough,
  InsightSession,
  InsightUnlock,
} from '../../../../../shared/domain/insights';
import type {
  DhAchievement,
  DhPlaythrough,
  DhSession,
} from '../../../../../shared/domain/insights/dh';
import {
  libraryGamesOf,
  loggedHoursOf,
  measuredHoursOf,
  playthroughHoursOf,
  type StatsGameFacts,
  type StatsInsights,
  type StatsSpendFact,
} from '../../../../../shared/domain/statsInsights';
import type { SessionWithGame } from '../../../../../shared/types';
import type { DrilldownItem } from '../kit/drilldown';

// ADAPTADOR DEL CAPÍTULO 3 (YOU › «YOUR HISTORY»): del DTO de Stats
// (`useStatsInsights`) y de las sesiones (`useSessionsInRange`) a las entradas
// planas de los cálculos (A6, A9, A2 en `insights/`; F1, F5, H2 en
// `insights/dh/`). Puro: sin React, sin fechas de «ahora».
//
// Reglas que se aplican aquí:
// - Solo la biblioteca (los juegos del Plan no tienen partidas).
// - Lo medido y lo registrado viajan separados: `measuredHours` son solo las
//   sesiones medidas; las importadas de la 1.x (`legacy_manual`) cuentan como
//   registradas (sin reloj), igual que las tecleadas a mano.
// - Las sesiones manuales (`isManual`) no son sesiones medidas: A6 y H2 no las
//   ven. F5 sí recibe las abiertas (cuentan como «volviste ese año»), pero no
//   las manuales.
// - Las compras sin partida se atan a la primera partida del juego; si el
//   juego no tiene partidas, a una partida vacía (sin horas ni estados) para
//   que A9 no pierda la compra.

const purchasesOf = (game: StatsGameFacts): StatsSpendFact[] =>
  game.spend.filter((s) => s.type === 'purchase');

/** Las partidas de la biblioteca en la forma de los capítulos A-C. */
export const toInsightPlaythroughs = (insights: StatsInsights): InsightPlaythrough[] => {
  const out: InsightPlaythrough[] = [];
  for (const game of libraryGamesOf(insights)) {
    const base = {
      gameId: game.gameId,
      title: game.title,
      genres: game.genres,
      steamTags: game.steamTags.map((tag) => ({ name: tag.name, votes: tag.votes })),
      hltbMain: game.hltb.main,
      hltbMainExtras: game.hltb.mainExtras,
      hltbCompletionist: game.hltb.completionist,
      ratingCritics: game.ratings.critics,
      ratingUsers: game.ratings.users,
      steamPositive: game.ratings.steamPositive,
      steamNegative: game.ratings.steamNegative,
      releaseDate: game.releaseDate,
      igdbCollections: game.collections.map((c) => c.name),
      developer: game.developer,
      endless: game.endless,
    };
    const purchases = purchasesOf(game);
    const known = new Set(game.playthroughs.map((pt) => pt.id));
    const loose = purchases.filter((s) => s.playthroughId === null || !known.has(s.playthroughId));
    if (game.playthroughs.length === 0) {
      if (loose.length > 0) {
        out.push({
          ...base,
          playthroughId: `${game.gameId}:purchases`,
          origin: null,
          playedPlatform: null,
          rating: null,
          hours: 0,
          measuredHours: 0,
          events: [],
          spend: loose.map((s) => ({ amount: s.amount, at: s.at })),
        });
      }
      continue;
    }
    game.playthroughs.forEach((pt, index) => {
      const own = purchases.filter((s) => s.playthroughId === pt.id);
      const spend = index === 0 ? [...own, ...loose] : own;
      out.push({
        ...base,
        playthroughId: pt.id,
        origin: pt.origin || null,
        playedPlatform: pt.platform || null,
        rating: pt.rating,
        hours: playthroughHoursOf(pt),
        measuredHours: measuredHoursOf(pt),
        events: pt.events.map((e) => ({ type: e.type, at: e.at, precision: e.precision })),
        spend: spend.map((s) => ({ amount: s.amount, at: s.at })),
      });
    });
  }
  return out;
};

/** Las sesiones medidas y cerradas (A6, A2). */
export const toInsightSessions = (sessions: readonly SessionWithGame[]): InsightSession[] =>
  sessions
    .filter((s) => !s.isManual && s.endedAt !== null && (s.durationSec ?? 0) > 0)
    .map((s) => ({
      sessionId: s.id,
      gameId: s.gameId,
      startedAt: s.startedAt.getTime(),
      durationSec: s.durationSec ?? 0,
      deviceId: s.deviceId ?? null,
    }));

/** Los desbloqueos: los de fecha fiable y los rescatados, marcados (A9). */
export const toInsightUnlocks = (insights: StatsInsights): InsightUnlock[] =>
  insights.achievements.flatMap((series) => [
    ...series.reliableAt.map((at) => ({
      gameId: series.gameId,
      unlockedAt: at,
      dateReliable: true,
    })),
    ...series.unreliableAt.map((at) => ({
      gameId: series.gameId,
      unlockedAt: at,
      dateReliable: false,
    })),
  ]);

/** Las partidas de la biblioteca en la forma de los capítulos D-H (F1, F5). */
export const toDhPlaythroughs = (insights: StatsInsights): DhPlaythrough[] =>
  libraryGamesOf(insights).flatMap((game) =>
    game.playthroughs.map((pt) => ({
      id: pt.id,
      gameId: game.gameId,
      title: game.title,
      measuredHours: measuredHoursOf(pt),
      manualHours: loggedHoursOf(pt),
      events: pt.events.map((e) => ({
        type: e.type,
        occurredAt: new Date(e.at),
        precision: e.precision,
      })),
      origin: pt.origin || null,
      platform: pt.platform || null,
      endless: game.endless,
      isEmulated: game.isEmulated,
      genres: game.genres,
      hltbMainHours: game.hltb.main,
      releaseYear: game.releaseYear,
    })),
  );

/** Las sesiones en la forma de los capítulos D-H (H2, F5). Sin las manuales. */
export const toDhSessions = (sessions: readonly SessionWithGame[]): DhSession[] =>
  sessions
    .filter((s) => !s.isManual)
    .map((s) => ({
      id: s.id,
      gameId: s.gameId,
      gameTitle: s.gameTitle,
      playthroughId: s.iterationId,
      startedAt: s.startedAt,
      durationSec: s.endedAt === null ? null : s.durationSec,
      deviceId: s.deviceId ?? '',
      deviceName: '',
      deviceKind: 'desktop',
      measured: true,
    }));

/** Los desbloqueos en la forma de los capítulos D-H (F5: «volviste ese año»). */
export const toDhAchievements = (insights: StatsInsights): DhAchievement[] => {
  const titles = new Map(insights.games.map((g) => [g.gameId, g.title]));
  return insights.achievements.flatMap((series) => {
    const gameTitle = titles.get(series.gameId) ?? '';
    const make = (at: number, index: number, dateReliable: boolean): DhAchievement => ({
      id: `${series.gameId}:${dateReliable ? 'r' : 'u'}${index}`,
      gameId: series.gameId,
      gameTitle,
      name: '',
      unlockedAt: new Date(at),
      dateReliable,
      globalPercent: null,
    });
    return [
      ...series.reliableAt.map((at, i) => make(at, i, true)),
      ...series.unreliableAt.map((at, i) => make(at, i, false)),
    ];
  });
};

// ── Desglose ───────────────────────────────────────────────────────────────

export type GameLookup = Map<string, StatsGameFacts>;

export const gameLookupOf = (insights: StatsInsights): GameLookup =>
  new Map(insights.games.map((g) => [g.gameId, g]));

/** El juego de cada partida (los ids de partida que devuelven F1 y A6). */
export const gameIdByPlaythrough = (insights: StatsInsights): Map<string, string> => {
  const out = new Map<string, string>();
  for (const game of insights.games) {
    for (const pt of game.playthroughs) out.set(pt.id, game.gameId);
    out.set(`${game.gameId}:purchases`, game.gameId);
  }
  return out;
};

/**
 * Filas del desglose para una lista de juegos, sin repetir y en el orden dado.
 * Los juegos que ya no están en el DTO se saltan.
 */
export const drilldownItemsOf = (
  games: GameLookup,
  entries: readonly {
    gameId: string;
    value?: string;
    detail?: string;
    key?: string;
    sessions?: DrilldownItem['sessions'];
  }[],
  sessions?: DrilldownItem['sessions'],
): DrilldownItem[] => {
  const seen = new Set<string>();
  const out: DrilldownItem[] = [];
  for (const entry of entries) {
    const key = entry.key ?? entry.gameId;
    if (seen.has(key)) continue;
    const game = games.get(entry.gameId);
    if (!game) continue;
    seen.add(key);
    out.push({
      key,
      gameId: game.gameId,
      title: game.title,
      coverUrl: game.coverUrl,
      value: entry.value,
      detail: entry.detail,
      sessions: entry.sessions ?? sessions,
    });
  }
  return out;
};

/** Divide un texto de plantilla `{clave}` en trozos para resaltar los valores. */
export const templateParts = (
  template: string,
  values: Readonly<Record<string, string>>,
): { text: string; emphasis: boolean }[] => {
  const parts: { text: string; emphasis: boolean }[] = [];
  const pattern = /\{(\w+)\}/g;
  let last = 0;
  for (let match = pattern.exec(template); match; match = pattern.exec(template)) {
    if (match.index > last)
      parts.push({ text: template.slice(last, match.index), emphasis: false });
    const value = values[match[1]];
    parts.push(
      value === undefined ? { text: match[0], emphasis: false } : { text: value, emphasis: true },
    );
    last = match.index + match[0].length;
  }
  if (last < template.length) parts.push({ text: template.slice(last), emphasis: false });
  return parts;
};
