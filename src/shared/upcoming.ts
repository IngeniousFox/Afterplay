// UPCOMING: el calendario de lanzamientos dentro de Plan (lo que salió, lo que
// sale estas semanas y lo que viene). Este fichero es el CONTRATO entre el main
// (que lo arma con IGDB y la tienda de Steam y lo guarda en una caché local) y
// el renderer (que lo pinta). Puro: ni Electron ni red.
//
// Reglas que el contrato da por hechas (ver docs/AFTERPLAY-2.0.md §15.9):
//   · IGDB pone la lista: qué sale, en qué plataforma, qué día, cuánto se
//     espera, de qué saga es. Steam completa lo de PC cuando el juego tiene
//     ficha allí, y aporta los estrenos de PC que IGDB no trae.
//   · Seguir un lanzamiento es añadirlo al Plan. Afterplay NO lee la lista de
//     deseados de nadie; `steamWishlistRank` es el orden GLOBAL de la tienda.
//   · La caché es local a este PC (userData/upcoming.json): es información
//     pública que cada PC puede volver a pedir. No viaja con el sync.

/** Las plataformas que cubre el calendario, en el orden en que se pintan. */
export const UPCOMING_PLATFORMS = ['pc', 'switch', 'switch2', 'ps5', 'xbox'] as const;
export type UpcomingPlatform = (typeof UPCOMING_PLATFORMS)[number];

export const UPCOMING_PLATFORM_LABELS: Record<UpcomingPlatform, string> = {
  pc: 'PC',
  switch: 'Switch',
  switch2: 'Switch 2',
  ps5: 'PS5',
  xbox: 'Xbox',
};

/** Ids de plataforma de IGDB. */
export const UPCOMING_IGDB_PLATFORM_IDS: Record<UpcomingPlatform, number> = {
  pc: 6,
  switch: 130,
  switch2: 508,
  ps5: 167,
  xbox: 169,
};

/**
 * Con qué precisión se conoce una fecha. Nunca se finge un día: un «2027» se
 * pinta como «2027», no como 31 de diciembre.
 */
export type UpcomingDatePrecision = 'day' | 'month' | 'quarter' | 'year' | 'tba';

/** La fecha de salida en UNA plataforma. */
export type UpcomingPlatformDate = {
  platform: UpcomingPlatform;
  /** Medianoche UTC del día (o del último día del periodo si no es 'day'). null si 'tba'. */
  date: number | null;
  precision: UpcomingDatePrecision;
  /** De dónde sale esta fecha. La de Steam manda en PC mientras el juego no ha salido allí. */
  source: 'igdb' | 'steam';
  /**
   * El juego llegó a esta plataforma más de 60 días después de su primer
   * estreno en cualquier otra: es un port, no una novedad.
   */
  port: boolean;
};

export type UpcomingSteamReviews = { percentPositive: number; count: number };

/** Un lanzamiento, con todo lo que la pantalla sabe de él. */
export type UpcomingRelease = {
  /** Estable: `igdb:<id>` o, si solo lo conoce Steam, `steam:<appid>`. */
  id: string;
  igdbId: number | null;
  steamAppId: number | null;
  title: string;
  /** URL remota de la portada vertical (IGDB cover_big o library_capsule de Steam). */
  coverUrl: string | null;
  summary: string | null;
  developer: string | null;
  /** La saga de IGDB (nombre e id de colección), si tiene. */
  collection: { id: number; name: string } | null;
  /** Géneros de IGDB (siempre) y etiquetas de Steam (solo si tiene ficha allí). */
  genres: string[];
  steamTags: string[];
  /** Una fecha por plataforma en la que sale. Nunca vacío. */
  dates: UpcomingPlatformDate[];
  /** Primer estreno del juego en cualquier plataforma (ms), si ya ocurrió o se conoce. */
  firstReleaseAt: number | null;
  /** Interés antes de salir. */
  hype: number;
  /** Puesto en el orden global de más deseados de Steam (1 = el más deseado), o null si no está entre los leídos. */
  steamWishlistRank: number | null;
  /** Nota después de salir. */
  rating: number | null;
  ratingCount: number;
  steamReviews: UpcomingSteamReviews | null;
  /** Hay demo jugable en Steam ahora. */
  hasDemo: boolean;
  /** Id de vídeo de YouTube del tráiler elegido (misma regla que la ficha), o null. */
  trailerVideoId: string | null;
  /** Solo lo conoce Steam: IGDB no lo listó. */
  steamOnly: boolean;
  /** Interés combinado (ver `upcomingInterest`): ordena y da tamaño. */
  interest: number;
};

