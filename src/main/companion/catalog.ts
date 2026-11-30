import { z } from 'zod';
import type { TalkCatalogCard } from '../../shared/companion';
import { getHltbTimes } from '../hltb/api';
import { getCollectionGames, getGameDetails, searchGames } from '../igdb/api';
import { igdbRequest } from '../igdb/client';

// EL CATÁLOGO PARA EL COMPAÑERO: el mismo IGDB que usa el alta (buscar y la
// ficha de un juego) y la serie de una saga, más los juegos parecidos que da
// IGDB y lo que tarda la gente (el HowLongToBeat que ya usa la app), todo sin
// guardar nada. Detrás de una interfaz: las pruebas y los e2e ponen uno
// simulado (`setCompanionCatalog`), y sin claves o sin red cada llamada lanza
// `CatalogUnavailable`, que la herramienta devuelve al modelo como un error que
// puede leer (no como una excepción).

export type CatalogRelease = { date: Date; precision: 'year' | 'month' | 'day' };

export type CatalogHit = {
  igdbId: number;
  title: string;
  year: number | null;
  genres: string[];
  platforms: string[];
  summary: string | null;
  coverUrl: string | null;
};

/** La ficha entera (la misma forma que viaja al renderer). */
export type CatalogDetail = TalkCatalogCard;

export type CatalogSeriesGame = {
  igdbId: number;
  title: string;
  year: number | null;
  release: CatalogRelease | null;
};

export interface CompanionCatalog {
  search(query: string): Promise<CatalogHit[]>;
  /** null: no existe ese id en el catálogo. */
  game(igdbId: number): Promise<CatalogDetail | null>;
  /** Los juegos de estas sagas (colecciones de IGDB). */
  series(collectionIds: number[]): Promise<CatalogSeriesGame[]>;
}

/** Sin claves del catálogo, sin red o una respuesta que no se entiende. */
export class CatalogUnavailable extends Error {
  constructor() {
    super('catalogue unavailable');
    this.name = 'CatalogUnavailable';
  }
}

const SIMILAR_MAX = 8;

const similarSchema = z.array(
  z.object({
    similar_games: z
      .array(
        z.object({ id: z.number(), name: z.string(), first_release_date: z.number().optional() }),
      )
      .optional(),
  }),
);

const hasKeys = (): boolean =>
  Boolean(process.env.TWITCH_CLIENT_ID && process.env.TWITCH_CLIENT_SECRET);

/** Una llamada a la red que, si falla por lo que sea, es «el catálogo no está». */
const guarded = async <T>(run: () => Promise<T>): Promise<T> => {
  if (!hasKeys()) throw new CatalogUnavailable();
  try {
    return await run();
  } catch (error) {
    if (error instanceof CatalogUnavailable) throw error;
    console.warn(
      '[companion] el catálogo no contestó:',
      error instanceof Error ? error.name : 'error',
    );
    throw new CatalogUnavailable();
  }
};

const yearOfSeconds = (seconds: number | undefined): number | null =>
  seconds === undefined ? null : new Date(seconds * 1000).getUTCFullYear();

/** El de verdad: IGDB y HowLongToBeat, por los mismos clientes que el resto de la app. */
export const igdbCatalog: CompanionCatalog = {
  search: (query) =>
    guarded(async () =>
      (await searchGames(query)).map((game) => ({
        igdbId: game.igdbId,
        title: game.title,
        year: game.releaseYear,
        genres: game.genres,
        platforms: game.platforms,
        summary: game.summary,
        coverUrl: game.coverUrl,
      })),
    ),
  game: (igdbId) =>
    guarded(async () => {
      const detail = await getGameDetails(igdbId);
      if (!detail) return null;
      // Los parecidos y lo que tarda la gente, a la vez; si cualquiera de
      // los dos falla, la ficha sale sin ese dato.
      const [similar, times] = await Promise.all([
        igdbRequest(
          'games',
          `fields similar_games.name, similar_games.first_release_date; where id = ${detail.igdbId};`,
        )
          .then((raw) => similarSchema.parse(raw)[0]?.similar_games ?? [])
          .catch(() => []),
        getHltbTimes(detail.title, detail.releaseYear).catch(() => null),
      ]);
      return {
        igdbId: detail.igdbId,
        title: detail.title,
        year: detail.releaseYear,
        genres: detail.genres,
        platforms: detail.platforms,
        summary: detail.summary,
        coverUrl: detail.coverUrl,
        release: detail.release,
        series: detail.igdbCollections ?? [],
        similar: similar.slice(0, SIMILAR_MAX).map((game) => ({
          igdbId: game.id,
          title: game.name,
          year: yearOfSeconds(game.first_release_date),
        })),
        developer: detail.developer,
        publisher: detail.publisher,
        criticScore: detail.ratingCritics === null ? null : Math.round(detail.ratingCritics),
        userScore: detail.ratingUsers === null ? null : Math.round(detail.ratingUsers),
        timeToBeat: times
          ? {
              main: times.hltbMain,
              mainPlusExtras: times.hltbMainExtras,
              completionist: times.hltbCompletionist,
            }
          : null,
      };
    }),
  series: (collectionIds) =>
    guarded(async () =>
      (await getCollectionGames(collectionIds)).map((game) => ({
        igdbId: game.igdbId,
        title: game.title,
        year: game.releaseYear,
        release:
          game.releaseDate && game.releaseDatePrecision
            ? { date: game.releaseDate, precision: game.releaseDatePrecision }
            : null,
      })),
    ),
};

let current: CompanionCatalog = igdbCatalog;

/** El catálogo que usan las herramientas ahora. */
export const companionCatalog = (): CompanionCatalog => current;

/** Solo pruebas y e2e: otro catálogo (null vuelve al de verdad). */
export const setCompanionCatalog = (catalog: CompanionCatalog | null): void => {
  current = catalog ?? igdbCatalog;
};

/**
 * Un catálogo de mentira a partir de una lista de fichas (los e2e la leen de
 * un JSON de la carpeta aislada; las pruebas la escriben a mano). Buscar
 * casa las palabras del título sin mayúsculas. `unavailable`: como sin claves.
 */
export function fixedCatalog(input: {
  games: readonly CatalogDetail[];
  unavailable?: boolean;
}): CompanionCatalog {
  const fold = (text: string): string => text.toLowerCase();
  const check = (): void => {
    if (input.unavailable) throw new CatalogUnavailable();
  };
  return {
    search: async (query) => {
      check();
      const words = fold(query).split(/\s+/).filter(Boolean);
      return input.games
        .filter((game) => words.every((word) => fold(game.title).includes(word)))
        .map(({ igdbId, title, year, genres, platforms, summary, coverUrl }) => ({
          igdbId,
          title,
          year,
          genres,
          platforms,
          summary,
          coverUrl,
        }));
    },
    game: async (igdbId) => {
      check();
      return input.games.find((game) => game.igdbId === igdbId) ?? null;
    },
    series: async (ids) => {
      check();
      return input.games
        .filter((game) => game.series.some((series) => ids.includes(series.id)))
        .map((game) => ({
          igdbId: game.igdbId,
          title: game.title,
          year: game.year,
          release: game.release,
        }));
    },
  };
}
