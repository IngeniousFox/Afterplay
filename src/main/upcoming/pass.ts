import {
  utcDayStart,
  type UpcomingFeed,
  type UpcomingRelease,
  type UpcomingStatus,
} from '../../shared/upcoming';
import {
  assembleUpcomingFeed,
  completeRelease,
  firstWindowDay,
  nextUtcMonthStart,
  pickWindowCandidates,
  releaseFromIgdbGame,
  steamOnlyCandidates,
  steamOnlyRelease,
  steamSnapshot,
  upcomingPastMonths,
  upcomingWindowBounds,
  UPCOMING_MONTH_LIMIT,
  windowFromRows,
  wishlistRanks,
  type UpcomingSteamSnapshot,
  type UpcomingWindowBase,
} from './build';
import type { UpcomingCache } from './cacheFormat';
import type { IgdbUpcomingGame, IgdbWindowRow, SteamUpcomingItem } from './schemas';
import {
  fetchComingSoon,
  fetchLaterGames,
  fetchMonthGames,
  fetchSteamItems,
  fetchSteamTagNames,
  fetchWindowRows,
  fetchWishlistOrder,
  type UpcomingTransport,
} from './sources';

// LA PASADA del calendario de Upcoming (docs/AFTERPLAY-2.0.md §15.9): pide a
// IGDB y a la tienda de Steam, arma el feed y lo deja en la caché local. Una
// sola a la vez (candado en memoria: es por PC, sin concesiones del hub).
//
// Cortesía con las fuentes: las llamadas van espaciadas (la pausa del
// transporte), nada se reintenta en bucle y, en cuanto una fuente falla, esa
// fuente ya no se vuelve a llamar en esta pasada; lo que no llegó se toma de
// la caché anterior (lo último bueno) y el estado lo dice. Lo que NO se pide
// cada vez:
//   · el orden de deseados de Steam (30 llamadas), cada 3 días;
//   · los meses pasados, enteros solo la primera vez: un mes queda COMPLETO
//     cuando se pidió con al menos otro mes de por medio, así que en régimen
//     solo se vuelve a pedir el mes anterior al actual;
//   · el diccionario de etiquetas de Steam, una vez por proceso.
//
// Sin dependencias de Electron: todo llega por `deps`, y service.ts conecta
// la de verdad (cliente de IGDB, axios, userData).

const HOUR_MS = 3_600_000;
/** La pasada automática corre si la última carga buena tiene más de esto. */
export const UPCOMING_AUTO_MIN_AGE_MS = 20 * HOUR_MS;
/** Tras un intento fallido, la automática espera esto antes de volver a probar. */
export const UPCOMING_RETRY_AFTER_MS = 6 * HOUR_MS;
/** El orden de deseados cambia despacio: se relee cada 3 días. */
export const UPCOMING_WISHLIST_MAX_AGE_MS = 72 * HOUR_MS;

export type UpcomingPassDeps = {
  transport: UpcomingTransport;
  readCache: () => UpcomingCache;
  writeCache: (cache: UpcomingCache) => void;
  now: () => number;
  /** ¿Hay claves de IGDB? Sin ellas no se sale a la red. */
  hasCredentials: () => boolean;
  log?: (message: string, error?: unknown) => void;
};

// El buscador de la tienda (store.steampowered.com) y la API de fichas
// (api.steampowered.com) son hosts con límites distintos: si el buscador corta
// con un 429, las fichas (fechas, etiquetas, demos) se siguen pidiendo.
type Source = 'IGDB' | 'Steam' | 'Steam search';

/**
 * Did the store answer «too many requests»? Only an HTTP 429 is rate limiting;
 * a refused connection, a timeout or a DNS failure is the store not being
 * reachable, and saying «limiting requests» then sends the person to wait
 * instead of checking their connection (INT-H3).
 */
export const isRateLimited = (error: unknown): boolean => {
  if (typeof error !== 'object' || error === null) return false;
  const candidate = error as { status?: unknown; response?: { status?: unknown } };
  return candidate.response?.status === 429 || candidate.status === 429;
};

/**
 * How a source failed (V14-4). «Couldn't reach» is only for a call that got no
 * HTTP answer at all (refused, DNS, timeout, dropped connection). A source
 * that answered with an HTTP error, or with something we could not read
 * (schema or JSON), was reachable: saying «couldn't reach» then sent the
 * person to check a connection that worked. A 429 is rate limiting (INT-H3).
 */
export type SourceFailure = 'unreachable' | 'limited' | 'error';