/** Un mes ya pasado: los más valorados de su primer estreno. */
export type UpcomingMonth = {
  /** Primer día del mes, medianoche UTC. */
  month: number;
  releaseIds: string[];
};

export type UpcomingFeed = {
  /** Cuándo se armó (ms). null si aún no hay caché. */
  generatedAt: number | null;
  /** Todos los lanzamientos referidos por las tres vistas. */
  releases: UpcomingRelease[];
  /** «These weeks»: ids con día concreto entre 21 días atrás y 35 hacia delante. */
  windowIds: string[];
  /** Cuántos lanzamientos con día concreto había en esa ventana antes de filtrar por interés. */
  windowTotal: number;
  /** Los doce meses anteriores, del más antiguo al más reciente. */
  months: UpcomingMonth[];
  /** «Further out»: lo más esperado que cae más allá de la ventana, por hype. */
  laterIds: string[];
};

export const EMPTY_UPCOMING_FEED: UpcomingFeed = {
  generatedAt: null,
  releases: [],
  windowIds: [],
  windowTotal: 0,
  months: [],
  laterIds: [],
};

/** En qué anda la pasada que arma el calendario. */
export type UpcomingStatus = {
  state: 'idle' | 'running' | 'error';
  /** Última carga completa con éxito (ms). */
  lastSuccessAt: number | null;
  /** Mensaje en inglés listo para pintar si la última pasada falló. */
  error: string | null;
  /** Faltan las claves de IGDB en Ajustes: no se puede cargar nada. */
  missingCredentials: boolean;
};

// ── Reglas puras ────────────────────────────────────────────────────────────

export const UPCOMING_WINDOW_DAYS_BACK = 21;
export const UPCOMING_WINDOW_DAYS_AHEAD = 35;
export const UPCOMING_MONTHS_BACK = 12;
export const UPCOMING_PORT_GAP_DAYS = 60;
/** Cuántos puestos del orden de deseados de Steam se leen. */
export const UPCOMING_WISHLIST_DEPTH = 3000;

/**
 * Interés combinado de las tres señales. No son comparables entre sí; esta
 * suma solo sirve para ordenar dentro de un día y dar tamaño a la portada.
 * Es la misma fórmula con la que se validó la pantalla con datos reales.
 */
export const upcomingInterest = (release: {
  hype: number;
  ratingCount: number;
  steamWishlistRank: number | null;
}): number =>
  Math.round(
    release.hype * 3 +
      release.ratingCount * 2 +
      (release.steamWishlistRank
        ? Math.max(0, (UPCOMING_WISHLIST_DEPTH - release.steamWishlistRank) / 12)
        : 0),
  );

/** Tamaño de portada: 1 (grande), 2 (media) o 3 (pequeña). */
export const upcomingTier = (interest: number): 1 | 2 | 3 =>
  interest >= 150 ? 1 : interest >= 40 ? 2 : 3;

/** ¿Tiene algún interés medido? Sin él, no se pinta en el calendario por días. */
export const hasUpcomingInterest = (release: {
  hype: number;
  ratingCount: number;
  steamWishlistRank: number | null;
  steamOnly: boolean;
}): boolean =>
  release.hype >= 3 ||
  release.ratingCount >= 3 ||
  (release.steamWishlistRank !== null && release.steamWishlistRank <= 2500) ||
  release.steamOnly;

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const MONTHS_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/**
 * «27 Nov 2026» (the app's one date format, INT-H2), «January 2027»,
 * «Q2 2027», «2027» o «To be announced». En UTC.
 */
export const formatUpcomingDate = (
  date: number | null,
  precision: UpcomingDatePrecision,
): string => {
  if (date === null || precision === 'tba') return 'To be announced';
  const d = new Date(date);
  const year = d.getUTCFullYear();
  if (precision === 'year') return String(year);
  if (precision === 'quarter') return `Q${Math.floor(d.getUTCMonth() / 3) + 1} ${year}`;
  if (precision === 'month') return `${MONTHS_LONG[d.getUTCMonth()]} ${year}`;
  return `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]} ${year}`;
};

/**
 * La preferencia de plataformas saneada: solo las conocidas, sin repetir, en
 * el orden de UPCOMING_PLATFORMS. Vacía (o ilegible) = todas: sin ninguna no
 * habría nada que pintar.
 */
export const sanitizeUpcomingPlatforms = (value: unknown): UpcomingPlatform[] => {
  const list = Array.isArray(value) ? value : [];
  const picked = UPCOMING_PLATFORMS.filter((platform) => list.includes(platform));
  return picked.length > 0 ? picked : [...UPCOMING_PLATFORMS];
};

/** Medianoche UTC del día de `ms`. */
export const utcDayStart = (ms: number): number => Math.floor(ms / 86_400_000) * 86_400_000;
