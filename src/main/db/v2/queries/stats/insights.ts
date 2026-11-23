import { and, asc, eq, sql } from 'drizzle-orm';
import { deriveLibrary } from '../../../../../shared/domain/library';
import type {
  StatsAchievementSeries,
  StatsDatePrecision,
  StatsDeviceFact,
  StatsGameFacts,
  StatsInsights,
  StatsPlaythroughFact,
  StatsSpendFact,
  StatsStateEventType,
} from '../../../../../shared/domain/statsInsights';
import {
  achievementUnlocks,
  devices,
  games,
  playthroughs,
  sessions,
  spendEvents,
  stateEvents,
} from '../../schema';
import { alive } from '../../store';
import { liveSpendEvent, liveUnlock } from '../common/alive';
import type { QueryContext } from '../common/context';
import { gameViewRows, toGameRow } from '../common/gameView';
import { playthroughSessionTotals } from '../library/playthroughTotals';

// LOS HECHOS COMPARTIDOS DE STATS (`stats:getInsights`, solo lectura).
//
// El DTO y sus reglas están en `shared/domain/statsInsights.ts`; esto solo
// trae las filas, en SEIS lecturas que crecen con los juegos y las partidas,
// nunca con las sesiones (las sesiones llegan ya agregadas por partida,
// dispositivo y origen):
//
//   1. Los juegos vivos, de la biblioteca y del Plan, con la vista común
//      (valores efectivos de géneros, desarrollador y portada).
//   2. Una fila por partida viva con sus sesiones agregadas (la misma
//      definición que la biblioteca, `playthroughSessionTotals`), para que
//      `deriveLibrary` dé el mismo estado y las mismas horas que Library.
//   3. Las sesiones vivas agregadas por (partida, dispositivo, origen): lo
//      medido y lo importado, separados.
//   4. El log de estados vivo, entero.
//   5. Los gastos vivos.
//   6. Los desbloqueos, fundidos por (juego, fuente, logro) con la fecha
//      fiable más temprana, como `achievements/progress.ts`.
// Más los dispositivos (una lectura pequeña).
//
// Frontera de privacidad: no se selecciona ninguna columna de notas ni de
// rutas. `gameViewRows` sí las trae (es la vista común), pero aquí solo se
// copian los campos del DTO.

const toNumber = (value: number | bigint | null | undefined): number =>
  value === null || value === undefined ? 0 : Number(value);
const toNullableNumber = (value: number | bigint | null | undefined): number | null =>
  value === null || value === undefined ? null : Number(value);

