import { UPCOMING_IGDB_PLATFORM_IDS, UPCOMING_PLATFORMS } from '../../shared/upcoming';
import {
  UPCOMING_LATER_LIMIT,
  UPCOMING_MONTH_GAME_TYPES,
  UPCOMING_MONTH_LIMIT,
  UPCOMING_STEAM_TAGS,
  UPCOMING_WINDOW_GAME_TYPES,
  ranksFromSearchPage,
} from './build';
import {
  igdbUpcomingGamesResponseSchema,
  igdbWindowResponseSchema,
  steamGetItemsResponseSchema,
  steamSearchResponseSchema,
  steamTagListResponseSchema,
  type IgdbUpcomingGame,
  type IgdbWindowRow,
  type SteamUpcomingItem,
} from './schemas';

// LAS CONSULTAS del calendario de Upcoming (docs/AFTERPLAY-2.0.md §15.9): a
// IGDB por su cliente de siempre y a la tienda pública de Steam. Cada función
// hace sus llamadas por el TRANSPORTE que recibe, y lo valida con Zod: así los
// tests las prueban sin red y la pasada (pass.ts) decide qué hacer si una
// falla. Ninguna reintenta: un fallo sube tal cual y la pasada conserva lo
// último bueno.

export type UpcomingTransport = {
  /** POST a IGDB (`igdb/client.ts` igdbRequest en la app). */
  igdb: (endpoint: string, body: string) => Promise<unknown>;
  /** GET a la tienda de Steam con parámetros de query; devuelve el JSON. */
  steam: (url: string, params: Record<string, string | number>) => Promise<unknown>;
  /** La pausa entre dos llamadas seguidas (~350 ms en la app; nada en los tests). */
  pause: () => Promise<void>;
  /**
   * La pausa entre dos páginas del BUSCADOR de la tienda (store.steampowered.com),
   * que corta con un 429 mucho antes que la API: en la prueba en vivo cortó
   * tras 30 páginas seguidas a 350 ms. Si falta, vale `pause`.
   */
  searchPause?: () => Promise<void>;
};

const searchPause = (transport: UpcomingTransport): Promise<void> =>
  (transport.searchPause ?? transport.pause)();

const PLATFORM_IDS = UPCOMING_PLATFORMS.map(
  (platform) => UPCOMING_IGDB_PLATFORM_IDS[platform],
).join(',');

// Los campos del juego, iguales en las tres consultas para que el armado los
// trate igual. external_games.name para saltarse los playtests al elegir el
// appid (igdb/api.ts pickSteamAppId).
const GAME_FIELDS = [
  'name',
  'hypes',
  'cover.image_id',
  'first_release_date',
  'game_type',
  'version_parent',
  'total_rating',
  'total_rating_count',
  'summary',
  'genres.name',
  'collections.name',
  'videos.video_id',
  'videos.name',
  'external_games.uid',
  'external_games.external_game_source',
  'external_games.name',
  'involved_companies.developer',
  'involved_companies.company.name',
  'platforms',
];

const toSeconds = (ms: number): number => Math.floor(ms / 1000);

// ── IGDB ────────────────────────────────────────────────────────────────────

/** Filas por página de la ventana (el máximo de IGDB). */
export const IGDB_PAGE_SIZE = 500;
// Tope de páginas por si algún día la ventana creciera sin control: 8
// semanas reales eran ~5.000 filas (10 páginas).
const IGDB_MAX_PAGES = 20;

export const windowQuery = (fromMs: number, toMs: number, offset: number): string =>
  `fields date,date_format,platform,${GAME_FIELDS.map((field) => `game.${field}`).join(',')}; ` +
  `where platform = (${PLATFORM_IDS}) & date_format = 0 & date >= ${toSeconds(fromMs)} & date < ${toSeconds(toMs)}; ` +
  `sort date asc; limit ${IGDB_PAGE_SIZE}; offset ${offset};`;

/** Todas las filas de release_dates con día concreto en la ventana, paginando. */
export const fetchWindowRows = async (
  transport: UpcomingTransport,
  fromMs: number,
  toMs: number,
): Promise<IgdbWindowRow[]> => {
  const rows: IgdbWindowRow[] = [];
  for (let page = 0; page < IGDB_MAX_PAGES; page += 1) {
    if (page > 0) await transport.pause();
    const batch = igdbWindowResponseSchema.parse(
      await transport.igdb('release_dates', windowQuery(fromMs, toMs, page * IGDB_PAGE_SIZE)),
    );
    rows.push(...batch);
    if (batch.length < IGDB_PAGE_SIZE) break;
  }
  return rows;
};

const releaseDateFields = 'release_dates.date,release_dates.platform,release_dates.date_format';

export const monthQuery = (fromMs: number, toMs: number): string =>
  `fields ${GAME_FIELDS.join(',')},${releaseDateFields}; ` +
  `where platforms = (${PLATFORM_IDS}) & game_type = (${UPCOMING_MONTH_GAME_TYPES.join(',')}) & version_parent = null & ` +
  `first_release_date >= ${toSeconds(fromMs)} & first_release_date < ${toSeconds(toMs)} & ` +
  `(total_rating_count >= 8 | hypes >= 40); sort total_rating_count desc; limit ${UPCOMING_MONTH_LIMIT};`;

/** Los más valorados cuyo PRIMER estreno cae en el mes (así los ports no entran). */
export const fetchMonthGames = async (
  transport: UpcomingTransport,
  monthStart: number,
  nextMonthStart: number,
): Promise<IgdbUpcomingGame[]> =>
  igdbUpcomingGamesResponseSchema.parse(
    await transport.igdb('games', monthQuery(monthStart, nextMonthStart)),
  );

