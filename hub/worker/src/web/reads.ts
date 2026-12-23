// Lecturas: biblioteca, plan, ficha, logros, curiosidades, sesiones y estadísticas (§13.2).
//
// Cada ruta llama a una consulta del ESCRITORIO (`src/main/db/v2/queries`) a
// través de `service.queries().read(...)` y solo TRANSFORMA su resultado al
// tipo de la API (`src/shared/api/v2/reads.ts`): fechas a ms y fuera todo lo
// que sea de un PC (F-31). Los campos se copian UNO A UNO (lista blanca): si
// una consulta gana una ruta local mañana, no llega a la PWA. Aquí no hay SQL
// ni reglas de dominio (F-26).
//
// Caché (§9.7): el resultado de cada lectura se guarda con la secuencia del
// inquilino y se devuelve mientras no cambie (`readCache.ts`).

import { getGameAchievements } from '../../../../src/main/db/v2/queries/achievements';
import {
  getGameById,
  getGames,
  getInstalledOn,
  getPlannedGameExtras,
  getPlannedGames,
  getStatsSummary,
} from '../../../../src/main/db/v2/queries/library';
import { getGameCuriosities } from '../../../../src/main/db/v2/queries/loop';
import { getAllStateEvents } from '../../../../src/main/db/v2/queries/playthroughs';
import { handLoggedHoursOnDays } from '../../../../src/shared/domain/hours';
import { getDevices } from '../../../../src/main/db/v2/queries/devices';
import {
  countAllSessions,
  getAllSessions,
  getLiveSignals,
  getSessionSpans,
  isGameAlive,
  type LiveSignal,
} from '../../../../src/main/db/v2/queries/sessions';
import { deviceNameFor, hasSeveralDevices } from '../../../../src/shared/devices';
import { groupPageByDate, totalsByGroup } from '../../../../src/shared/sessionGroups';
import {
  SESSIONS_PAGE_DEFAULT,
  SESSIONS_PAGE_MAX,
  type GameAchievements,
  type GameDetail,
  type GameSession,
  type IterationDetail,
  type LibraryGame,
  type PlannedGame,
  type SessionPage,
  type SessionWithGame,
  type StatsSummary,
} from '../../../../src/shared/api/v2/reads';
import type { Session } from '../../../../src/shared/dto';
import type {
  GameAchievements as DesktopAchievements,
  GameDetail as DesktopGameDetail,
  GameListItem,
  PlannedGameExtras,
  PlannedGameListItem,
  SessionWithGame as DesktopSession,
} from '../../../../src/shared/types';
import { playDayMsOf, playYearIn, wallClockIn } from '../../../../src/shared/playDay';
import type { QueryContext } from '../../../../src/main/db/v2/queries/common/context';
import type { SyncErrorBody } from '../../../../src/shared/sync/protocol';
import { ok, type Outcome } from '../outcome';
import type { TenantService } from '../tenantService';
import { ReadCache } from './readCache';
import type { WebRoute } from './types';

// ---------- Errores ----------

const fail = (error: SyncErrorBody['error'], message: string): Outcome<never> => ({
  ok: false,
  error: { error, message },
});
const GAME_MISSING = "That game isn't in your library.";
const UNKNOWN_TIME_ZONE = 'tz is not a known time zone.';

/** `message`: la frase en inglés que puede llegar a la pantalla (SYN-H7). */
const notFound = (message: string): Outcome<never> => fail('not_found', message);

// ---------- Caché por inquilino ----------

// Una por `TenantService` (= por Durable Object), sin tocar su clase.
const caches = new WeakMap<TenantService, ReadCache>();

/** Lo guardado: el valor y la secuencia (latidos incluidos) hasta la que está al día. */
interface Cached<T> {
  readonly at: number;
  readonly value: T;
}

/** La última señal (ms) de una sesión abierta, o `undefined` si ya no está. */
type SignalOf = (
  gameId: string,
  deviceId: string | null,
  since: number,
) => number | null | undefined;

/** Pone al día la última señal de un valor guardado. No lee nada si no hay nada en marcha. */
type Refresh<T> = (value: T, signalOf: SignalOf) => T;