export const sourceFailureOf = (error: unknown): SourceFailure => {
  if (isRateLimited(error)) return 'limited';
  if (typeof error === 'object' && error !== null) {
    const candidate = error as {
      name?: unknown;
      status?: unknown;
      response?: { status?: unknown };
    };
    // An HTTP answer that is not 2xx (axios puts it in `response`).
    if (typeof candidate.response?.status === 'number' || typeof candidate.status === 'number')
      return 'error';
    // An answer that arrived but could not be read: Zod (the schema) or JSON.
    if (candidate.name === 'ZodError' || error instanceof SyntaxError) return 'error';
  }
  return 'unreachable';
};

const IGDB_SENTENCE: Record<SourceFailure, string> = {
  unreachable: "Couldn't reach IGDB.",
  limited: 'IGDB is limiting requests.',
  error: 'IGDB answered with an error.',
};

const STORE_SENTENCE: Record<SourceFailure, string> = {
  unreachable: "Couldn't reach the Steam store.",
  limited: 'The Steam store is limiting requests.',
  error: 'The Steam store answered with an error.',
};

/**
 * El mensaje (en inglés, listo para pintar) de una pasada con fuentes caídas.
 * It names only the sources that failed, each with how it failed: "showing
 * what was saved …" is added by the screen, once (INT-H5).
 */
export const upcomingErrorMessage = (failed: ReadonlyMap<Source, SourceFailure>): string | null => {
  if (failed.size === 0) return null;
  const igdb = failed.get('IGDB');
  // The store API (dates, tags, demos) matters more than the search (ranks).
  const api = failed.get('Steam');
  const search = failed.get('Steam search');
  const store = api ?? search;
  if (igdb && store) {
    if (igdb === 'unreachable' && store === 'unreachable')
      return "Couldn't reach IGDB or the Steam store.";
    return `${IGDB_SENTENCE[igdb]} ${STORE_SENTENCE[store]}`;
  }
  if (igdb) return IGDB_SENTENCE[igdb];
  if (api) return `${STORE_SENTENCE[api]} Steam dates, tags and wishlist ranks may be out of date.`;
  if (search === 'limited')
    return `${STORE_SENTENCE.limited} Wishlist ranks may be out of date until the next load.`;
  return `${STORE_SENTENCE[search ?? 'unreachable']} Wishlist ranks may be out of date.`;
};

/** ¿Toca la pasada automática? Una al día como mucho, y sin insistir tras un fallo. */
export const isUpcomingPassDue = (cache: UpcomingCache, now: number): boolean => {
  if (cache.lastSuccessAt !== null && now - cache.lastSuccessAt < UPCOMING_AUTO_MIN_AGE_MS)
    return false;
  if (cache.lastAttemptAt !== null && now - cache.lastAttemptAt < UPCOMING_RETRY_AFTER_MS)
    return false;
  return true;
};

/** Los meses que ya no hace falta pedir: los completos que siguen en la lista y que el feed tiene. */
const monthsToFetch = (cache: UpcomingCache, months: number[]): number[] =>
  months.filter(
    (month) =>
      !cache.completeMonths.includes(month) ||
      !cache.feed.months.some((entry) => entry.month === month),
  );

export type UpcomingPass = {
  /** Corre la pasada si no hay otra en marcha. false si no corrió (candado o sin claves). */
  run: () => Promise<boolean>;
  /** La pasada automática: solo si toca (ver isUpcomingPassDue). */
  runIfDue: () => Promise<boolean>;
  isRunning: () => boolean;
  getFeed: () => UpcomingFeed;
  getStatus: () => UpcomingStatus;
  getCache: () => UpcomingCache;
  /** Olvida la caché en memoria: la siguiente lectura vuelve al disco. */
  reload: () => void;
};

