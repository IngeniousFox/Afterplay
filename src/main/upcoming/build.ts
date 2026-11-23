import { pickTrailer, steamAppIdFromExternals } from '../igdb/api';
import { igdbImageUrl } from '../igdb/images';
import {
  hasUpcomingInterest,
  UPCOMING_IGDB_PLATFORM_IDS,
  UPCOMING_MONTHS_BACK,
  UPCOMING_PLATFORMS,
  UPCOMING_PORT_GAP_DAYS,
  UPCOMING_WINDOW_DAYS_AHEAD,
  UPCOMING_WINDOW_DAYS_BACK,
  upcomingInterest,
  utcDayStart,
  type UpcomingDatePrecision,
  type UpcomingFeed,
  type UpcomingMonth,
  type UpcomingPlatform,
  type UpcomingPlatformDate,
  type UpcomingRelease,
} from '../../shared/upcoming';
import type {
  IgdbUpcomingDateRow,
  IgdbUpcomingGame,
  IgdbWindowRow,
  SteamUpcomingItem,
} from './schemas';

// EL ARMADO DEL CALENDARIO (docs/AFTERPLAY-2.0.md §15.9), puro: de las
// respuestas ya validadas de IGDB y de la tienda de Steam al `UpcomingFeed`
// que pinta Plan > Upcoming. Ni red, ni disco, ni Electron: la pasada
// (pass.ts) pide, esto ordena.
//
// El orden de las piezas es el de la pasada:
//   1. IGDB → `UpcomingRelease` «en crudo» (sin nada de Steam):
//      `windowFromRows` para la ventana, `releaseFromIgdbGame` para los meses
//      y «further out».
//   2. Con el orden de deseados (`ranks`) se eligen los que se van a pintar
//      (`hasUpcomingInterest`) y SOLO esos se completan en Steam.
//   3. `completeRelease`: lo de Steam (o lo último bueno si Steam no
//      contestó), la fecha de Steam mandando en PC, los ports y el interés.
//   4. `assembleUpcomingFeed`: las tres vistas, conservando lo último bueno de
//      cada fuente que haya fallado.

const DAY_MS = 86_400_000;

/** Los tipos de juego de IGDB que se pintan en la ventana: principal, expansión, remake, remaster, expandido, port. */
export const UPCOMING_WINDOW_GAME_TYPES = [0, 2, 8, 9, 10, 11] as const;
/** Los de los meses pasados: principal, remake, remaster. */
export const UPCOMING_MONTH_GAME_TYPES = [0, 8, 9] as const;
/** Cuántos juegos se piden por mes (la pantalla pinta los 10 primeros en sus plataformas). */
export const UPCOMING_MONTH_LIMIT = 14;
/** Cuántos se piden para «further out» (la pantalla pinta 24 en sus plataformas). */
export const UPCOMING_LATER_LIMIT = 30;
/** Un estreno solo de Steam entra si está entre los N más deseados. */
export const UPCOMING_STEAM_ONLY_MAX_RANK = 1200;
/** Etiquetas de Steam que se guardan por juego. */
export const UPCOMING_STEAM_TAGS = 6;

const PLATFORM_BY_IGDB_ID = new Map<number, UpcomingPlatform>(
  UPCOMING_PLATFORMS.map((platform) => [UPCOMING_IGDB_PLATFORM_IDS[platform], platform]),
);

const idOf = (value: number | { id: number } | undefined): number | undefined =>
  typeof value === 'number' ? value : value?.id;

// ── Ventana y meses ─────────────────────────────────────────────────────────

export type UpcomingWindowBounds = { from: number; to: number };

/** «These weeks»: de 21 días atrás a 35 adelante (incluido), en ms UTC; `to` es exclusivo. */
export const upcomingWindowBounds = (now: number): UpcomingWindowBounds => {
  const today = utcDayStart(now);
  return {
    from: today - UPCOMING_WINDOW_DAYS_BACK * DAY_MS,
    to: today + (UPCOMING_WINDOW_DAYS_AHEAD + 1) * DAY_MS,
  };
};