/** Las señales se leen la primera vez que alguien pregunta por una. */
function lazySignals(load: () => LiveSignal[]): SignalOf {
  let signals: LiveSignal[] | null = null;
  return (gameId, deviceId, since) => {
    signals ??= load();
    const found = signals.find(
      (signal) =>
        signal.gameId === gameId &&
        signal.deviceId === deviceId &&
        signal.startedAt.getTime() === since,
    );
    return found && msOrNull(found.lastSeenAt);
  };
}

/**
 * `key` con la caché: si desde que se calculó no ha cambiado nada, se devuelve
 * tal cual (cero filas leídas salvo la de `tenant_meta`); si solo ha habido
 * latidos, se le pone al día la última señal con `refresh`. `compute` devuelve
 * `null` si no existe (no se guarda).
 */
function cached<T>(
  service: TenantService,
  key: string,
  compute: () => T | null,
  signals: () => LiveSignal[],
  refresh?: Refresh<T>,
): T | null {
  let cache = caches.get(service);
  if (!cache) caches.set(service, (cache = new ReadCache()));
  const seq = service.hub.currentSeq();
  const content = service.hub.contentSeq(seq);
  const hit = cache.get(content, key) as Cached<T> | undefined;
  if (hit && (hit.at === seq || !refresh)) return hit.value;
  const value = hit && refresh ? refresh(hit.value, lazySignals(signals)) : compute();
  if (value !== null) cache.set(content, key, { at: seq, value } satisfies Cached<T>);
  return value;
}

function cachedRead<T>(
  service: TenantService,
  key: string,
  compute: () => T | null,
  missing: string,
  refresh?: Refresh<T>,
): Outcome<T> {
  const signals = (): LiveSignal[] => service.queries().read(getLiveSignals);
  const value = cached(service, key, compute, signals, refresh);
  return value === null ? notFound(missing) : ok(value);
}

/** `liveLastSeenAt` al día en algo que lleva los campos `live…` de la API. */
function refreshLive<
  T extends {
    readonly id: string;
    readonly liveSince: number | null;
    readonly liveDeviceId?: string | null;
    readonly liveLastSeenAt?: number | null;
  },
>(game: T, signalOf: SignalOf): T {
  if (game.liveSince === null) return game;
  const signal = signalOf(game.id, game.liveDeviceId ?? null, game.liveSince);
  return signal === undefined ? game : { ...game, liveLastSeenAt: signal };
}

/**
 * La biblioteca del escritorio, compartida por `/library`, `/sessions` y
 * `/stats/summary`: es su parte más cara y la portada pide dos a la vez. Va
 * dentro de un `read`, así que usa su `ctx`.
 */
function sharedGames(service: TenantService, ctx: QueryContext): GameListItem<string>[] {
  const games = cached(
    service,
    'shared:games',
    () => getGames(ctx),
    () => getLiveSignals(ctx),
    (list, signalOf) =>
      list.map((game) => {
        if (game.liveSince === null) return game;
        const signal = signalOf(game.id, game.liveDeviceId ?? null, game.liveSince.getTime());
        if (signal === undefined) return game;
        return { ...game, liveLastSeenAt: signal === null ? null : new Date(signal) };
      }),
  );
  return games ?? [];
}

/** Las horas apuntadas a mano con su día: iguales para todas las páginas de sesiones. */
function sharedHandLogged(
  service: TenantService,
  ctx: QueryContext,
): ReturnType<typeof handLoggedHoursOnDays> {
  const placed = cached(
    service,
    'shared:hand-logged',
    () => handLoggedHoursOnDays(sharedGames(service, ctx), getAllStateEvents(ctx)),
    () => [],
  );
  return placed ?? [];
}

// ---------- Transformaciones (consulta del escritorio -> tipo de la API) ----------

const ms = (date: Date): number => date.getTime();
const msOrNull = (date: Date | null): number | null => (date === null ? null : date.getTime());

function toLibraryGame(
  game: GameListItem<string>,
  nameOf: (deviceId: string) => string,
): LibraryGame {
  return {
    id: game.id,
    title: game.title,
    coverUrl: game.coverUrl,
    releaseYear: game.releaseYear,
    totalHours: game.totalHours,
    sessionCount: game.sessionCount,
    currentState: game.currentState,
    lastPlayedAt: msOrNull(game.lastPlayedAt),
    isLive: game.isLive,
    liveSince: msOrNull(game.liveSince),
    liveDeviceId: game.liveDeviceId ?? null,
    // SYN-H10 (additive): the web tells a fresh session from a silent one.
    liveDeviceName: game.liveDeviceId ? nameOf(game.liveDeviceId) : null,
    liveLastSeenAt: msOrNull(game.liveLastSeenAt ?? null),
  };
}