export const laterQuery = (fromMs: number): string =>
  `fields ${GAME_FIELDS.join(',')},${releaseDateFields}; ` +
  `where platforms = (${PLATFORM_IDS}) & game_type = (${UPCOMING_WINDOW_GAME_TYPES.join(',')}) & version_parent = null & hypes >= 45 & ` +
  `(first_release_date >= ${toSeconds(fromMs)} | first_release_date = null); sort hypes desc; limit ${UPCOMING_LATER_LIMIT};`;

/** «Further out»: lo más esperado que sale después de la ventana o no tiene fecha. */
export const fetchLaterGames = async (
  transport: UpcomingTransport,
  fromMs: number,
): Promise<IgdbUpcomingGame[]> =>
  igdbUpcomingGamesResponseSchema.parse(await transport.igdb('games', laterQuery(fromMs)));

// ── Steam ───────────────────────────────────────────────────────────────────

const GET_ITEMS_URL = 'https://api.steampowered.com/IStoreBrowseService/GetItems/v1/';
const TAG_LIST_URL = 'https://api.steampowered.com/IStoreService/GetTagList/v1/';
const SEARCH_URL = 'https://store.steampowered.com/search/results/';

/** appids por llamada a GetItems: viajan en la query string (ver steam/tags.ts). */
export const STEAM_ITEMS_BATCH = 50;
export const STEAM_SEARCH_PAGE = 100;
/** Páginas del orden de deseados: los 3.000 primeros. */
export const STEAM_WISHLIST_PAGES = 25;
/** Páginas de «próximamente» populares que se miran para los estrenos solo de Steam. */
export const STEAM_COMING_SOON_PAGES = 3;

/** Las fichas de la tienda de un lote de appids (fecha, etiquetas, reseñas, demo, portada). */
export const fetchSteamItems = async (
  transport: UpcomingTransport,
  appIds: number[],
): Promise<Map<number, SteamUpcomingItem>> => {
  const items = new Map<number, SteamUpcomingItem>();
  const valid = [...new Set(appIds.filter((appId) => Number.isInteger(appId) && appId > 0))];
  for (let start = 0; start < valid.length; start += STEAM_ITEMS_BATCH) {
    if (start > 0) await transport.pause();
    const batch = valid.slice(start, start + STEAM_ITEMS_BATCH);
    const parsed = steamGetItemsResponseSchema.parse(
      await transport.steam(GET_ITEMS_URL, {
        input_json: JSON.stringify({
          ids: batch.map((appid) => ({ appid })),
          context: { language: 'english', country_code: 'US' },
          data_request: {
            include_release: true,
            include_tag_count: UPCOMING_STEAM_TAGS,
            include_reviews: true,
            include_basic_info: true,
            include_assets: true,
          },
        }),
      }),
    );
    for (const item of parsed.response.store_items ?? []) {
      if (item.appid !== undefined) items.set(item.appid, item);
    }
  }
  return items;
};

/** El diccionario de etiquetas de Steam (número → nombre). */
export const fetchSteamTagNames = async (
  transport: UpcomingTransport,
): Promise<Map<number, string>> => {
  const parsed = steamTagListResponseSchema.parse(
    await transport.steam(TAG_LIST_URL, { language: 'english' }),
  );
  return new Map(parsed.response.tags.map((tag) => [tag.tagid, tag.name]));
};

const searchPage = async (
  transport: UpcomingTransport,
  filter: 'popularwishlist' | 'popularcomingsoon',
  start: number,
): Promise<(string | undefined)[]> => {
  const parsed = steamSearchResponseSchema.parse(
    await transport.steam(SEARCH_URL, {
      filter,
      json: 1,
      count: STEAM_SEARCH_PAGE,
      start,
      cc: 'es',
      l: 'english',
    }),
  );
  return (parsed.items ?? []).map((item) => item.logo);
};

/**
 * El orden GLOBAL de más deseados de la tienda (no la lista de nadie): pares
 * [appid, puesto] de los 3.000 primeros. Si una página falla, falla entero:
 * medio orden mezclado con el viejo daría puestos que no son de ningún día.
 */
export const fetchWishlistOrder = async (
  transport: UpcomingTransport,
): Promise<[number, number][]> => {
  const entries: [number, number][] = [];
  for (let page = 0; page < STEAM_WISHLIST_PAGES; page += 1) {
    if (page > 0) await searchPause(transport);
    const start = page * STEAM_SEARCH_PAGE;
    const logos = await searchPage(transport, 'popularwishlist', start);
    entries.push(...ranksFromSearchPage(logos, start));
    if (logos.length < STEAM_SEARCH_PAGE) break;
  }
  return entries;
};

/** Los appids de «próximamente» más populares, en orden. */
export const fetchComingSoon = async (transport: UpcomingTransport): Promise<number[]> => {
  const appIds: number[] = [];
  for (let page = 0; page < STEAM_COMING_SOON_PAGES; page += 1) {
    if (page > 0) await searchPause(transport);
    const start = page * STEAM_SEARCH_PAGE;
    const logos = await searchPage(transport, 'popularcomingsoon', start);
    appIds.push(...ranksFromSearchPage(logos, start).map(([appId]) => appId));
    if (logos.length < STEAM_SEARCH_PAGE) break;
  }
  return appIds;
};
