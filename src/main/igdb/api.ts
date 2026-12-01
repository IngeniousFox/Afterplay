import { unixSecondsToUtcYear } from '../lib/titleMatch';
import { igdbRequest } from './client';
import { igdbImageUrl } from './images';
import { filterAndRankGames } from './rank';
import {
  igdbCollectionGamesResponseSchema,
  igdbDetailResponseSchema,
  igdbExternalBatchResponseSchema,
  igdbExternalGamesResponseSchema,
  igdbParentGamesResponseSchema,
  igdbGameVersionsResponseSchema,
  igdbSearchResponseSchema,
} from './schemas';
import type {
  CollectionGame,
  GameExternalData,
  IgdbGameDetail,
  IgdbSearchResult,
  ReleaseDatePrecision,
} from './types';

// `collections` en PLURAL, y esto no es un capricho de estilo: el campo
// `collection` (singular) que se pedía aquí desde el principio está MUERTO en
// la API v4 — comprobado en vivo el 2026-08-06, se acepta en la query y NO
// aparece jamás en la respuesta, exactamente el mismo fallo mudo que ya nos
// costó una tarde con external_games.category. Consecuencia real: el empujón
// de "saga dominante" del ranking (rank.ts) llevaba desde siempre sin
// dispararse ni una vez, porque para él todos los juegos tenían collection
// null. El vivo es `collections` y devuelve una LISTA de ids ("Super Mario
// Bros." pertenece a "Mario Bros.", "Super Mario Bros." y "Super Mario").
// Y `category` es el TERCERO del mismo grupo — comprobado en vivo el
// 2026-08-06 junto a los otros dos: se acepta y no viene nunca. El vivo es
// `game_type`, con el MISMO enum de ids (0 Main Game, 1 DLC, 2 Expansion,
// 3 Bundle, 5 Mod, 8 Remake, 9 Remaster, 11 Port, 13 Pack, 14 Update…),
// confirmado contra el endpoint /game_types.
//
// Este no era un empujón que no se disparaba: era un FILTRO que no filtraba.
// rank.ts descarta DLC, mods, expansiones y packs por categoría, y como
// `category` llegaba siempre indefinido, el `?? 0` los convertía a todos en
// "juego principal" y pasaban todos. O sea: el buscador de Add Game llevaba
// tiempo ofreciendo DLC y paquetes sueltos como si fueran juegos que dar de
// alta. Con game_type el filtro vuelve a hacer lo que dice su comentario.
const SEARCH_FIELDS =
  'name, cover.image_id, first_release_date, platforms.name, genres.name, summary, ' +
  'game_type, version_parent, parent_game, collections, total_rating_count, follows, hypes';

// IGDB's own "search" ordering es sobre todo relevancia de texto — no
// distingue el juego base de sus DLC/mods/ediciones sueltas ni de morralla
// poco relevante. Se pide un banco de candidatos bastante más grande del que
// se va a mostrar para que el ranking (rank.ts) tenga margen real donde
// elegir, y luego se recorta al límite que ve el usuario.
const CANDIDATE_POOL_SIZE = 60;
const RESULT_LIMIT = 25;

