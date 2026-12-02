import { and, asc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { countedManualHours } from '../../../../../shared/domain/hours';
import { deriveLibrary } from '../../../../../shared/domain/library';
import {
  STATS_FEATS_PER_YEAR,
  type StatsAchievementSeries,
  type StatsDatePrecision,
  type StatsDeviceFact,
  type StatsEmulatorFact,
  type StatsFeatCandidate,
  type StatsGameFacts,
  type StatsInsights,
  type StatsPlaythroughFact,
  type StatsSpendFact,
  type StatsStateEventType,
} from '../../../../../shared/domain/statsInsights';
import {
  achievementCatalogs,
  achievementUnlocks,
  devices,
  emulators,
  games,
  planEntries,
  playthroughs,
  sessions,
  spendEvents,
  stateEvents,
} from '../../schema';
import { alive } from '../../store';
import { achievementKey } from '../achievements/ids';
import type { CatalogItem } from '../achievements/catalog';
import { catalogContents } from '../achievements/catalogCache';
import { liveEmulator, liveSpendEvent, liveUnlock, ofLiveGame } from '../common/alive';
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
//      fiable más temprana, como `achievements/progress.ts`. Su rareza y
//      nombre, el tamaño de cada catálogo y los candidatos a hazaña del año
//      (E3) salen de los catálogos de los juegos con desbloqueos, por la misma
//      memoria por reloj de fila que la vitrina (`catalogCache.ts`): solo se
//      lee `id, syncUpdated` y el JSON se despliega una vez por cambio. De
//      paso, por origen, cuántos desbloqueos lista su propio catálogo
//      (`bySource`, para «los tienes todos» sin sumar fuentes).
// Más tres lecturas pequeñas: los dispositivos, las entradas del Plan con
// lápida (los juegos que pasaron por él) y las sesiones de emulador agrupadas
// por (emulador, dispositivo, juego, año).
//
// Frontera de privacidad: no se selecciona ninguna columna de notas ni de
// rutas. `gameViewRows` sí las trae (es la vista común), pero aquí solo se
// copian los campos del DTO.

const toNumber = (value: number | bigint | null | undefined): number =>
  value === null || value === undefined ? 0 : Number(value);
const toNullableNumber = (value: number | bigint | null | undefined): number | null =>
  value === null || value === undefined ? null : Number(value);

// El índice por apiName de un catálogo desplegado. La memoria de catálogos
// devuelve el MISMO array mientras la fila no cambie, así que el índice se
// guarda contra él y no se rehace en cada lectura (~40.000 logros).
const itemIndexes = new WeakMap<readonly CatalogItem[], Map<string, CatalogItem>>();
const itemIndexOf = (items: readonly CatalogItem[]): Map<string, CatalogItem> => {
  let index = itemIndexes.get(items);
  if (!index) {
    index = new Map(items.map((item) => [item.apiName, item]));
    itemIndexes.set(items, index);
  }
  return index;
};

export function getStatsInsights(ctx: QueryContext): StatsInsights {
  // 1. Juegos (biblioteca y Plan).
  const rows = gameViewRows(ctx);
  if (rows.length === 0) {
    return {
      generatedAt: ctx.now().getTime(),
      games: [],
      achievements: [],
      feats: [],
      devices: [],
      emulators: [],
    };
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
      // Tiempo con mando (§10.9), solo de las cerradas que lo midieron.
      controllerSeconds: sql<
        number | bigint
      >`coalesce(sum(case when ${sessions.endedAt} is not null and ${sessions.controllerSec} is not null then ${sessions.controllerSec} end), 0)`,
      controllerMeasuredSeconds: sql<
        number | bigint
      >`coalesce(sum(case when ${sessions.endedAt} is not null and ${sessions.controllerSec} is not null then ${sessions.durationSec} end), 0)`,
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
      source: achievementUnlocks.source,
      apiName: achievementUnlocks.apiName,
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

  // 6b. Los catálogos vivos de los juegos con desbloqueos (id `<gameId>:<source>`).
  const gamesWithUnlocks = new Set(unlocks.map((unlock) => unlock.gameId));
  const catalogRows =
    unlocks.length === 0
      ? []
      : ctx.db
          .select({
            id: achievementCatalogs.id,
            gameId: achievementCatalogs.gameId,
            syncUpdated: achievementCatalogs.syncUpdated,
          })
          .from(achievementCatalogs)
          .where(ofLiveGame(achievementCatalogs))
          .all()
          .filter((catalog) => gamesWithUnlocks.has(catalog.gameId));
  const unlockedCatalogs = new Set(unlocks.map((unlock) => `${unlock.gameId}:${unlock.source}`));
  const contents = catalogContents(
    ctx.db,
    catalogRows,
    new Set(catalogRows.filter((c) => unlockedCatalogs.has(c.id)).map((c) => c.id)),
  );

  // Los que pasaron por el Plan y salieron: su entrada conserva la lápida.
  const leftPlan = new Set(
    ctx.db
      .select({ gameId: planEntries.gameId })
      .from(planEntries)
      .where(isNotNull(planEntries.syncDeleted))
      .all()
      .map((row) => row.gameId),
  );

  // Las sesiones medidas y cerradas de cada emulador. El año, el de juego
  // (`shared/playDay`: el día va de 06:00 a 06:00): se pasa a la hora local y
  // se le restan 6 horas de RELOJ, así una noche de Nochevieja que pasa de
  // medianoche se queda en el año en que empezó, como en las tarjetas.
  const emulatorRows = ctx.db
    .select({ id: emulators.id, name: emulators.name })
    .from(emulators)
    .where(liveEmulator())
    .orderBy(asc(emulators.syncCreated), asc(emulators.id))
    .all();
  const yearOfStart = sql<string>`strftime('%Y', ${sessions.startedAt} / 1000, 'unixepoch', 'localtime', '-6 hours')`;
  const emulatorGroups =
    emulatorRows.length === 0
      ? []
      : ctx.db
          .select({
            emulatorId: sessions.emulatorId,
            deviceId: sessions.deviceId,
            gameId: playthroughs.gameId,
            year: yearOfStart,
            count: sql<number | bigint>`count(*)`,
            seconds: sql<number | bigint>`coalesce(sum(${sessions.durationSec}), 0)`,
          })
          .from(sessions)
          .leftJoin(
            playthroughs,
            and(eq(playthroughs.id, sessions.playthroughId), isNull(playthroughs.syncDeleted)),
          )
          .where(
            and(
              alive(sessions),
              isNotNull(sessions.emulatorId),
              isNotNull(sessions.endedAt),
              eq(sessions.source, 'measured'),
            ),
          )
          .groupBy(sessions.emulatorId, sessions.deviceId, playthroughs.gameId, yearOfStart)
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
    let controllerSeconds = 0;
    let controllerMeasuredSeconds = 0;
    const byDevice: Record<string, number> = {};
    for (const group of groupsByPlaythrough.get(iteration.id) ?? []) {
      const seconds = toNumber(group.seconds);
      if (group.source !== 'measured') {
        importedSeconds += seconds;
        continue;
      }
      measuredSeconds += seconds;
      measuredSessions += toNumber(group.count);
      controllerSeconds += toNumber(group.controllerSeconds);
      controllerMeasuredSeconds += toNumber(group.controllerMeasuredSeconds);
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
      // Un negativo de datos viejos cuenta 0, como en todas las sumas (V14-2).
      manualHours: countedManualHours(iteration.manualTotalPlayed),
      firstMeasuredAt,
      lastMeasuredAt,
      controllerSeconds,
      controllerMeasuredSeconds,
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
      fromPlan: row.planId === null && (row.promotedAt !== null || leftPlan.has(game.id)),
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

  // Tamaño de los catálogos por juego y cada logro del catálogo por apiName.
  const catalogTotalByGame = new Map<string, number>();
  const itemsByCatalog = new Map<string, Map<string, CatalogItem>>();
  const totalByCatalog = new Map<string, number>();
  for (const catalog of catalogRows) {
    const content = contents.get(catalog.id);
    if (!content) continue;
    totalByCatalog.set(catalog.id, content.total);
    catalogTotalByGame.set(
      catalog.gameId,
      (catalogTotalByGame.get(catalog.gameId) ?? 0) + content.total,
    );
    if (content.items) itemsByCatalog.set(catalog.id, itemIndexOf(content.items));
  }

  // Las series por juego (fecha y rareza en paralelo) y, de paso, los
  // candidatos a hazaña de cada año: una lista corta, ordenada al insertar.
  type Dated = [at: number, percent: number | null];
  type SeriesDraft = {
    reliable: Dated[];
    unreliable: Dated[];
    inSession: number;
    // Por origen (`<gameId>:<source>`, el id de su catálogo): los desbloqueos
    // que ese catálogo lista, o todos si no está desplegado.
    bySource: Map<string, { source: string; unlocked: number }>;
  };
  const seriesByGame = new Map<string, SeriesDraft>();
  const featsByYear = new Map<number, StatsFeatCandidate[]>();
  for (const unlock of unlocks) {
    const series: SeriesDraft = seriesByGame.get(unlock.gameId) ?? {
      reliable: [],
      unreliable: [],
      inSession: 0,
      bySource: new Map(),
    };
    const at = toNumber(unlock.unlockedAt);
    const reliable = toNumber(unlock.reliable) === 1;
    const catalogId = `${unlock.gameId}:${unlock.source}`;
    const catalogItems = itemsByCatalog.get(catalogId);
    const item = catalogItems?.get(unlock.apiName);
    const ofSource = series.bySource.get(catalogId) ?? { source: unlock.source, unlocked: 0 };
    if (!catalogItems || item) ofSource.unlocked += 1;
    series.bySource.set(catalogId, ofSource);
    const percent = item?.globalPercent ?? null;
    const rounded = percent === null ? null : Math.round(percent * 100) / 100;
    if (reliable) series.reliable.push([at, rounded]);
    else series.unreliable.push([at, rounded]);
    if (toNumber(unlock.inSession) === 1) series.inSession += 1;
    seriesByGame.set(unlock.gameId, series);

    if (!reliable || !item || percent === null) continue;
    const year = new Date(at).getFullYear();
    const list = featsByYear.get(year) ?? [];
    const worst = list[list.length - 1];
    if (
      worst &&
      list.length >= STATS_FEATS_PER_YEAR &&
      (percent > worst.globalPercent || (percent === worst.globalPercent && at >= worst.at))
    )
      continue;
    list.push({
      year,
      achievementId: achievementKey(unlock.gameId, unlock.source, unlock.apiName),
      gameId: unlock.gameId,
      name: item.displayName,
      globalPercent: percent,
      at,
    });
    list.sort((a, b) => a.globalPercent - b.globalPercent || a.at - b.at);
    if (list.length > STATS_FEATS_PER_YEAR) list.pop();
    featsByYear.set(year, list);
  }
  const feats = [...featsByYear.keys()]
    .sort((a, b) => a - b)
    .flatMap((year) => featsByYear.get(year) ?? []);
  const byDate = (a: Dated, b: Dated): number => a[0] - b[0];
  const achievements = [...seriesByGame.entries()]
    .map(([gameId, series]): StatsAchievementSeries => {
      const reliable = series.reliable.sort(byDate);
      const unreliable = series.unreliable.sort(byDate);
      return {
        gameId,
        reliableAt: reliable.map(([at]) => at),
        unreliableAt: unreliable.map(([at]) => at),
        reliablePercent: reliable.map(([, percent]) => percent),
        unreliablePercent: unreliable.map(([, percent]) => percent),
        inSession: series.inSession,
        catalogTotal: catalogTotalByGame.get(gameId) || null,
        bySource: [...series.bySource.entries()]
          .map(([catalogId, entry]) => ({ ...entry, total: totalByCatalog.get(catalogId) ?? null }))
          .sort((a, b) => (a.source < b.source ? -1 : a.source > b.source ? 1 : 0)),
      };
    })
    .sort((a, b) => (a.gameId < b.gameId ? -1 : a.gameId > b.gameId ? 1 : 0));

  // Emuladores: uso por (año, dispositivo) y los juegos vivos asignados.
  const liveGames = new Set(rows.map((row) => row.id));
  const usageByEmulator = new Map<string, Map<string, StatsEmulatorFact['usage'][number]>>();
  const gamesByEmulator = new Map<string, Set<string>>();
  for (const group of emulatorGroups) {
    if (group.emulatorId === null) continue;
    const year = Number(group.year);
    const key = `${year}:${group.deviceId}`;
    const usage = usageByEmulator.get(group.emulatorId) ?? new Map();
    const entry = usage.get(key) ?? { year, deviceId: group.deviceId, sessions: 0, seconds: 0 };
    entry.sessions += toNumber(group.count);
    entry.seconds += toNumber(group.seconds);
    usage.set(key, entry);
    usageByEmulator.set(group.emulatorId, usage);
    if (group.gameId !== null && liveGames.has(group.gameId)) {
      const set = gamesByEmulator.get(group.emulatorId) ?? new Set<string>();
      set.add(group.gameId);
      gamesByEmulator.set(group.emulatorId, set);
    }
  }
  const emulatorFacts = emulatorRows.map((emulator): StatsEmulatorFact => ({
    id: emulator.id,
    name: emulator.name,
    usage: [...(usageByEmulator.get(emulator.id)?.values() ?? [])].sort(
      (a, b) => a.year - b.year || (a.deviceId < b.deviceId ? -1 : 1),
    ),
    gameIds: [...(gamesByEmulator.get(emulator.id) ?? [])].sort(),
  }));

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
    feats,
    devices: deviceFacts,
    emulators: emulatorFacts,
  };
}
