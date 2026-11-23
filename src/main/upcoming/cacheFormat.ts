import { z } from 'zod';
import type { UpcomingSteamSnapshot } from './build';
import {
  EMPTY_UPCOMING_FEED,
  UPCOMING_PLATFORMS,
  type UpcomingFeed,
  type UpcomingStatus,
} from '../../shared/upcoming';

// EL FORMATO de la caché del calendario (userData/upcoming.json), puro para
// probarlo sin Electron. La lectura y la escritura viven en cache.ts; el
// patrón es el de playerDna/cacheFormat.ts: versión de formato, y un fichero
// roto, de otra versión o que no valida se trata como VACÍO (la siguiente
// pasada lo rehace: es información pública que se vuelve a pedir).
//
//   v1  el feed armado, el orden de deseados de Steam con su fecha, los meses
//       pasados que ya están completos, lo último que dijo Steam de cada appid
//       (para conservarlo si Steam no contesta) y las marcas de la última
//       pasada.
//
// SEMBRARLO EN UN E2E. En modo e2e la pasada automática no corre ni sale a la
// red, y la pantalla pinta lo que haya en este fichero. Para sembrarlo, deja
// un `upcoming.json` en el userData del sandbox ANTES de arrancar la app (o
// antes de pulsar Refresh, que en e2e solo vuelve a leer el fichero). Lo
// mínimo es:
//
//   {
//     "version": 1,
//     "feed": {
//       "generatedAt": 1795392000000,
//       "releases": [ <UpcomingRelease>, ... ],   // src/shared/upcoming.ts
//       "windowIds": ["igdb:1"],
//       "windowTotal": 40,
//       "months": [{ "month": 1764547200000, "releaseIds": ["igdb:2"] }],
//       "laterIds": ["igdb:3"]
//     }
//   }
//
// Todas las fechas en ms UTC. Opcionales: `lastSuccessAt` (ms, lo que enseña
// el estado), `lastAttemptAt`, `wishlist`, `completeMonths`, `steam` y, SOLO en e2e,
// `e2eStatus` ({ state, error, missingCredentials } parciales) para forzar el
// estado que contesta `upcoming:getStatus` (p. ej. el aviso de sin claves).
// Ojo: la app no recorta nada al leer, así que ids que no estén en
// `releases` simplemente no se pintan.

export const UPCOMING_CACHE_VERSION = 1;

export type UpcomingCache = {
  feed: UpcomingFeed;
  /** Última pasada completa sin errores (ms). */
  lastSuccessAt: number | null;
  /** Última pasada intentada, saliera bien o mal (ms). */
  lastAttemptAt: number | null;
  /** El orden global de deseados de Steam: pares [appid, puesto] y cuándo se leyó. */
  wishlist: { fetchedAt: number; entries: [number, number][] } | null;
  /** Meses pasados (primer día, ms UTC) que ya no hace falta volver a pedir. */
  completeMonths: number[];
  /** Lo último bueno que dijo la tienda de Steam de cada appid (clave: el appid). */
  steam: Record<string, UpcomingSteamSnapshot>;
  /** Solo e2e: el estado que se contesta en vez del real. */
  e2eStatus?: Partial<Pick<UpcomingStatus, 'state' | 'error' | 'missingCredentials'>>;
};

export const EMPTY_UPCOMING_CACHE: UpcomingCache = {
  feed: EMPTY_UPCOMING_FEED,
  lastSuccessAt: null,
  lastAttemptAt: null,
  wishlist: null,
  completeMonths: [],
  steam: {},
};

const precisionSchema = z.enum(['day', 'month', 'quarter', 'year', 'tba']);

const reviewsSchema = z.object({ percentPositive: z.number(), count: z.number() }).nullable();

const steamSnapshotSchema = z.object({
  pcDay: z.number().nullable(),
  tags: z.array(z.string()),
  reviews: reviewsSchema,
  hasDemo: z.boolean(),
  capsuleUrl: z.string().nullable(),
});

const releaseSchema = z.object({
  id: z.string(),
  igdbId: z.number().nullable(),
  steamAppId: z.number().nullable(),
  title: z.string(),
  coverUrl: z.string().nullable(),
  summary: z.string().nullable(),
  developer: z.string().nullable(),
  collection: z.object({ id: z.number(), name: z.string() }).nullable(),
  genres: z.array(z.string()),
  steamTags: z.array(z.string()),
  dates: z.array(
    z.object({
      platform: z.enum(UPCOMING_PLATFORMS),
      date: z.number().nullable(),
      precision: precisionSchema,
      source: z.enum(['igdb', 'steam']),
      port: z.boolean(),
    }),
  ),
  firstReleaseAt: z.number().nullable(),
  hype: z.number(),
  steamWishlistRank: z.number().nullable(),
  rating: z.number().nullable(),
  ratingCount: z.number(),
  steamReviews: reviewsSchema,
  hasDemo: z.boolean(),
  trailerVideoId: z.string().nullable(),
  steamOnly: z.boolean(),
  interest: z.number(),
});

const feedSchema = z.object({
  generatedAt: z.number().nullable(),
  releases: z.array(releaseSchema),
  windowIds: z.array(z.string()),
  windowTotal: z.number(),
  months: z.array(z.object({ month: z.number(), releaseIds: z.array(z.string()) })),
  laterIds: z.array(z.string()),
});

const fileSchema = z.object({
  version: z.literal(UPCOMING_CACHE_VERSION),
  feed: feedSchema,
  lastSuccessAt: z.number().nullable().optional(),
  lastAttemptAt: z.number().nullable().optional(),
  wishlist: z
    .object({ fetchedAt: z.number(), entries: z.array(z.tuple([z.number(), z.number()])) })
    .nullable()
    .optional(),
  completeMonths: z.array(z.number()).optional(),
  steam: z.record(z.string(), steamSnapshotSchema).optional(),
  e2eStatus: z
    .object({
      state: z.enum(['idle', 'running', 'error']).optional(),
      error: z.string().nullable().optional(),
      missingCredentials: z.boolean().optional(),
    })
    .optional(),
});

/** El contenido del fichero → la caché, o la vacía si no es válido. Puro. */
export const parseUpcomingCache = (raw: string): UpcomingCache => {
  try {
    const parsed = fileSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return EMPTY_UPCOMING_CACHE;
    const data = parsed.data;
    const cache: UpcomingCache = {
      feed: data.feed,
      lastSuccessAt: data.lastSuccessAt ?? null,
      lastAttemptAt: data.lastAttemptAt ?? null,
      wishlist: data.wishlist ?? null,
      completeMonths: data.completeMonths ?? [],
      steam: data.steam ?? {},
    };
    return data.e2eStatus ? { ...cache, e2eStatus: data.e2eStatus } : cache;
  } catch {
    return EMPTY_UPCOMING_CACHE;
  }
};

/** La caché → el contenido del fichero. `e2eStatus` no se escribe nunca. */
export const serializeUpcomingCache = (cache: UpcomingCache): string =>
  JSON.stringify({
    version: UPCOMING_CACHE_VERSION,
    feed: cache.feed,
    lastSuccessAt: cache.lastSuccessAt,
    lastAttemptAt: cache.lastAttemptAt,
    wishlist: cache.wishlist,
    completeMonths: cache.completeMonths,
    steam: cache.steam,
  });