// El texto del usuario va dentro de comillas en el body APICalypse — una
// comilla suelta en lo que escriba rompería (o alteraría) la query entera.
const escapeQuery = (query: string): string => query.replace(/\\/g, '\\\\').replace(/"/g, '\\"');

const toReleaseYear = (unixSeconds: number | undefined): number | null =>
  unixSeconds === undefined ? null : unixSecondsToUtcYear(unixSeconds);

// ── Fecha de lanzamiento COMPLETA, con su precisión (PLAN-TO-PLAY.md §7bis) ──
//
// El dato ya viajaba en cada respuesta: `first_release_date` es un timestamp
// unix con día y mes que llevábamos desde el principio truncando a año. Lo que
// faltaba no era pedirlo, era saber CUÁNTO de él es de verdad — IGDB devuelve
// un timestamp concreto incluso cuando solo conoce el año, así que un juego
// "1994" a secas daría un "Dec 31, 1994" que miente.
//
// Esa precisión vive en release_dates. Y aquí hay un segundo campo muerto,
// también comprobado en vivo el 2026-08-06: `release_dates.category`, que es
// el que la documentación (y el diseño de este documento) daba por bueno, se
// acepta en la query y NUNCA viene — igual que collection. El vivo es
// `date_format`, con estos ids:
//
//   0 YYYYMMDD (día exacto) · 1 YYYYMM (solo mes) · 2 YYYY (solo año)
//   3-6 YYYYQ1..Q4 (trimestre) · 7 TBD (sin fecha; esas filas ni traen date)
//
// Un trimestre no es ni mes ni día: se degrada a año, que es lo más fino que
// se puede afirmar sin inventar.
const DATE_FORMAT_PRECISION: Record<number, ReleaseDatePrecision> = {
  0: 'day',
  1: 'month',
  2: 'year',
  3: 'year',
  4: 'year',
  5: 'year',
  6: 'year',
};

type RawReleaseDate = { date?: number; date_format?: number | { id: number } };

export type ResolvedRelease = { date: Date; precision: ReleaseDatePrecision } | null;

// La MÁS TEMPRANA de todas las fechas (una por plataforma/región) — la misma
// semántica que `first_release_date`, para que RELEASED no diga una cosa y el
// año de siempre otra. Sin fecha o sin formato conocido devuelve null: mejor
// quedarse con el año de toda la vida que estampar un día que nadie sabe.
export const resolveReleaseDate = (releaseDates: RawReleaseDate[] | undefined): ResolvedRelease => {
  let best: { seconds: number; precision: ReleaseDatePrecision } | null = null;

  for (const entry of releaseDates ?? []) {
    if (entry.date === undefined) continue;
    const formatId =
      typeof entry.date_format === 'number' ? entry.date_format : entry.date_format?.id;
    if (formatId === undefined) continue;
    const precision = DATE_FORMAT_PRECISION[formatId];
    if (precision === undefined) continue; // TBD (7) y cualquier id nuevo
    if (best === null || entry.date < best.seconds) {
      best = { seconds: entry.date, precision };
    }
  }

  return best === null ? null : { date: new Date(best.seconds * 1000), precision: best.precision };
};

const toCollections = (
  collections: { id: number; name: string }[] | undefined,
): { id: number; name: string }[] | null => (collections?.length ? collections : null);

// El appid de Steam de un juego sale de external_games, filtrando por la
// FUENTE. Dos avisos que costaron un rato averiguar, los dos comprobados
// contra la API en vivo:
//
//  1. `external_games.category` (el campo viejo) está DEPRECADO y ya no
//     devuelve nada: `where category = 1` responde 200 con lista VACÍA, no
//     con un error. Un fallo perfectamente mudo — el backfill terminaba
//     "bien" marcando 333 juegos como comprobados y cero encontrados.
//  2. `external.steam`, que el changelog de IGDB anuncia como su sustituto,
//     NO EXISTE en la API v4: responde 400 "Invalid field name".
//
// Lo que sí funciona es `external_game_source`, cuyo id para Steam es 1
// (comprobado contra /v4/external_game_sources). Si esto vuelve a quedarse
// a cero algún día, lo primero que hay que mirar es si ese id ha cambiado.
const STEAM_SOURCE_ID = 1;

// Primer intento de este arreglo: filtrar por `category` (dlc_addon/
// expansion/standalone_expansion) para decidir cuándo un `parent_game` debe
// GANARLE al appid propio. Comprobado en vivo contra la API y descartado: la
// entrada real de "The Binding of Isaac: Repentance" (igdbId 109241) viene
// con category = 0 (main_game) pese a ser, a todos los efectos de Steam, el
// contenido de una expansión — la categoría la rellena la comunidad y aquí
// no es de fiar. Lo que SÍ es de fiar es la relación en sí: `parent_game` es
// justo el campo con el que IGDB documenta "el juego base de esta versión",
// así que ahora se sigue siempre que exista, sin mirar la categoría.

// El parseo defensivo es a propósito: el uid viaja como string por contrato
// (otras tiendas meten ahí slugs y ASINs de Amazon), y un appid no numérico
// sería un dato corrupto que no debe colarse en la DB.
const parseSteamUid = (uid: string): number | null => {
  const appId = Number(uid);
  return Number.isInteger(appId) && appId > 0 ? appId : null;
};

// UN tráiler por juego, no la lista entera de vídeos.
//
// La lista trae de todo mezclado y en la ficha solo cabe uno. La primera
// versión de esto elegía por POSICIÓN —el último con "trailer" en el nombre—
// y estaba mal: el caso que lo destapó es "007 First Light", con 20 vídeos,
// donde el último llamado "Trailer" es material posterior al lanzamiento
// mientras que el bueno, "Launch Trailer", está en la posición 16. La
// posición no dice nada; el NOMBRE sí.
//
// Así que se puntúa por nombre y gana el mejor. El orden de preferencia no es
// una opinión, es lo que un tráiler promete: el de LANZAMIENTO es el que
// enseña el juego que existe. Detrás van los que enseñan algo concreto de él
// (historia, gameplay), luego los del anuncio —que son de años antes y a
// veces ni se parecen al juego final— y por último el "Trailer" a secas.
//
// La lista de RECHAZADOS es igual de importante: un "Dev Diary Episode 3" o
// un "Accolades Trailer" (el montaje de citas de prensa) no es lo que quieres
// ver al abrir una ficha, y un "Update"/"DLC"/"Season" enseña justo lo que NO
// es el juego base. Nunca dejan a un juego sin vídeo: si todo fuera
// rechazable se cogería igualmente el menos malo — comprobado sobre la
// biblioteca real (8-ago-2026), donde eso no le pasa a NI UN juego.
//
// Reparto real de lo que elige esta regla en esa biblioteca, de 955 juegos
// con vídeo: 356 un "Trailer" a secas, 281 un "Launch Trailer", 136 uno de
// gameplay, 132 de anuncio, 11 de historia y 39 el resto.
//
// null = este juego no tiene vídeo en IGDB (30 de 985, casi todo shovelware).
// La sección simplemente no lo enseña.

// Menor = mejor. Se recorre en orden y gana la primera que encaje.
const TRAILER_RANKS: [RegExp, number][] = [
  [/launch\s*trailer/i, 0],
  [/story\s*trailer/i, 1],
  [/gameplay\s*trailer/i, 2],
  [/(reveal|announcement)\s*trailer/i, 3],
  [/^\s*trailer\s*$/i, 4],
  [/trailer/i, 5],
  [/gameplay/i, 6],
  [/teaser/i, 7],
];

// Material que no es "el tráiler del juego": contenido posterior al
// lanzamiento, piezas de prensa y todo lo que es sobre el juego en vez de ser
// el juego.
const TRAILER_REJECTED =
  /dev\s*diary|accolades|update|season|dlc|expansion|pass|episode|patch|behind the|making of|soundtrack|interview|tga\s*\d{4}|awards/i;

const trailerScore = (name: string | undefined): number => {
  const label = name ?? '';
  if (TRAILER_REJECTED.test(label)) return 90;
  for (const [pattern, rank] of TRAILER_RANKS) if (pattern.test(label)) return rank;
  return 8;
};

export const pickTrailer = (
  videos: { video_id: string; name?: string }[] | undefined,
): IgdbGameDetail['trailer'] => {
  if (!videos || videos.length === 0) return null;

  // Entre dos con la misma puntuación gana el PRIMERO. IGDB los devuelve en
  // orden de alta, así que lo de más abajo tiende a ser lo añadido después
  // del lanzamiento — que es exactamente el fallo que esta función existe
  // para no repetir.
  let best = videos[0];
  let bestScore = trailerScore(videos[0].name);
  for (const video of videos.slice(1)) {
    const score = trailerScore(video.name);
    if (score < bestScore) {
      best = video;
      bestScore = score;
    }
  }
  return { videoId: best.video_id, name: best.name ?? null };
};

// EL PLAYTEST, y por qué "el primero que salga" no vale.
//
// Un mismo juego de IGDB puede tener VARIAS entradas de Steam, y no son
// intercambiables. El caso real (auditado sobre una biblioteca de 952 juegos
// con appid: 38 lo tenían mal):
//
//   Atomic Heart -> 668580  "Atomic Heart"            <- el juego
//                -> 2026960 "Atomic Heart Playtest"   <- una beta cerrada
//
// Un playtest es una app APARTE: sin página de tienda, sin etiquetas y sin
// logros. Quedarse con esa es dejar el juego mudo — y el orden lo decide
// IGDB, así que era una moneda al aire. El síntoma que lo destapó era además
// engañoso: SteamSpy sí contesta al appid del playtest (con las reseñas DE LA
// BETA, unas cien), así que un juego podía enseñar reseñas y no etiquetas.
//
// La regla: descartar los que se anuncien como prueba... salvo que eso deje
// la lista vacía. Eso último no es un detalle — IGDB llama "A Hat in Time -
// Beta Build" a la ÚNICA entrada de ese juego, y es la buena. Cuando no hay
// alternativa, un nombre feo no es motivo para tirar el único dato que hay.
//
// PERO ese respaldo vale SOLO cuando se está RELLENANDO un hueco. Ahí "una
// beta es mejor que nada" es verdad; sobrescribiendo un appid que ya existía
// no lo es: cambia un appid equivocado por otro, y encima por uno sin tienda,
// sin reseñas y sin logros del juego real. Por eso el rescate
// (findSteamAppIdCorrections) pasa `allowPlaytestFallback: false` y se queda
// sin candidato en vez de estampar la prueba — que es justo lo que este
// comentario ya prometía para el caso encontrado ("The Stanley Parable: Ultra
// Deluxe" apunta a la demo del original): no hay sibling limpio y se queda
// como está.
const PLAYTEST_NAME = /\b(playtest|demo|beta|test\s?server)\b/i;

const pickSteamAppId = <T extends { uid: string; name?: string }>(
  candidates: T[],
  { allowPlaytestFallback = true }: { allowPlaytestFallback?: boolean } = {},
): number | null => {
  const parsed = candidates
    .map((candidate) => ({ appId: parseSteamUid(candidate.uid), name: candidate.name ?? '' }))
    .filter((candidate): candidate is { appId: number; name: string } => candidate.appId !== null);
  if (parsed.length === 0) return null;

  const real = parsed.filter((candidate) => !PLAYTEST_NAME.test(candidate.name));
  if (real.length === 0 && !allowPlaytestFallback) return null;
  const pool = real.length > 0 ? real : parsed;

  // Y entre los que quedan, EL PRIMERO — el mismo criterio de siempre, a
  // propósito. El primer intento desempataba por appid más bajo ("el más
  // antiguo es el original") y se comprobó contra la biblioteca real antes de
  // darlo por bueno: movía 45 juegos en vez de 38, y entre ellos Far Cry 5,
  // que estaba BIEN. Cuando un mismo juego de IGDB tiene varias entradas de
  // Steam legítimas —secuelas, remakes y ediciones cuelgan a veces de la
  // misma ficha— elegir por número es elegir otro producto. Esta función
  // arregla playtests, y nada más: para todo lo demás se comporta igual que
  // antes.
  return pool[0].appId;
};

export const steamAppIdFromExternals = (
  externals: { uid: string; external_game_source?: number; name?: string }[] | undefined,
): number | null =>
  pickSteamAppId(
    (externals ?? []).filter((external) => external.external_game_source === STEAM_SOURCE_ID),
  );

// Tope de la búsqueda. Ningún título real se acerca (el más largo del mundo
// ronda los 130 caracteres); lo que sí llega más largo es un accidente — el
// caso real: un log de error pegado en la caja de búsqueda mandó 13KB de
// stack trace como query e IGDB lo devolvió con un 400 que parecía un fallo
// de la app. Se recorta y se busca lo que quepa, en vez de fallar.
const MAX_QUERY_LENGTH = 150;

export const searchGames = async (query: string): Promise<IgdbSearchResult[]> => {
  const escaped = escapeQuery(query.slice(0, MAX_QUERY_LENGTH));

  // IGDB's "search" pondera relevancia de texto y no hace bien el "a medio
  // escribir" — comprobado en vivo, buscar "pragmat" no encontraba
  // "Pragmata" (solo apareció al completar la palabra entera), justo lo
  // contrario de lo que hace falta en una caja que filtra mientras se
  // escribe. El operador `~ *"..."*` hace un "contiene" literal
  // case-insensitive, que sí encuentra prefijos/substrings a medias. Se
  // piden las dos en paralelo y se combinan: la de relevancia aporta
  // tolerancia a erratas y orden de palabras, la de wildcard aporta que no
  // se pierda nada por ir todavía a medio escribir.
  const relevanceBody = `fields ${SEARCH_FIELDS}; search "${escaped}"; limit ${CANDIDATE_POOL_SIZE};`;
  const wildcardBody = `fields ${SEARCH_FIELDS}; where name ~ *"${escaped}"*; limit ${CANDIDATE_POOL_SIZE};`;

  const [relevanceRaw, wildcardRaw] = await Promise.all([
    igdbRequest('games', relevanceBody),
    igdbRequest('games', wildcardBody),
  ]);

  const relevanceGames = igdbSearchResponseSchema.parse(relevanceRaw);
  const wildcardGames = igdbSearchResponseSchema.parse(wildcardRaw);

  // Dedupe por id — el mismo juego casi siempre sale en las dos listas.
  const gamesById = new Map<number, (typeof relevanceGames)[number]>();
  for (const game of [...relevanceGames, ...wildcardGames]) {
    gamesById.set(game.id, game);
  }

  // Cada candidato lleva los campos que rank.ts necesita para filtrar/
  // puntuar PEGADOS a los campos originales — así filterAndRankGames() puede
  // devolver los objetos completos y no hace falta volver a cruzarlos con
  // el array de partida.
  //
  // category ?? 0 y NO ?? -1: IGDB omite el campo directamente cuando vale 0
  // (main_game, el caso más común) — comprobado en vivo, "Cyberpunk 2077" no
  // trae `category` en la respuesta y aun así es category:0. Tratar "no
  // viene" como "desconocido y fuera" excluía el juego principal de CASI
  // toda búsqueda.
  const rankable = [...gamesById.values()].map((game) => ({
    ...game,
    category: game.game_type ?? 0,
    versionParent: game.version_parent ?? null,
    parentGame: game.parent_game ?? null,
    collections: game.collections ?? [],
    hasCover: game.cover !== undefined,
    totalRatingCount: game.total_rating_count ?? null,
    follows: game.follows ?? null,
    hypes: game.hypes ?? null,
    firstReleaseYear: toReleaseYear(game.first_release_date),
  }));

  const ranked = filterAndRankGames(rankable, query).slice(0, RESULT_LIMIT);

  return ranked.map((game) => ({
    igdbId: game.id,
    title: game.name,
    coverUrl: game.cover ? igdbImageUrl(game.cover.image_id, 'cover_big') : null,
    releaseYear: game.firstReleaseYear,
    platforms: game.platforms?.map((platform) => platform.name) ?? [],
    genres: game.genres?.map((genre) => genre.name) ?? [],
    summary: game.summary ?? null,
  }));
};

// Caché corta del detalle por igdbId. Existe por un patrón muy concreto: el
// renderer ya pide este MISMO detalle en cuanto se elige un juego en Add Game
// (para pintar el formulario), y resolveGameEnrichment lo vuelve a pedir al
// pulsar "Add" — la caché del renderer (staleTime Infinity) es invisible
// desde aquí, así que sin esto el botón pagaba una segunda ida y vuelta
// completa a IGDB por algo que ya se sabía, justo en la ruta crítica que el
// comentario de más abajo dice que se cuidó de no alargar.
// TTL corto (no Infinity como el renderer): esto es para coalescer las DOS
// llamadas de una misma sesión de alta, no una caché de catálogo — un detalle
// de IGDB puede cambiar (nueva carátula, categoría corregida) y cinco
// minutos es de sobra para cualquier "reviso el formulario y pulso Add".
const DETAIL_CACHE_TTL_MS = 5 * 60 * 1000;
const detailCache = new Map<number, { detail: IgdbGameDetail | null; expiresAt: number }>();

// Un TTL que solo se IGNORA no desaloja nada: la entrada caducada se quedaba
// en el mapa para siempre (el get la saltaba, pero nadie la borraba), y este
// proceso vive dias en la bandeja. Medido con la forma real de las entradas
// (script suelto, process.memoryUsage): 994 detalles retenidos en detailCache
// son 5,4 MB, y 300 sagas x 25 juegos en collectionCache, 5,3 MB — RAM muerta
// tras los 5 minutos de TTL. Barrer las caducadas al tocar el mapa deja vivo
// solo lo del ultimo TTL, y recorrer un mapa que tras cada barrido queda en
// unas pocas entradas cuesta microsegundos contra la llamada de red que viene
// detras.
const sweepExpired = <K, V extends { expiresAt: number }>(cache: Map<K, V>): void => {
  const now = Date.now();
  for (const [key, entry] of cache) {
    if (entry.expiresAt <= now) cache.delete(key);
  }
};

export const getGameDetails = async (
  igdbId: number,
  // `fresh`: los botones de REFRESCAR no pueden contestar con la caché (BIB-H29:
  // sin red, «Refresh everything» decía «Updated ratings…» con el detalle de
  // hace dos minutos). Lo que traen se guarda igual en la caché.
  { fresh = false }: { fresh?: boolean } = {},
): Promise<IgdbGameDetail | null> => {
  // El id va interpolado en el body: entero obligatorio, que por ahí no se
  // cuele texto arbitrario hacia la query.
  if (!Number.isInteger(igdbId)) {
    throw new Error(`igdbId inválido: ${igdbId}`);
  }

  // El barrido va ANTES del get: si esta entrada caducó, aquí es donde se
  // borra de verdad en vez de quedarse ocupando sitio hasta nunca.
  sweepExpired(detailCache);
  const cached = fresh ? undefined : detailCache.get(igdbId);
  if (cached && cached.expiresAt > Date.now()) return cached.detail;

  // collections.id/name pisa al `collections` pelado de SEARCH_FIELDS (la
  // expansión gana): en el detalle sí hace falta el NOMBRE de la saga, no
  // solo su id. release_dates trae la fecha completa con su precisión.
  const body =
    `fields ${SEARCH_FIELDS}, artworks.image_id, screenshots.image_id, ` +
    `collections.id, collections.name, release_dates.date, release_dates.date_format, ` +
    `involved_companies.company.name, involved_companies.developer, involved_companies.publisher, ` +
    `external_games.uid, external_games.external_game_source, external_games.name, ` +
    `videos.video_id, videos.name, ` +
    `aggregated_rating, aggregated_rating_count, rating, rating_count; ` +
    `where id = ${igdbId};`;
  const [game] = igdbDetailResponseSchema.parse(await igdbRequest('games', body));
  if (!game) {
    // También se cachea el "no existe" — un igdbId que ya no está en el
    // catálogo (lo quitaron) seguiría fallando igual en el segundo intento, y
    // así no se paga esa ida y vuelta dos veces por nada.
    detailCache.set(igdbId, { detail: null, expiresAt: Date.now() + DETAIL_CACHE_TTL_MS });
    return null;
  }

  const companies = game.involved_companies ?? [];

  // AQUÍ NO SE RESUELVE EL APPID DE LOS LOGROS, a propósito. La expansión
  // anidada de external_games ya viene en esta misma respuesta (gratis), pero
  // el appid definitivo puede necesitar 1-3 peticiones más si hay juego base
  // de por medio — y encadenarlas aquí las metía en la ruta crítica del alta,
  // que es justo lo que la volvió lenta al pulsar "Add". Se devuelven los dos
  // ingredientes crudos y quien los necesite llama a
  // resolveAchievementsSteamAppId(), que en el alta corre EN PARALELO con
  // HowLongToBeat y SteamGridDB (ver resolveGameEnrichment) — o sea, gratis
  // en tiempo de reloj. El renderer no usa el appid para nada.
  const detail: IgdbGameDetail = {
    directSteamAppId: steamAppIdFromExternals(game.external_games),
    parentIgdbId: game.parent_game ?? null,
    igdbId: game.id,
    // Sin fundir con total_rating — ver el porqué en schema.ts.
    ratingCritics: game.aggregated_rating ?? null,
    ratingCriticsCount: game.aggregated_rating_count ?? null,
    ratingUsers: game.rating ?? null,
    ratingUsersCount: game.rating_count ?? null,
    title: game.name,
    coverUrl: game.cover ? igdbImageUrl(game.cover.image_id, 'cover_big') : null,
    releaseYear: toReleaseYear(game.first_release_date),
    release: resolveReleaseDate(game.release_dates),
    igdbCollections: toCollections(game.collections),
    platforms: game.platforms?.map((platform) => platform.name) ?? [],
    genres: game.genres?.map((genre) => genre.name) ?? [],
    summary: game.summary ?? null,
    developer: companies.find((entry) => entry.developer)?.company.name ?? null,
    publisher: companies.find((entry) => entry.publisher)?.company.name ?? null,
    covers: game.cover ? [igdbImageUrl(game.cover.image_id, 'cover_big')] : [],
    heroes: game.artworks?.map((artwork) => igdbImageUrl(artwork.image_id, '1080p')) ?? [],
    // 1080p en vez de screenshot_big (889×500) — mismo aspect ratio 16:9,
    // pero a resolución completa. Es una transformación de Cloudinary, no un
    // tamaño pre-generado: si la screenshot original fuera más pequeña
    // (raro, la mayoría ya vienen a 1080p o más), Cloudinary la escala hacia
    // arriba en vez de fallar — nunca peor que el tamaño de antes.
    screenshots: game.screenshots?.map((shot) => igdbImageUrl(shot.image_id, '1080p')) ?? [],
    trailer: pickTrailer(game.videos),
  };
  detailCache.set(igdbId, { detail, expiresAt: Date.now() + DETAIL_CACHE_TTL_MS });
  return detail;
};

// Los datos externos de un LOTE de juegos, para el refresco de Ajustes y el de
// la cabecera del Plan (PLAN-TO-PLAY.md §5.1). A diferencia del refresco de UN
// juego (que reutiliza getGameDetails, gratis porque el detalle ya viaja
// entero), aquí pedir el detalle completo de cientos de juegos sería absurdo:
// esta query trae SOLO lo que se guarda —notas, sinopsis, sagas y fecha con
// precisión— y con `where id = (...)` una biblioteca entera cabe en 1-2
// peticiones. Por eso este backfill no necesita cola, ni progreso, ni botón de
// parar como los logros: termina en segundos.
//
// La sinopsis y la fecha completa viajan en el MISMO viaje que las notas a
// propósito (§7bis): cero proceso nuevo, cero peticiones extra, cero código
// específico para rellenar los juegos que ya existían.
//
// 400 por petición y no el límite real de IGDB (500): aquí una fila es un
// juego exacto (id único, sin el problema de external_games de varias filas
// por juego), pero el margen evita vivir pegado al tope por si IGDB lo baja.
const EXTERNAL_BATCH_SIZE = 400;

export const getGameExternalBatch = async (
  igdbIds: number[],
): Promise<Map<number, GameExternalData>> => {
  assertIntegerIds(igdbIds);
  const result = new Map<number, GameExternalData>();

  for (let start = 0; start < igdbIds.length; start += EXTERNAL_BATCH_SIZE) {
    const chunk = igdbIds.slice(start, start + EXTERNAL_BATCH_SIZE);
    const body =
      `fields aggregated_rating, aggregated_rating_count, rating, rating_count, summary, ` +
      `first_release_date, collections.id, collections.name, ` +
      `release_dates.date, release_dates.date_format; ` +
      `where id = (${chunk.join(',')}); limit ${chunk.length};`;
    const rows = igdbExternalBatchResponseSchema.parse(await igdbRequest('games', body));

    for (const row of rows) {
      const release = resolveReleaseDate(row.release_dates);
      result.set(row.id, {
        ratingCritics: row.aggregated_rating ?? null,
        ratingCriticsCount: row.aggregated_rating_count ?? null,
        ratingUsers: row.rating ?? null,
        ratingUsersCount: row.rating_count ?? null,
        summary: row.summary ?? null,
        igdbCollections: toCollections(row.collections),
        releaseYear: toReleaseYear(row.first_release_date),
        releaseDate: release?.date ?? null,
        releaseDatePrecision: release?.precision ?? null,
      });
    }
  }
  return result;
};

// Tope de filas que IGDB devuelve por respuesta. Importa de verdad: un juego
// puede tener VARIAS entradas de Steam (ediciones, paquetes regionales), así
// que el número de filas no es el de juegos pedidos — el que llama trocea en
// lotes bastante menores que esto para dejar margen de sobra.
const EXTERNAL_GAMES_PAGE_LIMIT = 500;

const assertIntegerIds = (igdbIds: number[]): void => {
  for (const igdbId of igdbIds) {
    if (!Number.isInteger(igdbId)) throw new Error(`igdbId inválido: ${igdbId}`);
  }
};

// El camino INVERSO: de un appid de Steam al juego de IGDB, si lo tienen.
//
// Es la puerta de vuelta de los juegos dados de alta solo con Steam (los que
// IGDB todavía no tenía cuando se añadieron): los tres refrescos preguntan
// por aquí, y el día que IGDB por fin lo mete, el juego recupera su id y con
// él todo lo que cuelga de tenerlo — sagas, tráiler, capturas, notas.
//
// appid -> igdbId, solo para los que IGDB conoce. Los ausentes del mapa
// simplemente no están todavía en su catálogo.
export const getIgdbIdsBySteamAppIds = async (appIds: number[]): Promise<Map<number, number>> => {
  const result = new Map<number, number>();
  const valid = appIds.filter((appId) => Number.isInteger(appId) && appId > 0);
  if (valid.length === 0) return result;

  // Los uid viajan como CADENA en external_games (otras tiendas meten ahí
  // slugs), así que la comparación va entrecomillada.
  const body =
    `fields game, uid; ` +
    `where uid = (${valid.map((appId) => `"${appId}"`).join(',')}) & ` +
    `external_game_source = ${STEAM_SOURCE_ID}; ` +
    `limit ${EXTERNAL_GAMES_PAGE_LIMIT};`;
  const rows = igdbExternalGamesResponseSchema.parse(await igdbRequest('external_games', body));

  for (const row of rows) {
    const appId = parseSteamUid(row.uid);
    // El primero gana, igual que en el camino de ida: un mismo appid puede
    // constar en varias filas (paquetes regionales) y cualquiera sirve.
    if (appId !== null && !result.has(appId)) result.set(appId, row.game);
  }
  return result;
};

// Los appids de Steam ATADOS DIRECTAMENTE a estos juegos.
//
// `allowPlaytestFallback` viaja tal cual hasta pickSteamAppId: en false, un
// juego cuyas únicas filas son pruebas se queda FUERA del mapa en vez de
// entrar con la prueba. Lo usa el rescate, que escribe encima de un appid ya
// guardado; el camino de resolver (que rellena huecos) lo deja en true.
const fetchSteamAppIdsDirect = async (
  igdbIds: number[],
  { allowPlaytestFallback = true }: { allowPlaytestFallback?: boolean } = {},
): Promise<Map<number, number>> => {
  const result = new Map<number, number>();
  if (igdbIds.length === 0) return result;

  const body =
    // `name` es lo que separa el juego de su playtest — ver pickSteamAppId.
    `fields game, uid, name; ` +
    `where game = (${igdbIds.join(',')}) & external_game_source = ${STEAM_SOURCE_ID}; ` +
    `limit ${EXTERNAL_GAMES_PAGE_LIMIT};`;
  const rows = igdbExternalGamesResponseSchema.parse(await igdbRequest('external_games', body));

  // Tocar techo significa que la respuesta viene CORTADA y hay juegos que se
  // quedarían fuera en silencio (marcados como "preguntados, no está en
  // Steam" sin haberlo estado nunca) — justo el fallo mudo que ya nos comió
  // una tarde. Se avisa fuerte en vez de dejarlo pasar.
  if (rows.length === EXTERNAL_GAMES_PAGE_LIMIT) {
    // Solo ASCII, misma convención que watcher/watcher.ts: la consola de
    // Windows no siempre usa UTF-8 y los acentos salen ilegibles.
    console.warn(
      `[steam] la respuesta de external_games toco el limite de ${EXTERNAL_GAMES_PAGE_LIMIT} filas - hay appids sin leer, baja el tamano de lote`,
    );
  }

  // Se agrupan TODAS las filas de cada juego antes de elegir. Antes ganaba la
  // primera ("cualquiera sirve"), y no era verdad: entre esas filas puede
  // estar el playtest, que no tiene ni tienda ni logros. Ver pickSteamAppId.
  const byGame = new Map<number, { uid: string; name?: string }[]>();
  for (const row of rows) {
    const list = byGame.get(row.game);
    if (list) list.push(row);
    else byGame.set(row.game, [row]);
  }
  for (const [game, candidates] of byGame) {
    const appId = pickSteamAppId(candidates, { allowPlaytestFallback });
    if (appId !== null) result.set(game, appId);
  }
  return result;
};

// Cuáles de estos juegos cuelgan de otro (expansiones, DLC, remasters) y DE
// QUIÉN: el rescate necesita el id del padre, no solo el sí/no, porque para un
// hijo el appid bueno es el del padre (ver findSteamAppIdCorrections).
//
// `truncated` no es adorno. Esta query lleva el mismo `limit 500` que sus
// hermanas, pero aquí una fila que falta no es un silencio: un hijo que se
// queda fuera de la respuesta pasa por huérfano, entra por el MOTIVO 2 y se
// lleva ESCRITO su propio appid — justo el que se descarta a propósito porque
// su catálogo de logros viene vacío. Durante un tiempo lo único que separaba
// eso de un fallo real era APPID_BATCH_SIZE (150) en external/refresh.ts: una
// constante de OTRO fichero, que un llamador nuevo se salta sin enterarse. Se
// devuelve el aviso y decide quien llama.
type ParentGames = { parentOf: Map<number, number>; truncated: boolean };

const fetchParentGames = async (igdbIds: number[]): Promise<ParentGames> => {
  const parentOf = new Map<number, number>();
  if (igdbIds.length === 0) return { parentOf, truncated: false };

  const rows = igdbParentGamesResponseSchema.parse(
    await igdbRequest(
      'games',
      `fields id, parent_game; where id = (${igdbIds.join(',')}) & parent_game != null; ` +
        `limit ${EXTERNAL_GAMES_PAGE_LIMIT};`,
    ),
  );
  for (const row of rows) parentOf.set(row.id, row.parent_game);
  return { parentOf, truncated: rows.length === EXTERNAL_GAMES_PAGE_LIMIT };
};

// EL RESCATE DE LOS QUE YA ESTÁN MAL GUARDADOS.
//
// La regla de pickSteamAppId solo actúa al RESOLVER, y un juego que ya tiene
// appid no se re-resuelve nunca: "teniéndolo, es identidad del juego". Esa
// frase valía cuando el appid guardado solo podía ser el bueno o ninguno —
// con el playtest de por medio hay un tercer estado, "tiene uno y es el
// equivocado", y por su cuenta no salía nunca de ahí.
//
// Corrige TRES cosas y ninguna más (ver los motivos dentro del bucle): un
// appid que apunta al playtest del propio juego, uno que apunta a un producto
// que no es este, y —en un juego CON juego base— uno que no es el del base.
// Un appid que sí figura en la ficha y no es una prueba no se toca jamás:
// para un juego sin padre eso es identidad del juego.
//
// El criterio de todo esto es UNO: dejar guardado lo que
// resolveAchievementsSteamAppId habría elegido hoy. Cualquier divergencia
// entre las dos deja un subgrupo atrapado en el tercer estado sin salida.
//
// DOS divergencias aceptadas, escritas para que no se lean como despistes.
// Una: el respaldo de PRUEBA. Al resolver un hueco, quedarse con el appid de
// un playtest es mejor que nada; aquí se escribe ENCIMA de uno guardado, así
// que una prueba sería cambiar un appid equivocado por otro peor — por eso
// las dos consultas de appids de abajo van con allowPlaytestFallback: false.
// Y dos: las EDICIONES (las propias y las del padre), que
// resolveAchievementsSteamAppId sí consulta y este rescate no — saltar de
// caja para corregir un appid guardado puede adoptar el de otro producto, y
// el criterio aquí es conservador: mejor dejar el hueco (o el appid que la
// propia ficha justifica) que escribir encima uno de una caja que nadie
// eligió.
//
// Quien la llame para UN juego (refreshGame.ts) tiene que contar además que
// la identidad de Steam ha cambiado: el veredicto 'had-it' de
// GameFullRefreshResult no lo distingue todavía — ver su comentario en
// types.ts.
export const findSteamAppIdCorrections = async (
  games: { igdbId: number; steamAppId: number }[],
): Promise<Map<number, number>> => {
  const result = new Map<number, number>();
  if (games.length === 0) return result;

  // QUIÉN TIENE PADRE, antes que nada. Sin esto, el MOTIVO 2 de abajo
  // deshacía a traición la regla del parent_game: para una expansión con
  // ficha propia, resolveAchievementsSteamAppId guarda A PROPÓSITO el appid
  // del JUEGO BASE (es donde vive el catálogo de logros; ver su cabecera y el
  // caso Binding of Isaac: Repentance). Ese appid del padre no aparece jamás
  // entre las filas del hijo, así que `current` salía undefined, se declaraba
  // "apunta a otro producto" y se estampaba el appid propio — justo el que la
  // otra regla descarta por venir con el catálogo de logros VACÍO.
  const { parentOf, truncated } = await fetchParentGames(games.map((game) => game.igdbId));

  // Y si esa respuesta vino CORTADA, no se corrige nada: los hijos que se
  // quedaron fuera pasarían por huérfanos y el MOTIVO 2 les estamparía su
  // propio appid. Mismo criterio que el techo de external_games de abajo — con
  // datos a medias no se escribe.
  if (truncated) {
    // Solo ASCII, convencion de la casa.
    console.warn(
      `[steam] la consulta de juegos base toco el limite de ${EXTERNAL_GAMES_PAGE_LIMIT} filas - no se corrige nada en este lote`,
    );
    return result;
  }

  const body =
    `fields game, uid, name; ` +
    `where game = (${games.map((game) => game.igdbId).join(',')}) & ` +
    `external_game_source = ${STEAM_SOURCE_ID}; ` +
    `limit ${EXTERNAL_GAMES_PAGE_LIMIT};`;

  // Las dos peticiones que quedan son independientes, así que van a la vez: la
  // de los padres solo se paga si en el lote hay alguno (fetchSteamAppIdsDirect
  // sale sin pedir nada con la lista vacía), que en una biblioteca normal es un
  // puñado de juegos. (Puede caer una tercera más abajo, por las ediciones de
  // los padres que no tengan appid directo — va después del techo a propósito.)
  //
  // Esta segunda no necesita su propia guarda de techo: como arriba ya se
  // devolvió si la respuesta de padres venía cortada, aquí hay como mucho 499
  // padres, y un padre que se quedara fuera de todos modos solo significa "no
  // sé su appid" — o sea NO corregir, que es el lado seguro.
  const parentIds = [...new Set(parentOf.values())];
  const [rawRows, parentAppIds] = await Promise.all([
    igdbRequest('external_games', body),
    // Sin respaldo de prueba: aquí se ESCRIBE encima de un appid que ya
    // existía, y una demo del padre no es mejor que el appid propio del hijo.
    fetchSteamAppIdsDirect(parentIds, { allowPlaytestFallback: false }),
  ]);
  const rows = igdbExternalGamesResponseSchema.parse(rawRows);

  // Techo tocado = respuesta CORTADA. Aquí eso no es un silencio como en sus
  // dos gemelas (allí una fila que falta significa "no se encontró appid" y
  // el juego se queda como estaba): aquí una fila que falta es exactamente lo
  // que dispara el MOTIVO 2, o sea una ESCRITURA que sustituye un appid bueno
  // por otro. Con la respuesta cortada no se corrige nada.
  if (rows.length === EXTERNAL_GAMES_PAGE_LIMIT) {
    // Solo ASCII, convencion de la casa.
    console.warn(
      `[steam] la revision de appids toco el limite de ${EXTERNAL_GAMES_PAGE_LIMIT} filas - no se corrige nada en este lote`,
    );
    return result;
  }

  // Y el respaldo por EDICIONES de los padres que no tienen entrada directa,
  // que es lo que le faltaba al MOTIVO 3 para cumplir el criterio de esta
  // función. resolveAchievementsSteamAppId, para un hijo, prueba el appid
  // directo del padre y DESPUÉS las ediciones del padre (el patrón Horizon
  // Zero Dawn: el juego base no está en Steam, su "Complete Edition" sí); aquí
  // se paraba en el directo, así que ese hijo se caía a los otros dos motivos
  // y —si su appid guardado era el de su propio playtest— acababa con su appid
  // PROPIO escrito, justo el que esta función descarta porque GetSchemaForGame
  // lo devuelve vacío. O sea que las dos no solo dejaban de coincidir:
  // escribían cosas DISTINTAS.
  //
  // Se pide después del techo de arriba (con la respuesta cortada no se
  // corrige nada, así que sería una petición tirada) y solo por los padres que
  // fallaron, igual que en getSteamAppIds: con la lista vacía no cuesta ni una
  // petición, que es el caso normal. Sin respaldo de prueba, por lo mismo que
  // la consulta directa de aquí arriba.
  const parentsWithoutAppId = parentIds.filter((parentId) => !parentAppIds.has(parentId));
  for (const [parentId, appId] of await fetchSteamAppIdsViaEditions(parentsWithoutAppId, {
    allowPlaytestFallback: false,
  })) {
    parentAppIds.set(parentId, appId);
  }

  const byGame = new Map<number, { uid: string; name?: string }[]>();
  for (const row of rows) {
    const list = byGame.get(row.game);
    if (list) list.push(row);
    else byGame.set(row.game, [row]);
  }

  for (const game of games) {
    // MOTIVO 3: el juego TIENE juego base y no lleva el appid del base.
    //
    // Aquí no hace falta mirar sus filas ni preguntarse nada: para un hijo,
    // resolveAchievementsSteamAppId manda SIEMPRE el appid del padre, porque el
    // propio devuelve el catálogo de logros vacío (Repentance 1426300 existe y
    // GetSchemaForGame lo da vacío; los logros están en Rebirth, 250900). Sin
    // este motivo quedaba un subgrupo atrapado: el hijo cuyo appid guardado es
    // su PROPIO appid limpio no caía ni por el motivo 1 (no es una prueba) ni
    // por el 2 (sí figura entre sus filas), o sea que el "tiene uno y es el
    // equivocado" que motivó todo el rescate no salía nunca de ahí — y encima
    // discrepando de lo que la resolución habría elegido ese mismo día.
    //
    // Solo cuando el padre tiene appid —el suyo directo o el de alguna de sus
    // ediciones, las dos vías que probaría la resolución—: si no lo tiene por
    // ninguna, no hay nada mejor que ofrecer y se sigue con los otros dos
    // motivos, que es también lo que haría ella (se quedaría con el appid
    // propio del hijo).
    const parentIgdbId = parentOf.get(game.igdbId);
    if (parentIgdbId !== undefined) {
      const parentAppId = parentAppIds.get(parentIgdbId);
      if (parentAppId !== undefined) {
        if (parentAppId !== game.steamAppId) result.set(game.igdbId, parentAppId);
        continue;
      }
    }

    const candidates = byGame.get(game.igdbId);
    if (!candidates || candidates.length === 0) continue;

    const current = candidates.find((c) => parseSteamUid(c.uid) === game.steamAppId);

    // MOTIVO 1: el guardado es una entrada de prueba de este mismo juego.
    const isPlaytest = current !== undefined && PLAYTEST_NAME.test(current.name ?? '');

    // MOTIVO 2: el guardado NO figura entre las entradas de Steam de este
    // juego. O sea, apunta a OTRO producto.
    //
    // Al principio este caso se dejaba en paz por prudencia ("no sabemos
    // quién tiene razón"). Lo que lo cambió fue mirar los cinco de la
    // biblioteca real, y que los cinco eran el mismo patrón: el appid del
    // juego VIEJO en una ficha que es la NUEVA. "Trails in the Sky 2nd
    // Chapter" —el remake, sin salir— llevaba el appid del original de 2015,
    // así que la ficha enseñaba su fecha de estreno futura y, debajo, tres
    // mil reseñas. Un juego que no ha salido no tiene reseñas: ese número no
    // era un hueco, era una mentira con aplomo. Igual Brothers (original en
    // vez de remake), Stanley Parable (la demo del original en vez de Ultra
    // Deluxe), Miles Morales y Atlas Fallen.
    //
    // Y es seguro justo donde daba miedo: un juego dado de alta SOLO con
    // Steam no puede caer aquí. Su igdbId se resuelve preguntando POR SU
    // APPID (adoptIgdb), así que si tiene ficha de IGDB es porque IGDB
    // relaciona ese appid con ella — y entonces `current` existe. Este motivo
    // solo alcanza a appids que nunca estuvieron anclados a un juego de Steam
    // de verdad.
    //
    // Y NUNCA para un juego con padre: ahí "no figura entre sus filas" es lo
    // NORMAL y lo correcto (ver fetchParentGames arriba). A esos se les sigue
    // mirando el playtest, que esa comprobación sí es válida. (Solo llegan aquí
    // los hijos cuyo padre no tiene appid conocido: los demás ya salieron por
    // el MOTIVO 3.)
    const isForeign = current === undefined && !parentOf.has(game.igdbId);

    if (!isPlaytest && !isForeign) continue;

    // SIN respaldo de prueba, al revés que al resolver: aquí ya hay un appid
    // guardado, y cambiarlo por una demo es cambiar un appid equivocado por
    // otro peor —sin tienda, sin reseñas y sin logros del juego real—. Si de
    // sus filas no sale ninguna limpia, no hay corrección que hacer. Ver la
    // cabecera de pickSteamAppId (el caso Stanley Parable).
    const better = pickSteamAppId(candidates, { allowPlaytestFallback: false });
    if (better !== null && better !== game.steamAppId) result.set(game.igdbId, better);
  }
  return result;
};

// Respaldo: el appid que lleva alguna EDICIÓN del juego.
//
// IGDB modela las ediciones como juegos aparte enlazados con version_parent,
// y el puerto de PC a menudo vive ahí en vez de en la ficha base — el caso
// real que lo destapó: "Horizon Zero Dawn" (base, PS4) no tiene Steam, pero
// "Horizon Zero Dawn: Complete Edition" sí (appid 1151640). Lo mismo con
// Forbidden West, Dark Souls (Prepare to Die) y Dead Island (GOTY).
//
// Se sigue SOLO version_parent, que es "esta es una edición de aquel juego".
// A propósito NO se usa parent_game (DLC, expansiones y remasters cuelgan de
// ahí: un remaster es otro producto con otros logros) ni el emparejado por
// nombre, que es justo como se cuelan juegos equivocados.
//
// `allowPlaytestFallback` viaja igual que en el camino directo, y por el mismo
// motivo: el rescate de appids ya guardados no puede aceptar la prueba de una
// edición como respuesta (ver findSteamAppIdCorrections).
const fetchSteamAppIdsViaEditions = async (
  igdbIds: number[],
  { allowPlaytestFallback = true }: { allowPlaytestFallback?: boolean } = {},
): Promise<Map<number, number>> => {
  const result = new Map<number, number>();
  if (igdbIds.length === 0) return result;

  const versions = igdbGameVersionsResponseSchema.parse(
    await igdbRequest(
      'games',
      `fields id, version_parent; where version_parent = (${igdbIds.join(',')}); limit ${EXTERNAL_GAMES_PAGE_LIMIT};`,
    ),
  );
  // Mismo aviso que el camino directo (fetchSteamAppIdsDirect): al tocar el
  // límite, hay ediciones sin leer y esos juegos quedan marcados como "no está
  // en Steam" sin estarlo — sin logros y sin pista de por qué. Solo ASCII, que
  // la consola de Windows no siempre usa UTF-8.
  if (versions.length === EXTERNAL_GAMES_PAGE_LIMIT) {
    console.warn(
      `[steam] la respuesta de ediciones toco el limite de ${EXTERNAL_GAMES_PAGE_LIMIT} filas - hay appids de ediciones sin leer, baja el tamano de lote`,
    );
  }
  if (versions.length === 0) return result;

  const appIdByVersion = await fetchSteamAppIdsDirect(
    versions.map((version) => version.id),
    { allowPlaytestFallback },
  );

  for (const version of versions) {
    if (result.has(version.version_parent)) continue;
    const appId = appIdByVersion.get(version.id);
    if (appId !== undefined) result.set(version.version_parent, appId);
  }
  return result;
};

// Appids de Steam de un LOTE de juegos (el backfill de logros). Devuelve
// igdbId -> appid solo para los que están en Steam; los ausentes del mapa
// simplemente no están (consolas, exclusivas de otras tiendas).
export const getSteamAppIds = async (igdbIds: number[]): Promise<Map<number, number>> => {
  if (igdbIds.length === 0) return new Map();
  assertIntegerIds(igdbIds);

  const direct = await fetchSteamAppIdsDirect(igdbIds);

  // El respaldo solo se paga por los que fallaron — en una biblioteca normal
  // son un puñado, así que es una petición extra pequeña, no otra ronda.
  const missing = igdbIds.filter((igdbId) => !direct.has(igdbId));
  if (missing.length === 0) return direct;

  for (const [igdbId, appId] of await fetchSteamAppIdsViaEditions(missing)) {
    direct.set(igdbId, appId);
  }
  return direct;
};

// El appid de UN juego a través de sus ediciones — para el alta, donde la
// consulta directa ya viajó gratis dentro del detalle (getGameDetails) y solo
// hace falta el respaldo si aquella no encontró nada.
export const getSteamAppIdViaEditions = async (igdbId: number): Promise<number | null> => {
  assertIntegerIds([igdbId]);
  return (await fetchSteamAppIdsViaEditions([igdbId])).get(igdbId) ?? null;
};

// EL appid con el que se piden los logros de un juego — el que acaba en la
// columna steamAppId. No siempre es el suyo propio, y ese es todo el asunto:
//
//   · Sin juego base: el propio si consta y, si no, el de alguna edición
//     (Horizon Zero Dawn, cuyo puerto de PC vive en la "Complete Edition").
//   · CON juego base: manda el del base. Comprobado en vivo con "The Binding
//     of Isaac: Repentance" (igdbId 109241) — su propio appid (1426300)
//     existe pero GetSchemaForGame lo devuelve VACÍO; los logros están todos
//     en "Rebirth" (250900), que es su parent_game. Un appid con catálogo
//     vacío es peor que ninguno: parece "comprobado y sin logros" en vez de
//     "hay que mirar en otro sitio".
//
// El orden importa para el RELOJ, no solo para el resultado: con juego base
// se prueba primero su vía directa, que es UNA petición (~180ms medidos) y
// resuelve el caso normal. Los respaldos, que son los caros, solo se pagan si
// aquello falla — y se piden A LA VEZ, porque son independientes entre sí.
export const resolveAchievementsSteamAppId = async (
  igdbId: number,
  parentIgdbId: number | null,
  directSteamAppId: number | null,
): Promise<number | null> => {
  if (parentIgdbId === null) {
    return directSteamAppId ?? (await getSteamAppIdViaEditions(igdbId));
  }

  const parentDirect = (await fetchSteamAppIdsDirect([parentIgdbId])).get(parentIgdbId);
  if (parentDirect !== undefined) return parentDirect;

  const [parentViaEditions, ownViaEditions] = await Promise.all([
    getSteamAppIdViaEditions(parentIgdbId),
    // Solo si el propio no constaba ya: pedirlo teniéndolo sería una
    // petición tirada.
    directSteamAppId === null ? getSteamAppIdViaEditions(igdbId) : Promise.resolve(null),
  ]);
  return parentViaEditions ?? directSteamAppId ?? ownViaEditions;
};

// ── La saga: los miembros de una colección (PLAN-TO-PLAY.md §3) ─────────────
//
// El carrusel de la ficha y el radar semanal preguntan lo MISMO —"qué juegos
// hay en estas colecciones"— solo que con distinto filtro de fecha, así que
// comparten esta función.
//
// Los tres filtros de la query, y por qué cada uno:
//  · `collections = (ids)` — PARÉNTESIS, y esto costó una prueba en vivo:
//    con llaves `{}` la respuesta venía SIEMPRE VACÍA en cuanto había más de
//    una colección. `{}` es "contiene TODAS estas" y `()` es "contiene alguna
//    de estas" — y ningún juego pertenece a la vez a Mario, GTA y Hollow
//    Knight, así que el radar y el carrusel habrían devuelto cero para
//    cualquiera con más de una saga, en silencio y para siempre. Un juego
//    pertenece a varias colecciones ("Super Mario Bros." está en tres) y aquí
//    se quieren los de CUALQUIERA de las suyas.
//  · `game_type = 0` — solo juegos principales. Sin esto, la saga de Hollow
//    Knight salía con siete entradas de las que CINCO eran DLC (Hidden
//    Dreams, Grimm Troupe, Godmaster…): el carrusel contaría una historia
//    falsa de una saga que en realidad tiene dos juegos. (Y `game_type` y no
//    `category`, que está muerto — ver arriba.)
//  · `version_parent = null` — fuera las reediciones ("Collector's Edition"),
//    que son el mismo juego otra vez.
//
// El tope existe porque hay mainlines largas de verdad: Pokémon ronda la
// treintena y un carrusel infinito no es una saga, es un catálogo.
const COLLECTION_GAMES_LIMIT = 25;

// Caché en memoria, sin tabla (§3.5): esto es dato DECORATIVO y volátil —
// una saga puede crecer cualquier semana. Mismo TTL y mismo espíritu que
// detailCache: coalescer las visitas seguidas a la misma ficha, no montar un
// catálogo local que luego haya que mantener.
const collectionCache = new Map<string, { games: CollectionGame[]; expiresAt: number }>();
const COLLECTION_CACHE_TTL_MS = 5 * 60 * 1000;

type CollectionRow = {
  id: number;
  name: string;
  cover?: { image_id: string };
  first_release_date?: number;
  release_dates?: { date?: number; date_format?: number | { id: number } }[];
  collections?: number[];
  game_type?: number;
  parent_game?: number;
};

const toCollectionGame = (row: CollectionRow): CollectionGame => {
  const release = resolveReleaseDate(row.release_dates);
  return {
    igdbId: row.id,
    title: row.name,
    coverUrl: row.cover ? igdbImageUrl(row.cover.image_id, 'cover_big') : null,
    releaseYear: toReleaseYear(row.first_release_date),
    releaseDate: release?.date ?? null,
    releaseDatePrecision: release?.precision ?? null,
    collectionIds: row.collections ?? [],
    editions: [],
  };
};

// Orden cronológico de salida (§3.2): NO se inventan etiquetas de
// secuela/precuela porque IGDB no tiene ese enlace — hay colección y fechas, y
// con eso la saga se cuenta sola. Lo anterior al juego que estás mirando es su
// precuela de facto; lo posterior, su secuela.
const byReleaseAsc = (a: CollectionGame, b: CollectionGame): number => {
  // Los sin fecha (anunciados en TBD) al final: no tienen sitio en una línea
  // temporal, y colarlos al principio con un 0 sería justo lo contrario.
  const left =
    a.releaseDate?.getTime() ?? (a.releaseYear !== null ? Date.UTC(a.releaseYear, 0) : Infinity);
  const right =
    b.releaseDate?.getTime() ?? (b.releaseYear !== null ? Date.UTC(b.releaseYear, 0) : Infinity);
  return left - right || a.title.localeCompare(b.title);
};

// ── Capítulos vs. EDICIONES de un capítulo ──
//
// `game_type = 0` (solo juegos principales) dejaba fuera algo que sí es parte
// de tu saga: la edición concreta que tienes tú. Comprobado en vivo el
// 2026-08-06 con la colección 3000 (Monument Valley): con el filtro viejo
// salían tres filas —MV, MV II, MV III— y "Monument Valley: Panoramic
// Edition", que es la que está en Steam y la que el usuario había dado de
// alta, no aparecía por ningún lado. Ni siquiera se marcaba a sí misma con el
// "YOU'RE HERE" al abrir su propia ficha: su saga la ignoraba.
//
// La ficha del vivo lo explica entera: id 203331, `game_type: 10` (Expanded
// Game), `parent_game: 8900` (Monument Valley), `version_parent: null` — o
// sea que el `version_parent = null` que había aquí para colar ediciones NO
// las cuela, porque IGDB engancha estas por `parent_game`. Quien filtraba de
// verdad era `game_type`.
//
// Estos cuatro tipos no son otro capítulo: son el MISMO en otra caja, y por
// eso no ganan hueco propio en la línea temporal —eso convertiría una saga de
// tres en una lista de siete con la misma carátula repetida— sino que se
// pliegan sobre su capítulo. Los DLC (1), expansiones (2), packs (3, 13) y
// updates (14) siguen fuera: esos no son ni capítulo ni edición.
const EDITION_GAME_TYPES = [8, 9, 10, 11] as const;

// Filas pedidas a IGDB, que ya no son lo mismo que capítulos devueltos: una
// saga con muchas reediciones gasta filas sin sumar huecos. El margen sobre
// COLLECTION_GAMES_LIMIT es de seis a uno para que el recorte lo decida
// siempre el tope de capítulos y no el de filas — medido en vivo, las peores
// (Resident Evil, Call of Duty, Final Fantasy, Super Mario) van de dos a
// tres filas por capítulo.
const COLLECTION_ROWS_LIMIT = 150;

export const getCollectionGames = async (collectionIds: number[]): Promise<CollectionGame[]> => {
  assertIntegerIds(collectionIds);
  if (collectionIds.length === 0) return [];

  const key = [...collectionIds].sort((a, b) => a - b).join(',');
  // Mismo barrido que detailCache y por el mismo motivo — ver sweepExpired.
  sweepExpired(collectionCache);
  const cached = collectionCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.games;

  const body =
    `fields name, cover.image_id, first_release_date, collections, game_type, parent_game, ` +
    `release_dates.date, release_dates.date_format; ` +
    // La lista sobre un campo ESCALAR es "cualquiera de estos" (comprobado en
    // vivo): nada que ver con el `(…)` de contención sobre `collections`, que
    // es un array. Misma sintaxis, dos significados.
    `where collections = (${key}) & version_parent = null ` +
    `& game_type = (0,${EDITION_GAME_TYPES.join(',')}); ` +
    `sort first_release_date asc; limit ${COLLECTION_ROWS_LIMIT};`;
  const rows = igdbCollectionGamesResponseSchema.parse(await igdbRequest('games', body));

  const games = foldEditionsIntoChapters(rows).sort(byReleaseAsc).slice(0, COLLECTION_GAMES_LIMIT);
  collectionCache.set(key, { games, expiresAt: Date.now() + COLLECTION_CACHE_TTL_MS });
  return games;
};

// Cada edición va a parar a su capítulo por `parent_game`. Las huérfanas —una
// reedición cuyo juego base no está en esta colección— se caen: sin capítulo
// donde plegarse no tienen sitio, y darles hueco propio sería justo el
// problema que esto viene a evitar.
const foldEditionsIntoChapters = (rows: CollectionRow[]): CollectionGame[] => {
  const chapters: CollectionGame[] = [];
  const editions: CollectionRow[] = [];
  for (const row of rows) {
    if ((row.game_type ?? 0) === 0) chapters.push(toCollectionGame(row));
    else if (row.parent_game !== undefined) editions.push(row);
  }

  const byIgdbId = new Map(chapters.map((chapter) => [chapter.igdbId, chapter]));
  // En el orden en que vinieron, que es `first_release_date asc`: si tienes
  // dos ediciones del mismo capítulo, gana la más antigua — determinista, y
  // el caso es raro de por sí.
  for (const row of editions) {
    byIgdbId.get(row.parent_game as number)?.editions.push({
      igdbId: row.id,
      title: row.name,
      coverUrl: row.cover ? igdbImageUrl(row.cover.image_id, 'cover_big') : null,
    });
  }
  return chapters;
};

// Lo que el radar sale a buscar (§4.2): juegos de estas colecciones con fecha
// FUTURA. Sin caché — corre una vez por semana, y cachear cinco minutos algo
// que se pide cada siete días no ahorra nada.
//
// Los anunciados SIN fecha (TBD) quedan fuera a propósito: son sobre todo
// fichas especulativas viejas que nadie ha vuelto a tocar, y meterlas
// convertiría el horizonte en un cajón de sastre.
export const getUpcomingCollectionGames = async (
  collectionIds: number[],
  afterSeconds: number,
): Promise<CollectionGame[]> => {
  assertIntegerIds(collectionIds);
  if (collectionIds.length === 0) return [];

  const found = new Map<number, CollectionGame>();
  // Se trocea porque el `where ... = {…}` lleva los ids en el propio cuerpo y
  // una biblioteca grande puede tener cientos de colecciones distintas.
  for (let start = 0; start < collectionIds.length; start += COLLECTION_CHUNK) {
    const chunk = collectionIds.slice(start, start + COLLECTION_CHUNK);
    const body =
      `fields name, cover.image_id, first_release_date, ` +
      `release_dates.date, release_dates.date_format, collections; ` +
      `where collections = (${chunk.join(',')}) & first_release_date > ${Math.floor(afterSeconds)} ` +
      `& game_type = 0 & version_parent = null; ` +
      `sort first_release_date asc; limit ${UPCOMING_LIMIT};`;
    const rows = igdbCollectionGamesResponseSchema.parse(await igdbRequest('games', body));
    // Techo tocado = respuesta CORTADA, igual que en sus tres hermanas de este
    // fichero (fetchSteamAppIdsDirect, las ediciones y la revisión de appids):
    // el radar descubriría MENOS anuncios de los que hay y no quedaría rastro
    // en ninguna parte. Aquí no se puede hacer nada mejor que decirlo —lo que
    // llegó vale igual—, pero decirlo es justo lo que el comentario de
    // UPCOMING_LIMIT promete. Solo ASCII, que la consola de Windows no siempre
    // usa UTF-8.
    if (rows.length === UPCOMING_LIMIT) {
      console.warn(
        `[radar] la busqueda de anuncios toco el limite de ${UPCOMING_LIMIT} filas - hay anuncios sin leer, baja el tamano de COLLECTION_CHUNK`,
      );
    }
    for (const row of rows) found.set(row.id, toCollectionGame(row));
  }
  return [...found.values()].sort(byReleaseAsc);
};

// Colecciones por petición. Van en el cuerpo de la query, así que el límite
// real es la longitud del body — 200 ids son unos 1.400 caracteres, de sobra.
const COLLECTION_CHUNK = 200;
// Y el tope de filas por respuesta. 500 es el máximo de IGDB; un radar que
// devolviera 500 anuncios de golpe sería un problema distinto (y se avisa).
const UPCOMING_LIMIT = 500;