/** Primer día (medianoche UTC) del mes de `ms`. */
export const utcMonthStart = (ms: number): number => {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
};

/** Primer día del mes siguiente al que empieza en `monthStart`. */
export const nextUtcMonthStart = (monthStart: number): number => {
  const d = new Date(monthStart);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
};

/** Los doce meses ANTERIORES al actual, del más antiguo al más reciente. */
export const upcomingPastMonths = (now: number): number[] => {
  const d = new Date(now);
  const months: number[] = [];
  for (let back = UPCOMING_MONTHS_BACK; back >= 1; back -= 1) {
    months.push(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - back, 1));
  }
  return months;
};

// ── Fechas ──────────────────────────────────────────────────────────────────

/** `date_format` de IGDB → precisión: 0 día, 1 mes, 2 año, 3-6 trimestre, 7 (o desconocido) TBA. */
export const igdbPrecision = (format: number | undefined): UpcomingDatePrecision => {
  if (format === 0) return 'day';
  if (format === 1) return 'month';
  if (format === 2) return 'year';
  if (format !== undefined && format >= 3 && format <= 6) return 'quarter';
  return 'tba';
};

/**
 * La fecha que se guarda: medianoche UTC del día, o del ÚLTIMO día del periodo
 * si no se conoce el día (lo que IGDB manda para un «2027» ya es el 31 de
 * diciembre; para meses y trimestres se calcula igual para no depender de qué
 * día del periodo elija IGDB). El trimestre sale del propio `date_format`.
 */
export const periodDate = (
  seconds: number,
  precision: UpcomingDatePrecision,
  format: number | undefined,
): number | null => {
  if (precision === 'tba') return null;
  const ms = seconds * 1000;
  const d = new Date(ms);
  const year = d.getUTCFullYear();
  if (precision === 'day') return utcDayStart(ms);
  if (precision === 'month') return Date.UTC(year, d.getUTCMonth() + 1, 1) - DAY_MS;
  if (precision === 'quarter') {
    const quarter = (format ?? 3) - 3; // 0..3
    return Date.UTC(year, quarter * 3 + 3, 1) - DAY_MS;
  }
  return Date.UTC(year + 1, 0, 1) - DAY_MS;
};

const PRECISION_RANK: Record<UpcomingDatePrecision, number> = {
  day: 0,
  month: 1,
  quarter: 2,
  year: 3,
  tba: 4,
};

/** Entre dos fechas de la misma plataforma (regiones), gana la más precisa y, a igualdad, la más temprana. */
const betterDate = (a: UpcomingPlatformDate, b: UpcomingPlatformDate): UpcomingPlatformDate => {
  const byPrecision = PRECISION_RANK[a.precision] - PRECISION_RANK[b.precision];
  if (byPrecision !== 0) return byPrecision < 0 ? a : b;
  return (a.date ?? Infinity) <= (b.date ?? Infinity) ? a : b;
};

const TBA = (platform: UpcomingPlatform): UpcomingPlatformDate => ({
  platform,
  date: null,
  precision: 'tba',
  source: 'igdb',
  port: false,
});

type DateOptions = {
  /**
   * «Further out»: una fecha anterior a hoy (un acceso anticipado viejo) no es
   * un estreno que esperar, y se trata como TBA.
   */
  pastAsTbaBefore?: number;
};

const dateFromRow = (
  row: IgdbUpcomingDateRow,
  options: DateOptions,
): UpcomingPlatformDate | null => {
  const platform = PLATFORM_BY_IGDB_ID.get(idOf(row.platform) ?? -1);
  if (!platform) return null;
  const format = idOf(row.date_format);
  const precision = row.date === undefined ? 'tba' : igdbPrecision(format);
  const date = row.date === undefined ? null : periodDate(row.date, precision, format);
  if (date === null || precision === 'tba') return TBA(platform);
  if (options.pastAsTbaBefore !== undefined && date < options.pastAsTbaBefore) return TBA(platform);
  return { platform, date, precision, source: 'igdb', port: false };
};