function toPlannedGame(
  game: PlannedGameListItem<string>,
  extras: PlannedGameExtras<string> | undefined,
): PlannedGame {
  return {
    id: game.id,
    title: game.title,
    coverUrl: game.coverUrl,
    releaseYear: game.releaseYear,
    releaseDate: msOrNull(extras?.releaseDate ?? null),
    releaseDatePrecision: extras?.releaseDatePrecision ?? null,
    genres: game.genres,
    hltbMain: game.hltbMain,
    endless: game.endless,
    // En la lista del Plan `addedAt` ya es "desde cuándo espera" (planWaitingSince).
    addedAt: ms(game.addedAt),
    pinnedAt: msOrNull(game.planPinnedAt),
    planNote: extras?.planNote ?? null,
    ratingCritics: extras?.ratingCritics ?? null,
    ratingCriticsCount: extras?.ratingCriticsCount ?? null,
    ratingUsers: extras?.ratingUsers ?? null,
    ratingUsersCount: extras?.ratingUsersCount ?? null,
    steamPositive: extras?.steamPositive ?? null,
    steamNegative: extras?.steamNegative ?? null,
  };
}

function toGameSession(session: Session<string>): GameSession {
  return {
    id: session.id,
    iterationId: session.iterationId,
    emulatorId: session.emulatorId,
    isManual: session.isManual,
    startedAt: ms(session.startedAt),
    endedAt: msOrNull(session.endedAt),
    durationSec: session.durationSec,
    datePrecision: session.datePrecision,
    note: session.note,
    deviceId: session.deviceId,
    startedBy: session.startedBy,
  };
}

function toIteration(iteration: DesktopGameDetail<string>['iterations'][number]): IterationDetail {
  const edge = (event: typeof iteration.startEvent): IterationDetail['startEvent'] =>
    event === null
      ? null
      : { id: event.id, occurredAt: ms(event.occurredAt), datePrecision: event.datePrecision };
  return {
    id: iteration.id,
    label: iteration.label,
    playedPlatform: iteration.playedPlatform,
    origin: iteration.origin,
    format: iteration.format,
    manualTotalPlayed: iteration.manualTotalPlayed,
    rating: iteration.rating,
    extraContent: iteration.extraContent,
    hours: iteration.hours,
    startedAt: msOrNull(iteration.startedAt),
    endedAt: msOrNull(iteration.endedAt),
    startEvent: edge(iteration.startEvent),
    endEvent: edge(iteration.endEvent),
    startedBySession: iteration.startedBySession,
    currentState: iteration.currentState,
    sessions: iteration.sessions.map(toGameSession),
    spend: iteration.spend,
    spentBy: [...iteration.spentBy],
  };
}