export const createUpcomingPass = (deps: UpcomingPassDeps): UpcomingPass => {
  const { transport } = deps;
  const log = deps.log ?? (() => {});
  let running = false;
  let lastError: string | null = null;
  let memory: UpcomingCache | null = null;
  let tagNamesMemo: Map<number, string> | null = null;

  const current = (): UpcomingCache => (memory ??= deps.readCache());

  const pass = async (): Promise<void> => {
    const now = deps.now();
    const before = current();
    const previous = before.feed;
    const previousById = new Map(previous.releases.map((release) => [release.id, release]));
    const bounds = upcomingWindowBounds(now);
    // Each failed source with HOW it failed (V14-4): unreachable, rate limited
    // (a 429, INT-H3) or an answer that was an error or could not be read.
    const failed = new Map<Source, SourceFailure>();

    // Una llamada (o una tanda) a una fuente: si falla, esa fuente queda
    // caída para el resto de la pasada y se devuelve null.
    const call = async <T>(
      source: Source,
      label: string,
      fn: () => Promise<T>,
    ): Promise<T | null> => {
      if (failed.has(source)) return null;
      let value: T;
      try {
        value = await fn();
      } catch (error) {
        failed.set(source, sourceFailureOf(error));
        log(`[upcoming] ${label} fallo, conservo lo ultimo bueno`, error);
        return null;
      }
      // The pause between calls is ours, not the source's: it stays outside
      // the try so it can never be counted against the source that answered.
      await transport.pause();
      return value;
    };

    // ── IGDB ──
    const rows: IgdbWindowRow[] | null = await call('IGDB', 'ventana de IGDB', () =>
      fetchWindowRows(transport, bounds.from, bounds.to),
    );
    const laterGames: IgdbUpcomingGame[] | null = await call('IGDB', 'further out de IGDB', () =>
      fetchLaterGames(transport, bounds.to),
    );
    const pastMonths = upcomingPastMonths(now);
    const monthGames = new Map<number, IgdbUpcomingGame[]>();
    for (const month of monthsToFetch(before, pastMonths)) {
      const games = await call('IGDB', 'mes de IGDB', () =>
        fetchMonthGames(transport, month, nextUtcMonthStart(month)),
      );
      if (games) monthGames.set(month, games);
    }

    // ── Steam: «próximamente» ANTES que el orden de deseados ──
    // El buscador de la tienda corta con un 429 a las ~30 páginas seguidas (visto
    // en la prueba en vivo). Estas 3 páginas van primero para que una primera
    // pasada, que además lee el orden entero, no las pierda.
    const comingSoon = rows
      ? await call('Steam search', 'proximamente de Steam', () => fetchComingSoon(transport))
      : null;

    // ── Steam: orden de deseados (cada 3 días) ──
    let wishlist = before.wishlist;
    if (!wishlist || now - wishlist.fetchedAt >= UPCOMING_WISHLIST_MAX_AGE_MS) {
      const entries = await call('Steam search', 'orden de deseados de Steam', () =>
        fetchWishlistOrder(transport),
      );
      if (entries) wishlist = { fetchedAt: now, entries };
    }
    const ranks = wishlistRanks(wishlist?.entries ?? []);

    // ── Lo que se va a pintar, en crudo ──
    const windowBase: UpcomingWindowBase | null = rows ? windowFromRows(rows, bounds) : null;
    const candidates = windowBase ? pickWindowCandidates(windowBase.releases, ranks) : [];
    const today = utcDayStart(now);
    const laterRaw = laterGames?.flatMap(
      (game) =>
        releaseFromIgdbGame(game, { pastAsTbaBefore: today, undatedPlatformsAsTba: true }) ?? [],
    );
    const monthRaw = new Map<number, UpcomingRelease[]>();
    for (const [month, games] of monthGames) {
      monthRaw.set(
        month,
        games.flatMap((game) => releaseFromIgdbGame(game) ?? []).slice(0, UPCOMING_MONTH_LIMIT),
      );
    }

    // ── Steam: estrenos solo de Steam, etiquetas y fichas ──
    const steamOnlyIds =
      comingSoon && windowBase ? steamOnlyCandidates(comingSoon, ranks, windowBase.igdbAppIds) : [];

    const toComplete = [...candidates, ...(laterRaw ?? []), ...[...monthRaw.values()].flat()];
    const appIds = [
      ...new Set([
        ...toComplete.flatMap((release) =>
          release.steamAppId === null ? [] : [release.steamAppId],
        ),
        ...steamOnlyIds,
      ]),
    ];
    tagNamesMemo ??= await call('Steam', 'etiquetas de Steam', () => fetchSteamTagNames(transport));
    const items: Map<number, SteamUpcomingItem> | null =
      appIds.length === 0
        ? new Map()
        : tagNamesMemo
          ? await call('Steam', 'fichas de Steam', () => fetchSteamItems(transport, appIds))
          : null;
    const tagNames = tagNamesMemo ?? new Map<number, string>();

    // Lo de Steam por appid: lo de esta pasada si contestó; si no, lo último
    // bueno guardado. Se guarda lo de los appids pedidos y lo del feed.
    const snapshots = new Map<number, UpcomingSteamSnapshot>(
      Object.entries(before.steam).map(([appId, snapshot]) => [Number(appId), snapshot]),
    );
    if (items) {
      for (const appId of appIds) {
        const item = items.get(appId);
        if (item) snapshots.set(appId, steamSnapshot(item, tagNames));
        else snapshots.delete(appId);
      }
    }

    const complete = (release: UpcomingRelease): UpcomingRelease =>
      completeRelease(release, {
        ranks,
        steam: release.steamAppId === null ? undefined : snapshots.get(release.steamAppId),
      });

    // Estrenos solo de Steam: los nuevos si Steam contestó; si no, los de la
    // vez anterior que sigan dentro de la ventana.
    const steamOnly =
      items && comingSoon
        ? steamOnlyIds.flatMap((appId) => {
            const item = items.get(appId);
            const release = item ? steamOnlyRelease(appId, item, tagNames, bounds) : null;
            return release ? [release] : [];
          })
        : previous.windowIds.flatMap((id) => {
            const release = previousById.get(id);
            return release?.steamOnly && firstWindowDay(release, bounds) !== null ? [release] : [];
          });

    const window = windowBase
      ? {
          releases: [...candidates, ...steamOnly].map(complete),
          total: windowBase.total + steamOnly.length,
        }
      : null;
    const later = laterRaw ? laterRaw.map(complete) : null;
    const months = new Map([...monthRaw].map(([month, list]) => [month, list.map(complete)]));

    const anythingFresh = window !== null || later !== null || months.size > 0;
    const feed = anythingFresh
      ? assembleUpcomingFeed({ now, window, later, months, previous })
      : previous;

    // Un mes pedido queda completo si no es el anterior al actual: ese aún
    // suma valoraciones y se vuelve a pedir en la siguiente pasada.
    const lastMonth = pastMonths[pastMonths.length - 1];
    const completeMonths = [
      ...new Set([
        ...before.completeMonths.filter((month) => pastMonths.includes(month)),
        ...[...months.keys()].filter((month) => month !== lastMonth),
      ]),
    ].sort((a, b) => a - b);

    const keepAppIds = new Set([
      ...appIds,
      ...feed.releases.flatMap((release) =>
        release.steamAppId === null ? [] : [release.steamAppId],
      ),
    ]);
    const steam: Record<string, UpcomingSteamSnapshot> = {};
    for (const [appId, snapshot] of snapshots) if (keepAppIds.has(appId)) steam[appId] = snapshot;

    const ok = failed.size === 0;
    const next: UpcomingCache = {
      feed,
      lastSuccessAt: ok ? now : before.lastSuccessAt,
      lastAttemptAt: now,
      wishlist,
      completeMonths,
      steam,
    };
    memory = next;
    lastError = upcomingErrorMessage(failed);
    try {
      deps.writeCache(next);
    } catch (error) {
      log('[upcoming] no pude guardar la cache', error);
      lastError = "Couldn't save the calendar on this PC.";
    }
    log(
      `[upcoming] pasada ${ok ? 'completa' : 'con fallos'}: ${feed.windowIds.length} en la ventana, ${monthGames.size} mes(es) pedidos, ${appIds.length} fichas de Steam`,
    );
  };

  const run = async (): Promise<boolean> => {
    if (running || !deps.hasCredentials()) return false;
    // Antes del primer await: quien llame a getStatus justo después ya ve 'running'.
    running = true;
    try {
      await pass();
    } catch (error) {
      log('[upcoming] la pasada fallo', error);
      lastError = 'Upcoming could not refresh. It will try again later.';
      // Que el intento cuente: sin esto el tic horario la repetiría cada hora.
      // Blindado: run() la lanzan con `void` y no puede rechazar nunca.
      try {
        memory = { ...current(), lastAttemptAt: deps.now() };
        deps.writeCache(memory);
      } catch {
        // Ya se avisó del fallo de la pasada; no hay nada más que hacer.
      }
    } finally {
      running = false;
    }
    return true;
  };

  return {
    run,
    runIfDue: async () => (isUpcomingPassDue(current(), deps.now()) ? run() : false),
    isRunning: () => running,
    getFeed: () => current().feed,
    getStatus: () => ({
      state: running ? 'running' : lastError ? 'error' : 'idle',
      lastSuccessAt: current().lastSuccessAt,
      error: lastError,
      missingCredentials: !deps.hasCredentials(),
    }),
    getCache: current,
    reload: () => {
      memory = null;
    },
  };
};
