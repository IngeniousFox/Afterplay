import { z } from 'zod';

// Las formas de lo que contestan IGDB y la tienda de Steam para el calendario
// de Upcoming (docs/AFTERPLAY-2.0.md §15.9). Puro: solo Zod.
//
// Todo es OPCIONAL salvo el id, y a propósito: IGDB omite los campos sin valor
// (no manda null) y una sola fila rara entre dos mil no puede tumbar la
// pasada entera. Lo que falte se queda sin pintar, como en el resto de la app.

const igdbDateRowFields = {
  date: z.number().optional(),
  // Sin expandir viaja como número; se acepta el objeto por si acaso, como en
  // igdb/schemas.ts.
  date_format: z.union([z.number(), z.object({ id: z.number() })]).optional(),
  platform: z.union([z.number(), z.object({ id: z.number() })]).optional(),
};

const igdbDateRowSchema = z.object(igdbDateRowFields);

export const igdbUpcomingGameSchema = z.object({
  id: z.number(),
  name: z.string().optional(),
  hypes: z.number().optional(),
  cover: z.object({ image_id: z.string() }).optional(),
  first_release_date: z.number().optional(),
  game_type: z.number().optional(),
  version_parent: z.number().optional(),
  total_rating: z.number().optional(),
  total_rating_count: z.number().optional(),
  summary: z.string().optional(),
  genres: z.array(z.object({ name: z.string().optional() })).optional(),
  collections: z.array(z.object({ id: z.number(), name: z.string().optional() })).optional(),
  videos: z.array(z.object({ video_id: z.string(), name: z.string().optional() })).optional(),
  external_games: z
    .array(
      z.object({
        uid: z.string().optional(),
        external_game_source: z.number().optional(),
        name: z.string().optional(),
      }),
    )
    .optional(),
  involved_companies: z
    .array(
      z.object({
        developer: z.boolean().optional(),
        company: z.object({ name: z.string().optional() }).optional(),
      }),
    )
    .optional(),
  platforms: z.array(z.union([z.number(), z.object({ id: z.number() })])).optional(),
  // Solo en las consultas de `games` (meses y «further out»); en la ventana
  // las fechas son las propias filas de release_dates.
  release_dates: z.array(igdbDateRowSchema).optional(),
});

export type IgdbUpcomingGame = z.infer<typeof igdbUpcomingGameSchema>;
export type IgdbUpcomingDateRow = z.infer<typeof igdbDateRowSchema>;

export const igdbUpcomingGamesResponseSchema = z.array(igdbUpcomingGameSchema);

/** Una fila de `release_dates` con su juego expandido (la ventana). */
export const igdbWindowRowSchema = z.object({
  id: z.number(),
  ...igdbDateRowFields,
  game: igdbUpcomingGameSchema.optional(),
});

export type IgdbWindowRow = z.infer<typeof igdbWindowRowSchema>;

export const igdbWindowResponseSchema = z.array(igdbWindowRowSchema);

// ── Steam ───────────────────────────────────────────────────────────────────

export const steamUpcomingItemSchema = z.object({
  appid: z.number().optional(),
  success: z.number().optional(),
  visible: z.boolean().optional(),
  name: z.string().optional(),
  // 0 juego, 4 DLC (y otros). Solo los juegos entran como `steamOnly`.
  type: z.number().optional(),
  release: z
    .object({
      // Unix en SEGUNDOS. Ausente en los «por anunciar».
      steam_release_date: z.number().optional(),
      is_coming_soon: z.boolean().optional(),
      // date_full, date_month, date_quarter, date_year, text_comingsoon, text_tba.
      coming_soon_display: z.string().optional(),
    })
    .optional(),
  tags: z.array(z.object({ tagid: z.number(), weight: z.number().optional() })).optional(),
  reviews: z
    .object({
      summary_filtered: z
        .object({
          percent_positive: z.number().optional(),
          review_count: z.number().optional(),
        })
        .optional(),
    })
    .optional(),
  related_items: z
    .object({ demo_appid: z.union([z.number(), z.array(z.number())]).optional() })
    .optional(),
  assets: z
    .object({
      asset_url_format: z.string().optional(),
      library_capsule: z.string().optional(),
    })
    .optional(),
  basic_info: z
    .object({
      short_description: z.string().optional(),
      developers: z.array(z.object({ name: z.string() })).optional(),
    })
    .optional(),
});

export type SteamUpcomingItem = z.infer<typeof steamUpcomingItemSchema>;

export const steamGetItemsResponseSchema = z.object({
  response: z.object({ store_items: z.array(steamUpcomingItemSchema).optional() }),
});

export const steamTagListResponseSchema = z.object({
  response: z.object({ tags: z.array(z.object({ tagid: z.number(), name: z.string() })) }),
});

/** `search/results/?json=1`: solo nombre y logo; el appid sale de la URL del logo. */
export const steamSearchResponseSchema = z.object({
  items: z.array(z.object({ name: z.string().optional(), logo: z.string().optional() })).optional(),
});