function toGameDetail(
  game: DesktopGameDetail<string>,
  installedOn: GameDetail['installedOn'],
  nameOf: (deviceId: string) => string,
): GameDetail {
  // La sesión abierta más reciente de cualquier playthrough.
  let liveSince: number | null = null;
  let liveSession: Session<string> | null = null;
  for (const iteration of game.iterations) {
    for (const session of iteration.sessions) {
      if (session.endedAt !== null) continue;
      const startedAt = ms(session.startedAt);
      if (liveSince === null || startedAt > liveSince) {
        liveSince = startedAt;
        liveSession = session;
      }
    }
  }
  return {
    id: game.id,
    title: game.title,
    coverUrl: game.coverUrl,
    heroUrl: game.heroUrl,
    igdbId: game.igdbId,
    steamAppId: game.steamAppId,
    releaseYear: game.releaseYear,
    releaseDate: msOrNull(game.releaseDate),
    releaseDatePrecision: game.releaseDatePrecision,
    genres: game.genres,
    officialPlatforms: game.officialPlatforms,
    developer: game.developer,
    publisher: game.publisher,
    summary: game.summary,
    igdbCollections: game.igdbCollections,
    isEmulated: game.isEmulated,
    endless: game.endless,
    planned: game.planned,
    addedAt: ms(game.addedAt),
    planPinnedAt: msOrNull(game.planPinnedAt),
    planHistory: game.planHistory
      ? {
          plannedAt: ms(game.planHistory.plannedAt),
          note: game.planHistory.note,
          leftAt: msOrNull(game.planHistory.leftAt),
        }
      : null,
    notes: game.notes,
    installedOn,
    hltbMain: game.hltbMain,
    hltbMainExtras: game.hltbMainExtras,
    hltbCompletionist: game.hltbCompletionist,
    ratingCritics: game.ratingCritics,
    ratingCriticsCount: game.ratingCriticsCount,
    ratingUsers: game.ratingUsers,
    ratingUsersCount: game.ratingUsersCount,
    steamTags: game.steamTags,
    steamPositive: game.steamPositive,
    steamNegative: game.steamNegative,
    totalHours: game.totalHours,
    currentState: game.currentState,
    isLive: game.isLive,
    liveSince,
    // SYN-H10 (additive): whose open session it is and when it last spoke.
    liveDeviceId: liveSession?.deviceId ?? null,
    liveDeviceName: liveSession ? nameOf(liveSession.deviceId) : null,
    liveLastSeenAt: msOrNull(liveSession?.lastHeartbeatAt ?? null),
    totalSpend: game.totalSpend,
    costPerHour: game.costPerHour,
    // P2-H5: per currency (additive: an older web ignores them).
    spentBy: [...game.spentBy],
    costPerHourBy: game.costPerHourBy ? [...game.costPerHourBy] : null,
    iterations: game.iterations.map(toIteration),
    stateHistory: game.stateHistory.map((event) => ({
      id: event.id,
      iterationId: event.iterationId,
      type: event.type,
      occurredAt: ms(event.occurredAt),
      datePrecision: event.datePrecision,
      note: event.note,
    })),
    spendHistory: game.spendHistory.map((event) => ({
      id: event.id,
      type: event.type,
      amount: event.amount,
      ...(event.currency ? { currency: event.currency } : {}),
      occurredAt: ms(event.occurredAt),
      datePrecision: event.datePrecision,
      note: event.note,
    })),
  };
}

function toAchievements(result: DesktopAchievements<string>): GameAchievements {
  return {
    gameId: result.gameId,
    steamAppId: result.steamAppId,
    syncedAt: msOrNull(result.syncedAt),
    unlocksSyncedAt: msOrNull(result.unlocksSyncedAt),
    entries: result.entries.map((entry) => ({
      id: entry.id,
      apiName: entry.apiName,
      displayName: entry.displayName,
      description: entry.description,
      iconUrl: entry.iconUrl,
      iconGrayUrl: entry.iconGrayUrl,
      hidden: entry.hidden,
      globalPercent: entry.globalPercent,
      unlockedAt: msOrNull(entry.unlockedAt),
      dateReliable: entry.dateReliable,
      sources: entry.sources,
    })),
    completion: result.completion.map((item) => ({
      source: item.source,
      total: item.total,
      unlocked: item.unlocked,
      complete: item.complete,
      known: item.known,
      completedAt: msOrNull(item.completedAt),
    })),
  };
}

function toSessionWithGame(session: DesktopSession<string>, deviceName: string): SessionWithGame {
  return {
    deviceName,
    id: session.id,
    iterationId: session.iterationId,
    gameId: session.gameId,
    gameTitle: session.gameTitle,
    coverUrl: session.coverUrl,
    isManual: session.isManual,
    startedAt: ms(session.startedAt),
    endedAt: msOrNull(session.endedAt),
    durationSec: session.durationSec,
    datePrecision: session.datePrecision,
    note: session.note,
    deviceId: session.deviceId,
  };
}

/**
 * El total de cada grupo de la página con TODAS sus sesiones (SYN-H1). Los
 * grupos se leen en el reloj de pared de `timeZone` (`wallClockIn`), con las
 * mismas reglas y etiquetas que la pantalla (`shared/sessionGroups.ts`).
 */