export function getStatsInsights(ctx: QueryContext): StatsInsights {
  // 1. Juegos (biblioteca y Plan).
  const rows = gameViewRows(ctx);
  if (rows.length === 0) {
    return { generatedAt: ctx.now().getTime(), games: [], achievements: [], devices: [] };
  }

  // 2. Partidas con sus sesiones agregadas (para deriveLibrary).
  const iterations = ctx.db
    .select({
      id: playthroughs.id,
      gameId: playthroughs.gameId,
      origin: playthroughs.origin,
      playedPlatform: playthroughs.playedPlatform,
      format: playthroughs.format,
      rating: playthroughs.rating,
      manualTotalPlayed: playthroughs.manualHours,
      syncCreated: playthroughs.syncCreated,
      ...playthroughSessionTotals,
    })
    .from(playthroughs)
    .innerJoin(games, and(eq(games.id, playthroughs.gameId), alive(games)))
    .leftJoin(sessions, and(eq(sessions.playthroughId, playthroughs.id), alive(sessions)))
    .where(alive(playthroughs))
    .groupBy(playthroughs.id)
    .orderBy(asc(playthroughs.syncCreated), asc(playthroughs.id))
    .all();

  // 3. Sesiones por partida, dispositivo y origen. Solo cerradas suman
  //    segundos; el recuento incluye las abiertas.
  const sessionGroups = ctx.db
    .select({
      playthroughId: sessions.playthroughId,
      deviceId: sessions.deviceId,
      source: sessions.source,
      count: sql<number | bigint>`count(*)`,
      seconds: sql<
        number | bigint
      >`coalesce(sum(case when ${sessions.endedAt} is not null then ${sessions.durationSec} end), 0)`,
      firstAt: sql<number | bigint | null>`min(${sessions.startedAt})`,
      lastAt: sql<number | bigint | null>`max(${sessions.startedAt})`,
    })
    .from(sessions)
    .innerJoin(playthroughs, and(eq(playthroughs.id, sessions.playthroughId), alive(playthroughs)))
    .innerJoin(games, and(eq(games.id, playthroughs.gameId), alive(games)))
    .where(alive(sessions))
    .groupBy(sessions.playthroughId, sessions.deviceId, sessions.source)
    .all();

  // 4. El log de estados (vivo con su partida y su juego).
  const events = ctx.db
    .select({
      id: stateEvents.id,
      gameId: playthroughs.gameId,
      iterationId: stateEvents.playthroughId,
      type: stateEvents.type,
      occurredAt: stateEvents.occurredAt,
      datePrecision: stateEvents.datePrecision,
      syncCreated: stateEvents.syncCreated,
    })
    .from(stateEvents)
    .innerJoin(
      playthroughs,
      and(eq(playthroughs.id, stateEvents.playthroughId), alive(playthroughs)),
    )
    .innerJoin(games, and(eq(games.id, playthroughs.gameId), alive(games)))
    .where(alive(stateEvents))
    .orderBy(asc(stateEvents.occurredAt), asc(stateEvents.syncCreated), asc(stateEvents.id))
    .all();

  // 5. Gastos.
  const spend = ctx.db
    .select({
      gameId: spendEvents.gameId,
      playthroughId: spendEvents.playthroughId,
      type: spendEvents.type,
      amount: spendEvents.amount,
      currency: spendEvents.currency,
      occurredAt: spendEvents.occurredAt,
      datePrecision: spendEvents.datePrecision,
    })
    .from(spendEvents)
    .where(liveSpendEvent())
    .orderBy(asc(spendEvents.occurredAt), asc(spendEvents.syncCreated), asc(spendEvents.id))
    .all();

  // 6. Desbloqueos fundidos por logro: la fecha fiable más temprana si la hay.
  const unlocks = ctx.db
    .select({
      gameId: achievementUnlocks.gameId,
      unlockedAt: sql<
        number | bigint
      >`coalesce(min(case when ${achievementUnlocks.dateReliable} then ${achievementUnlocks.unlockedAt} end), min(${achievementUnlocks.unlockedAt}))`,
      reliable: sql<
        number | bigint
      >`max(case when ${achievementUnlocks.dateReliable} then 1 else 0 end)`,
      inSession: sql<
        number | bigint
      >`max(case when ${achievementUnlocks.sessionId} is not null then 1 else 0 end)`,
    })
    .from(achievementUnlocks)
    .where(liveUnlock())
    .groupBy(achievementUnlocks.gameId, achievementUnlocks.source, achievementUnlocks.apiName)
    .all();

  const deviceRows = ctx.db
    .select({ id: devices.id, name: devices.name, kind: devices.kind })
    .from(devices)
    .where(alive(devices))
    .orderBy(asc(devices.syncCreated), asc(devices.id))
    .all();

  // ── Montaje ──────────────────────────────────────────────────────────
  const summaries = deriveLibrary({
    games: rows,
    iterations,
    stateEvents: events,
    liveSessions: [],
    paperwork: 'datePrecision',
  });

  const groupsByPlaythrough = new Map<string, typeof sessionGroups>();
  const deviceTotals = new Map<string, { sessions: number; seconds: number }>();
  for (const group of sessionGroups) {
    if (group.playthroughId === null) continue;
    const list = groupsByPlaythrough.get(group.playthroughId) ?? [];
    list.push(group);
    groupsByPlaythrough.set(group.playthroughId, list);
    if (group.source === 'measured') {
      const total = deviceTotals.get(group.deviceId) ?? { sessions: 0, seconds: 0 };
      total.sessions += toNumber(group.count);
      total.seconds += toNumber(group.seconds);
      deviceTotals.set(group.deviceId, total);
    }
  }

  const eventsByPlaythrough = new Map<string, StatsPlaythroughFact['events']>();
  for (const event of events) {
    const list = eventsByPlaythrough.get(event.iterationId) ?? [];
    list.push({
      type: event.type as StatsStateEventType,
      at: event.occurredAt.getTime(),
      precision: event.datePrecision as StatsDatePrecision,
    });
    eventsByPlaythrough.set(event.iterationId, list);
  }

  const playthroughsByGame = new Map<string, StatsPlaythroughFact[]>();
  for (const iteration of iterations) {
    let measuredSeconds = 0;
    let measuredSessions = 0;
    let importedSeconds = 0;
    let firstMeasuredAt: number | null = null;
    let lastMeasuredAt: number | null = null;
    const byDevice: Record<string, number> = {};
    for (const group of groupsByPlaythrough.get(iteration.id) ?? []) {
      const seconds = toNumber(group.seconds);
      if (group.source !== 'measured') {
        importedSeconds += seconds;
        continue;
      }
      measuredSeconds += seconds;
      measuredSessions += toNumber(group.count);
      if (seconds > 0) byDevice[group.deviceId] = (byDevice[group.deviceId] ?? 0) + seconds;
      const first = toNullableNumber(group.firstAt);
      const last = toNullableNumber(group.lastAt);
      if (first !== null && (firstMeasuredAt === null || first < firstMeasuredAt))
        firstMeasuredAt = first;
      if (last !== null && (lastMeasuredAt === null || last > lastMeasuredAt))
        lastMeasuredAt = last;
    }
    const fact: StatsPlaythroughFact = {
      id: iteration.id,
      origin: iteration.origin,
      platform: iteration.playedPlatform,
      format: iteration.format,
      rating: iteration.rating,
      measuredSeconds,
      measuredSecondsByDevice: byDevice,
      measuredSessions,
      importedSeconds,
      manualHours: iteration.manualTotalPlayed ?? 0,
      firstMeasuredAt,
      lastMeasuredAt,
      events: eventsByPlaythrough.get(iteration.id) ?? [],
    };
    const list = playthroughsByGame.get(iteration.gameId) ?? [];
    list.push(fact);
    playthroughsByGame.set(iteration.gameId, list);
  }

  const spendByGame = new Map<string, StatsSpendFact[]>();
  for (const event of spend) {
    const list = spendByGame.get(event.gameId) ?? [];
    list.push({
      amount: event.amount,
      currency: event.currency,
      at: event.occurredAt.getTime(),
      precision: event.datePrecision,
      type: event.type,
      playthroughId: event.playthroughId,
    });
    spendByGame.set(event.gameId, list);
  }

  const gameFacts = rows.map((row): StatsGameFacts => {
    const game = toGameRow(row);
    const summary = summaries.get(game.id);
    return {
      gameId: game.id,
      title: game.title,
      coverUrl: game.coverUrl,
      planned: row.planId !== null,
      upNext: row.planPinnedAt !== null,
      genres: game.genres ?? [],
      steamTags: game.steamTags ?? [],
      developer: game.developer,
      publisher: game.publisher,
      collections: game.igdbCollections ?? [],
      releaseYear: game.releaseYear,
      releaseDate: game.releaseDate?.getTime() ?? null,
      releaseDatePrecision: game.releaseDatePrecision,
      hltb: {
        main: game.hltbMain,
        mainExtras: game.hltbMainExtras,
        completionist: game.hltbCompletionist,
      },
      ratings: {
        critics: game.ratingCritics,
        criticsCount: game.ratingCriticsCount,
        users: game.ratingUsers,
        usersCount: game.ratingUsersCount,
        steamPositive: game.steamPositive,
        steamNegative: game.steamNegative,
      },
      endless: game.endless,
      isEmulated: game.isEmulated,
      currentState: (summary?.currentState ?? null) as StatsStateEventType | null,
      totalHours: summary?.totalHours ?? 0,
      playthroughs: playthroughsByGame.get(game.id) ?? [],
      spend: spendByGame.get(game.id) ?? [],
    };
  });

  const seriesByGame = new Map<string, StatsAchievementSeries>();
  for (const unlock of unlocks) {
    const series = seriesByGame.get(unlock.gameId) ?? {
      gameId: unlock.gameId,
      reliableAt: [],
      unreliableAt: [],
      inSession: 0,
    };
    const at = toNumber(unlock.unlockedAt);
    if (toNumber(unlock.reliable) === 1) series.reliableAt.push(at);
    else series.unreliableAt.push(at);
    if (toNumber(unlock.inSession) === 1) series.inSession += 1;
    seriesByGame.set(unlock.gameId, series);
  }
  const achievements = [...seriesByGame.values()]
    .map((series) => ({
      ...series,
      reliableAt: series.reliableAt.sort((a, b) => a - b),
      unreliableAt: series.unreliableAt.sort((a, b) => a - b),
    }))
    .sort((a, b) => (a.gameId < b.gameId ? -1 : a.gameId > b.gameId ? 1 : 0));

  const deviceFacts = deviceRows.map((device): StatsDeviceFact => ({
    id: device.id,
    name: device.name,
    kind: device.kind,
    isThisDevice: device.id === ctx.deviceId,
    measuredSessions: deviceTotals.get(device.id)?.sessions ?? 0,
    measuredSeconds: deviceTotals.get(device.id)?.seconds ?? 0,
  }));

  return {
    generatedAt: ctx.now().getTime(),
    games: gameFacts,
    achievements,
    devices: deviceFacts,
  };
}