/** Una fecha por plataforma, en el orden de UPCOMING_PLATFORMS. */
const datesFromRows = (
  rows: IgdbUpcomingDateRow[],
  options: DateOptions,
): UpcomingPlatformDate[] => {
  const best = new Map<UpcomingPlatform, UpcomingPlatformDate>();
  for (const row of rows) {
    const date = dateFromRow(row, options);
    if (!date) continue;
    const current = best.get(date.platform);
    best.set(date.platform, current ? betterDate(current, date) : date);
  }
  return UPCOMING_PLATFORMS.flatMap((platform) => {
    const date = best.get(platform);
    return date ? [date] : [];
  });
};

const sortDates = (dates: UpcomingPlatformDate[]): UpcomingPlatformDate[] =>
  UPCOMING_PLATFORMS.flatMap((platform) => dates.filter((date) => date.platform === platform));

// ── IGDB → lanzamiento en crudo ─────────────────────────────────────────────

/** El id estable de un lanzamiento de IGDB. */
export const igdbReleaseId = (igdbId: number): string => `igdb:${igdbId}`;
export const steamReleaseId = (appId: number): string => `steam:${appId}`;

const developerOf = (game: IgdbUpcomingGame): string | null =>
  game.involved_companies?.find((company) => company.developer && company.company?.name)?.company
    ?.name ?? null;

const collectionOf = (game: IgdbUpcomingGame): UpcomingRelease['collection'] => {
  const first = game.collections?.find((collection) => collection.name);
  return first?.name ? { id: first.id, name: first.name } : null;
};

/** El appid de Steam del juego (fuente 1 de external_games, sin playtests si hay otro). */
export const steamAppIdOfGame = (game: IgdbUpcomingGame): number | null =>
  steamAppIdFromExternals(
    (game.external_games ?? []).flatMap((external) =>
      external.uid === undefined ? [] : [{ ...external, uid: external.uid }],
    ),
  );

const baseRelease = (
  game: IgdbUpcomingGame & { name: string },
  dates: UpcomingPlatformDate[],
): UpcomingRelease => ({
  id: igdbReleaseId(game.id),
  igdbId: game.id,
  steamAppId: steamAppIdOfGame(game),
  title: game.name,
  coverUrl: game.cover ? igdbImageUrl(game.cover.image_id, 'cover_big') : null,
  summary: game.summary?.trim() || null,
  developer: developerOf(game),
  collection: collectionOf(game),
  genres: (game.genres ?? []).flatMap((genre) => (genre.name ? [genre.name] : [])),
  steamTags: [],
  dates,
  firstReleaseAt: game.first_release_date === undefined ? null : game.first_release_date * 1000,
  hype: game.hypes ?? 0,
  steamWishlistRank: null,
  rating: game.total_rating === undefined ? null : Math.round(game.total_rating),
  ratingCount: game.total_rating_count ?? 0,
  steamReviews: null,
  hasDemo: false,
  trailerVideoId: pickTrailer(game.videos)?.videoId ?? null,
  steamOnly: false,
  interest: 0,
});

/**
 * Un juego de la consulta `games` (meses pasados y «further out») → su
 * lanzamiento en crudo, con una fecha por plataforma de las cinco. null si no
 * tiene nombre o no sale en ninguna de ellas.
 *
 * `undatedPlatformsAsTba`: las plataformas de `game.platforms` sin ninguna
 * fila de fecha se añaden como TBA (un anuncio sin fecha, típico de «further
 * out»).
 */
export const releaseFromIgdbGame = (
  game: IgdbUpcomingGame,
  options: DateOptions & { undatedPlatformsAsTba?: boolean } = {},
): UpcomingRelease | null => {
  if (!game.name) return null;
  const dates = datesFromRows(game.release_dates ?? [], options);
  if (options.undatedPlatformsAsTba) {
    for (const raw of game.platforms ?? []) {
      const platform = PLATFORM_BY_IGDB_ID.get(idOf(raw) ?? -1);
      if (platform && !dates.some((date) => date.platform === platform)) dates.push(TBA(platform));
    }
  }
  if (dates.length === 0) return null;
  return baseRelease({ ...game, name: game.name }, sortDates(dates));
};