function groupTotalsFor(
  page: readonly DesktopSession<string>[],
  spans: readonly { startedAt: Date; datePrecision: string; durationSec: number | null }[],
  handLogged: readonly { startedAt: Date; datePrecision: string; durationSec: number }[],
  now: Date,
  timeZone: string | null,
): SessionPage['groupTotals'] {
  const wall = <T extends { startedAt: Date }>(session: T): T => ({
    ...session,
    startedAt: wallClockIn(session.startedAt, timeZone),
  });
  const labels = groupPageByDate(page.map(wall), now).map((group) => group.label);
  const wanted = new Set(labels);
  const totals = totalsByGroup(spans.map(wall), now, wanted);
  // V18-1: a day holds the hand-logged hours dated to it, as the desktop's
  // diary does (`handLoggedHoursOnDays`); said apart so the screen can label them.
  const byHand = totalsByGroup(handLogged.map(wall), now, wanted);
  return [...wanted].map((label) => ({
    label,
    totalSec: (totals.get(label) ?? 0) + (byHand.get(label) ?? 0),
    handLoggedSec: byHand.get(label) ?? 0,
  }));
}

/**
 * Las sesiones que pueden caer en los mismos grupos que la página: ningún
 * grupo dura más de un mes (los de solo año están todos el 1 de enero, en el
 * mismo instante), así que basta con 40 días a cada lado (con margen para la
 * zona). Así sumar no cuesta lo que la biblioteca entera.
 */
function spanWindowAround(page: readonly DesktopSession<string>[]): {
  startedFrom?: Date;
  startedBefore?: Date;
} {
  if (page.length === 0) return { startedBefore: new Date(0) };
  const times = page.map((session) => session.startedAt.getTime());
  const margin = 40 * 86_400_000;
  return {
    startedFrom: new Date(Math.min(...times) - margin),
    startedBefore: new Date(Math.max(...times) + margin),
  };
}

// ---------- Parámetros ----------

/** Un entero no negativo escrito con dígitos, o null si no lo es. */
function parseCount(raw: string | undefined, fallback: number): number | null {
  if (raw === undefined) return fallback;
  if (!/^\d{1,9}$/.test(raw)) return null;
  return Number(raw);
}

/** ¿Es una zona IANA que el motor conoce? */
function isTimeZone(zone: string): boolean {
  if (zone.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

// ---------- Rutas ----------

export const READS_ROUTES: readonly WebRoute[] = [
  {
    method: 'GET',
    pattern: '/library',
    handler: (service) =>
      cachedRead(
        service,
        'library',
        () =>
          service.queries().read((ctx) => {
            const games = sharedGames(service, ctx);
            // Los nombres solo hacen falta con algo en marcha (SYN-H10).
            const devices = games.some((game) => game.isLive) ? getDevices(ctx) : [];
            return games.map((game) =>
              toLibraryGame(game, (deviceId) => deviceNameFor(devices, deviceId)),
            );
          }),
        "Your library couldn't be read.",
        (games, signalOf) => games.map((game) => refreshLive(game, signalOf)),
      ),
  },
  {
    method: 'GET',
    pattern: '/plan',
    handler: (service) =>
      cachedRead(
        service,
        'plan',
        () =>
          service.queries().read((ctx) => {
            const extras = new Map(getPlannedGameExtras(ctx).map((extra) => [extra.id, extra]));
            return getPlannedGames(ctx).map((game) => toPlannedGame(game, extras.get(game.id)));
          }),
        "Your Plan couldn't be read.",
      ),
  },
  {
    method: 'GET',
    pattern: '/games/:id',
    handler: (service, _request, params) =>
      cachedRead(
        service,
        `game:${params.id}`,
        () =>
          service.queries().read((ctx) => {
            const game = getGameById(ctx, params.id);
            if (!game) return null;
            const installedOn = getInstalledOn(ctx, params.id).map((install) => ({
              deviceId: install.deviceId,
              deviceName: install.deviceName,
            }));
            const devices = game.isLive ? getDevices(ctx) : [];
            return toGameDetail(game, installedOn, (deviceId) => deviceNameFor(devices, deviceId));
          }),
        GAME_MISSING,
        refreshLive,
      ),
  },
  {
    method: 'GET',
    pattern: '/games/:id/achievements',
    handler: (service, _request, params) =>
      cachedRead(
        service,
        `achievements:${params.id}`,
        () =>
          service.queries().read((ctx) =>
            // La consulta de logros devuelve un resultado vacío para un juego
            // que no existe; la API distingue "no existe" de "sin logros".
            isGameAlive(ctx, params.id)
              ? toAchievements(getGameAchievements(ctx, params.id))
              : null,
          ),
        GAME_MISSING,
      ),
  },
  {
    method: 'GET',
    pattern: '/games/:id/curiosities',
    handler: (service, _request, params) =>
      cachedRead(
        service,
        `curiosities:${params.id}`,
        () =>
          service
            .queries()
            .read((ctx) =>
              isGameAlive(ctx, params.id) ? getGameCuriosities(ctx, params.id) : null,
            ),
        GAME_MISSING,
      ),
  },
  {
    method: 'GET',
    pattern: '/sessions',
    handler: (service, request) => {
      const limit = parseCount(request.query.limit, SESSIONS_PAGE_DEFAULT);
      const offset = parseCount(request.query.offset, 0);
      if (limit === null || limit < 1 || limit > SESSIONS_PAGE_MAX) {
        return fail(
          'invalid_request',
          `limit must be a whole number between 1 and ${SESSIONS_PAGE_MAX}.`,
        );
      }
      if (offset === null) {
        return fail('invalid_request', 'offset must be a whole number, 0 or more.');
      }
      // Los grupos («Today», «This Week»…) van por el día de juego en el reloj de
      // quien mira, como en su pantalla (SYN-H1). Sin `tz`, el del hub.
      const timeZone = request.query.tz ?? null;
      if (timeZone !== null && !isTimeZone(timeZone)) {
        return fail('invalid_request', UNKNOWN_TIME_ZONE);
      }
      const now = wallClockIn(service.hub.hubNow(), timeZone);
      // «Today» cambia sin que cambie la secuencia: el día de juego va en la clave.
      const today = playDayMsOf(now);
      return cachedRead<SessionPage>(
        service,
        `sessions:${limit}:${offset}:${timeZone ?? ''}:${today}`,
        () =>
          service.queries().read((ctx) => {
            const devices = getDevices(ctx);
            const page = getAllSessions(ctx, { limit, offset });
            return {
              sessions: page.map((session) =>
                toSessionWithGame(session, deviceNameFor(devices, session.deviceId)),
              ),
              total: countAllSessions(ctx),
              limit,
              offset,
              groupTotals: groupTotalsFor(
                page,
                getSessionSpans(ctx, spanWindowAround(page)),
                sharedHandLogged(service, ctx),
                now,
                timeZone,
              ),
              severalDevices: hasSeveralDevices(devices),
            };
          }),
        "Your sessions couldn't be read.",
      );
    },
  },
  {
    method: 'GET',
    pattern: '/stats/summary',
    handler: (service, request) => {
      // El año se lee en el reloj de quien mira; un Durable Object no tiene zona.
      const timeZone = request.query.tz ?? null;
      if (timeZone !== null && !isTimeZone(timeZone)) {
        return fail('invalid_request', UNKNOWN_TIME_ZONE);
      }
      // El año cambia sin que cambie la secuencia: va en la clave.
      // El año de juego (de 06:00 a 06:00), el mismo que usa el resumen.
      const year = playYearIn(new Date(service.hub.hubNow()), timeZone);
      return cachedRead<StatsSummary>(
        service,
        `stats:${timeZone ?? ''}:${year}`,
        () =>
          service.queries().read((ctx): StatsSummary => {
            const summary = getStatsSummary(ctx, {
              timeZone,
              library: sharedGames(service, ctx),
            });
            if (summary.live === null) return summary;
            // SYN-H10 (additive): the device's name, to say it the desktop's way.
            const deviceId = summary.live.deviceId;
            return {
              ...summary,
              live: {
                ...summary.live,
                deviceName: deviceId === null ? null : deviceNameFor(getDevices(ctx), deviceId),
              },
            };
          }),
        "Your stats couldn't be read.",
        (summary, signalOf) => {
          if (summary.live === null) return summary;
          const { gameId, since } = summary.live;
          const signal = signalOf(gameId, summary.live.deviceId ?? null, since);
          if (signal === undefined) return summary;
          return { ...summary, live: { ...summary.live, lastSeenAt: signal } };
        },
      );
    },
  },
];