const isWindowGame = (game: IgdbUpcomingGame): boolean =>
  game.version_parent === undefined &&
  (UPCOMING_WINDOW_GAME_TYPES as readonly number[]).includes(game.game_type ?? 0);

export type UpcomingWindowBase = {
  /** Un lanzamiento por juego con día concreto en la ventana, en crudo. */
  releases: UpcomingRelease[];
  /** Cuántos había (antes de filtrar por interés). */
  total: number;
  /**
   * Los appids de Steam de TODOS los juegos que IGDB listó en la ventana,
   * pintables o no: un estreno de Steam con uno de estos appids no es
   * «solo de Steam».
   */
  igdbAppIds: Set<number>;
};

/**
 * Las filas de `release_dates` de la ventana → un lanzamiento por juego. Solo
 * cuentan las filas con día concreto dentro de la ventana (las de «solo año»
 * valen 31-dic y se colarían en cualquiera), sin ediciones (`version_parent`)
 * y de los tipos que se pintan.
 */
export const windowFromRows = (
  rows: IgdbWindowRow[],
  bounds: UpcomingWindowBounds,
): UpcomingWindowBase => {
  const igdbAppIds = new Set<number>();
  const byGame = new Map<number, { game: IgdbUpcomingGame; rows: IgdbUpcomingDateRow[] }>();
  for (const row of rows) {
    const game = row.game;
    if (!game) continue;
    const appId = steamAppIdOfGame(game);
    if (appId !== null) igdbAppIds.add(appId);
    if (!isWindowGame(game) || !game.name) continue;
    if (idOf(row.date_format) !== 0 || row.date === undefined) continue;
    const ms = row.date * 1000;
    if (ms < bounds.from || ms >= bounds.to) continue;
    const entry = byGame.get(game.id) ?? { game, rows: [] };
    entry.rows.push(row);
    byGame.set(game.id, entry);
  }
  const releases: UpcomingRelease[] = [];
  for (const { game, rows: gameRows } of byGame.values()) {
    const dates = datesFromRows(gameRows, {});
    if (dates.length > 0 && game.name)
      releases.push(baseRelease({ ...game, name: game.name }, dates));
  }
  return { releases, total: releases.length, igdbAppIds };
};

// ── El orden de deseados de Steam ───────────────────────────────────────────

/** appid → puesto (1 = el más deseado). */
export type UpcomingWishlistRanks = Map<number, number>;

/** El appid de la URL del logo de un resultado de búsqueda (`/apps/<appid>/`). */
export const appIdFromLogo = (logo: string | undefined): number | null => {
  const match = logo?.match(/\/apps\/(\d+)\//);
  if (!match) return null;
  const appId = Number(match[1]);
  return Number.isInteger(appId) && appId > 0 ? appId : null;
};

/** Una página de resultados → [appid, puesto]; el puesto es `start + índice + 1` aunque el resultado no sea una app. */
export const ranksFromSearchPage = (
  logos: (string | undefined)[],
  start: number,
): [number, number][] =>
  logos.flatMap((logo, index) => {
    const appId = appIdFromLogo(logo);
    return appId === null ? [] : [[appId, start + index + 1] as [number, number]];
  });

/** Pares guardados → mapa; si un appid sale dos veces se queda el mejor puesto. */
export const wishlistRanks = (entries: [number, number][]): UpcomingWishlistRanks => {
  const ranks: UpcomingWishlistRanks = new Map();
  for (const [appId, rank] of entries) {
    const current = ranks.get(appId);
    if (current === undefined || rank < current) ranks.set(appId, rank);
  }
  return ranks;
};

const withRank = (release: UpcomingRelease, ranks: UpcomingWishlistRanks): UpcomingRelease => ({
  ...release,
  steamWishlistRank: release.steamAppId === null ? null : (ranks.get(release.steamAppId) ?? null),
});

/**
 * Los de la ventana que se van a pintar: los que tienen algún interés medido
 * (hype, valoraciones o puesto en deseados). Solo estos se completan en Steam.
 */
export const pickWindowCandidates = (
  releases: UpcomingRelease[],
  ranks: UpcomingWishlistRanks,
): UpcomingRelease[] =>
  releases
    .map((release) => withRank(release, ranks))
    .filter((release) => hasUpcomingInterest(release));

/**
 * Los appids de «próximamente» de Steam que pueden ser estrenos solo de
 * Steam: entre los UPCOMING_STEAM_ONLY_MAX_RANK más deseados y sin ficha de
 * IGDB en la ventana. La fecha se mira después, con su ficha de la tienda.
 */
export const steamOnlyCandidates = (
  comingSoon: number[],
  ranks: UpcomingWishlistRanks,
  igdbAppIds: Set<number>,
): number[] => [
  ...new Set(
    comingSoon.filter((appId) => {
      const rank = ranks.get(appId);
      return rank !== undefined && rank <= UPCOMING_STEAM_ONLY_MAX_RANK && !igdbAppIds.has(appId);
    }),
  ),
];

// ── Steam → lo que completa ─────────────────────────────────────────────────

const STEAM_ASSET_BASE = 'https://shared.akamai.steamstatic.com/store_item_assets/';

/** La portada vertical de la tienda (library_capsule), o null. */
export const steamCapsuleUrl = (item: SteamUpcomingItem): string | null => {
  const format = item.assets?.asset_url_format;
  const file = item.assets?.library_capsule;
  return format && file ? STEAM_ASSET_BASE + format.replace('${FILENAME}', file) : null;
};

/**
 * La fecha de Steam, solo si es un día firme de algo que aún no ha salido:
 * `is_coming_soon` y `coming_soon_display = date_full`. En PC manda sobre la
 * de IGDB (con datos reales corrigió 9 de ~140).
 */
export const steamFirmDate = (item: SteamUpcomingItem): number | null => {
  const release = item.release;
  if (!release?.is_coming_soon || release.coming_soon_display !== 'date_full') return null;
  if (release.steam_release_date === undefined) return null;
  return utcDayStart(release.steam_release_date * 1000);
};

const steamTagNames = (item: SteamUpcomingItem, tagNames: Map<number, string>): string[] =>
  (item.tags ?? [])
    .flatMap((tag) => {
      const name = tagNames.get(tag.tagid);
      return name ? [name] : [];
    })
    .slice(0, UPCOMING_STEAM_TAGS);

const steamReviewsOf = (item: SteamUpcomingItem): UpcomingRelease['steamReviews'] => {
  const summary = item.reviews?.summary_filtered;
  if (!summary?.review_count || summary.percent_positive === undefined) return null;
  return { percentPositive: summary.percent_positive, count: summary.review_count };
};

const hasDemoOf = (item: SteamUpcomingItem): boolean => {
  const demo = item.related_items?.demo_appid;
  return Array.isArray(demo) ? demo.length > 0 : demo !== undefined && demo > 0;
};

/**
 * Pone la fecha de Steam en PC. Si el primer estreno de IGDB ERA esa fecha de
 * PC que Steam corrige, el primer estreno se recalcula con las fechas nuevas:
 * si no, un juego que Steam retrasa dos meses saldría marcado como port de sí
 * mismo (el caso real: Cat Secretary, 4-nov en IGDB y 20-ene en Steam).
 */
const withSteamPcDate = (release: UpcomingRelease, pcDay: number): UpcomingRelease => {
  const oldPc = release.dates.find((date) => date.platform === 'pc' && date.date !== null);
  const dates = sortDates([
    ...release.dates.filter((date) => date.platform !== 'pc'),
    { platform: 'pc', date: pcDay, precision: 'day', source: 'steam', port: false },
  ]);
  let firstReleaseAt = release.firstReleaseAt;
  if (oldPc && firstReleaseAt !== null && utcDayStart(firstReleaseAt) === oldPc.date) {
    const days = dates.flatMap((date) =>
      date.precision === 'day' && date.date !== null ? [date.date] : [],
    );
    firstReleaseAt = Math.min(...days);
  }
  return { ...release, dates, firstReleaseAt };
};

/**
 * Lo que Steam dice de un appid, ya traducido: lo que se aplica a un
 * lanzamiento y lo que se GUARDA en la caché (por appid) para conservarlo si
 * Steam no contesta la próxima vez. Por appid y no por lanzamiento: un juego
 * que la fecha de Steam sacó de la ventana no está en el feed, y sin esto
 * volvería a entrar con la fecha de IGDB el día que Steam fallase.
 */
export type UpcomingSteamSnapshot = {
  /** Día firme de PC (medianoche UTC) si Steam lo da y aún no ha salido. */
  pcDay: number | null;
  tags: string[];
  reviews: UpcomingRelease['steamReviews'];
  hasDemo: boolean;
  capsuleUrl: string | null;
};

export const steamSnapshot = (
  item: SteamUpcomingItem,
  tagNames: Map<number, string>,
): UpcomingSteamSnapshot => ({
  pcDay: steamFirmDate(item),
  tags: steamTagNames(item, tagNames),
  reviews: steamReviewsOf(item),
  hasDemo: hasDemoOf(item),
  capsuleUrl: steamCapsuleUrl(item),
});

/** Lo de Steam encima de un lanzamiento de IGDB; la fecha firme manda en PC. */
export const applySteamSnapshot = (
  release: UpcomingRelease,
  snapshot: UpcomingSteamSnapshot,
): UpcomingRelease => {
  const next: UpcomingRelease = {
    ...release,
    coverUrl: release.coverUrl ?? snapshot.capsuleUrl,
    steamTags: snapshot.tags,
    steamReviews: snapshot.reviews,
    hasDemo: snapshot.hasDemo,
  };
  return snapshot.pcDay === null ? next : withSteamPcDate(next, snapshot.pcDay);
};

/**
 * Un estreno de PC que IGDB no trae: solo con ficha de juego (no DLC), visible
 * y con día firme dentro de la ventana. null si no cumple.
 */
export const steamOnlyRelease = (
  appId: number,
  item: SteamUpcomingItem,
  tagNames: Map<number, string>,
  bounds: UpcomingWindowBounds,
): UpcomingRelease | null => {
  if (item.visible === false || !item.name) return null;
  if (item.type !== undefined && item.type !== 0) return null;
  const firm = steamFirmDate(item);
  if (firm === null || firm < bounds.from || firm >= bounds.to) return null;
  return {
    id: steamReleaseId(appId),
    igdbId: null,
    steamAppId: appId,
    title: item.name,
    coverUrl: steamCapsuleUrl(item),
    summary: item.basic_info?.short_description?.trim() || null,
    developer: item.basic_info?.developers?.[0]?.name ?? null,
    collection: null,
    genres: [],
    steamTags: steamTagNames(item, tagNames),
    dates: [{ platform: 'pc', date: firm, precision: 'day', source: 'steam', port: false }],
    firstReleaseAt: firm,
    hype: 0,
    steamWishlistRank: null,
    rating: null,
    ratingCount: 0,
    steamReviews: steamReviewsOf(item),
    hasDemo: hasDemoOf(item),
    trailerVideoId: null,
    steamOnly: true,
    interest: 0,
  };
};

// ── Cierre de cada lanzamiento ──────────────────────────────────────────────

/** Port: en esa plataforma sale más de 60 días después del primer estreno del juego. */
export const markPorts = (release: UpcomingRelease): UpcomingRelease => {
  const first = release.firstReleaseAt;
  return {
    ...release,
    dates: release.dates.map((date) => ({
      ...date,
      port:
        first !== null && date.date !== null && date.date - first > UPCOMING_PORT_GAP_DAYS * DAY_MS,
    })),
  };
};

/**
 * El cierre de un lanzamiento: lo de Steam de su appid (lo de esta pasada o,
 * si Steam no contestó, lo último bueno guardado), luego el puesto en
 * deseados, los ports y el interés.
 */
export const completeRelease = (
  release: UpcomingRelease,
  context: { ranks: UpcomingWishlistRanks; steam: UpcomingSteamSnapshot | undefined },
): UpcomingRelease => {
  const withSteam = context.steam ? applySteamSnapshot(release, context.steam) : release;
  const next = markPorts(withRank(withSteam, context.ranks));
  return { ...next, interest: upcomingInterest(next) };
};

// ── El feed ─────────────────────────────────────────────────────────────────

/** El primer día firme del lanzamiento dentro de la ventana, o null. */
export const firstWindowDay = (
  release: UpcomingRelease,
  bounds: UpcomingWindowBounds,
): number | null => {
  let best: number | null = null;
  for (const date of release.dates) {
    if (date.precision !== 'day' || date.date === null) continue;
    if (date.date < bounds.from || date.date >= bounds.to) continue;
    if (best === null || date.date < best) best = date.date;
  }
  return best;
};

export type UpcomingAssembleInput = {
  now: number;
  /** null = IGDB no contestó: se conserva la ventana anterior. */
  window: { releases: UpcomingRelease[]; total: number } | null;
  /** null = se conserva «further out» anterior. */
  later: UpcomingRelease[] | null;
  /** Los meses que se pidieron en esta pasada; los demás salen del feed anterior. */
  months: Map<number, UpcomingRelease[]>;
  previous: UpcomingFeed;
};

/**
 * Las tres vistas. La ventana: los que tienen interés y un día firme dentro,
 * por día y, dentro del día, por interés. Los meses: los doce anteriores al
 * actual, del más antiguo al más reciente, en el orden de la consulta (más
 * valoraciones primero). «Further out»: por hype, sin repetir lo que ya está
 * en la ventana. `releases` lleva cada lanzamiento una sola vez.
 */
export const assembleUpcomingFeed = (input: UpcomingAssembleInput): UpcomingFeed => {
  const { now, previous } = input;
  const bounds = upcomingWindowBounds(now);
  const previousById = new Map(previous.releases.map((release) => [release.id, release]));
  const releases = new Map<string, UpcomingRelease>();
  const keep = (release: UpcomingRelease): string => {
    if (!releases.has(release.id)) releases.set(release.id, release);
    return release.id;
  };
  const keepPrevious = (ids: string[]): string[] =>
    ids.flatMap((id) => {
      const release = previousById.get(id);
      return release ? [keep(release)] : [];
    });

  let windowIds: string[];
  let windowTotal: number;
  if (input.window) {
    const shown = input.window.releases
      .filter((release) => hasUpcomingInterest(release))
      .map((release) => ({ release, day: firstWindowDay(release, bounds) }))
      .filter((entry): entry is { release: UpcomingRelease; day: number } => entry.day !== null)
      .sort(
        (a, b) =>
          a.day - b.day ||
          b.release.interest - a.release.interest ||
          a.release.title.localeCompare(b.release.title),
      );
    windowIds = shown.map((entry) => keep(entry.release));
    windowTotal = input.window.total;
  } else {
    windowIds = keepPrevious(previous.windowIds);
    windowTotal = previous.windowTotal;
  }

  const months: UpcomingMonth[] = upcomingPastMonths(now).map((month) => {
    const fresh = input.months.get(month);
    if (fresh) return { month, releaseIds: fresh.slice(0, UPCOMING_MONTH_LIMIT).map(keep) };
    const old = previous.months.find((entry) => entry.month === month);
    return { month, releaseIds: old ? keepPrevious(old.releaseIds) : [] };
  });

  const inWindow = new Set(windowIds);
  const laterIds = input.later
    ? input.later
        .filter((release) => !inWindow.has(release.id))
        .slice(0, UPCOMING_LATER_LIMIT)
        .map(keep)
    : keepPrevious(previous.laterIds.filter((id) => !inWindow.has(id)));

  return {
    generatedAt: now,
    releases: [...releases.values()],
    windowIds,
    windowTotal,
    months,
    laterIds,
  };
};
