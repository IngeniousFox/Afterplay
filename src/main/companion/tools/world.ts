import { z } from 'zod';
import type { UpcomingFeed } from '../../../shared/upcoming';
import { getGameAchievements } from '../../db/v2/queries/achievements/gameAchievements';
import type { QueryContext } from '../../db/v2/queries/common/context';
import { listRadarGames } from '../../db/v2/queries/loop/radar';
import {
  getGameById,
  getGames,
  getPlannedGameExtras,
  getPlannedGames,
} from '../../db/v2/queries/library';
import { getAllSpendEvents, getAllStateEvents } from '../../db/v2/queries/playthroughs';
import { getSessionStats, getSessionsSummary } from '../../db/v2/queries/stats';
import { formatHours, formatMoneyTotals } from '../../../shared/format';
import { moneyTotalsOf } from '../../../shared/domain/spend';
import {
  finishedGamesIn,
  measuredHoursIn,
  yearTotals,
  type StatsYear,
} from '../../../shared/domain/statsTotals';
import {
  CatalogUnavailable,
  companionCatalog,
  type CatalogHit,
  type CatalogRelease,
} from '../catalog';
import { clip, dayKey, dayOrNull, statusOf } from './shape';
import { gameRef, resolveGameRef } from './library';
import { playDayStartOf } from '../../../shared/playDay';
import { ToolFailure, defineTool } from './types';

// LO QUE EL COMPAÑERO VE MÁS ALLÁ DE LA BIBLIOTECA (solo lectura): el
// catálogo (IGDB, el mismo del alta), los logros de un juego, lo que está por
// salir, la saga de un juego, las cifras de un periodo y `show_games`, que pone
// delante del jugador los juegos de los que se habla. Nada de esto escribe.
// Las del catálogo salen a la red; sin claves o sin red, un error legible.

const id = z.string().trim().min(1).max(64);
const isoDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'a date as YYYY-MM-DD')
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00`)), 'not a real date');

/** `igdb:<n>`: un juego del catálogo. */
const EXTERNAL = /^igdb:([1-9][0-9]{0,11})$/;

/** El id de catálogo de un `igdb:<n>`, o null. */
export const igdbOf = (value: string): number | null => {
  const match = EXTERNAL.exec(value.trim());
  return match ? Number(match[1]) : null;
};

const UNAVAILABLE =
  'The game catalogue is unavailable right now (no catalogue keys on this PC, or no connection). Say so if it matters, and answer from the web or from what you know, saying how sure you are.';

/** Una llamada al catálogo: sin él, un error que el modelo puede leer. */
const fromCatalog = async <T>(run: () => Promise<T>): Promise<T> => {
  try {
    return await run();
  } catch (error) {
    if (error instanceof CatalogUnavailable) throw new ToolFailure('unavailable', UNAVAILABLE);
    throw error;
  }
};

const releaseLabel = (release: CatalogRelease | null, year: number | null): string | null => {
  if (!release) return year === null ? null : String(year);
  const day = dayKey(release.date);
  return release.precision === 'day'
    ? day
    : release.precision === 'month'
      ? day.slice(0, 7)
      : day.slice(0, 4);
};

/** Dónde tiene el jugador cada juego del catálogo, por su id de IGDB. */
type Owned = { where: 'library' | 'plan'; id: string; status: string | null };
export function ownedByIgdb(ctx: QueryContext): Map<number, Owned> {
  const out = new Map<number, Owned>();
  for (const game of getPlannedGames(ctx)) {
    if (game.igdbId !== null) out.set(game.igdbId, { where: 'plan', id: game.id, status: null });
  }
  for (const game of getGames(ctx)) {
    if (game.igdbId !== null) {
      out.set(game.igdbId, {
        where: 'library',
        id: game.id,
        status: statusOf(game.currentState),
      });
    }
  }
  return out;
}

const inAfterplay = (owned: Owned | undefined): Record<string, unknown> | null =>
  owned
    ? {
        where: owned.where,
        id: owned.id,
        ...(owned.status ? { status: owned.status } : {}),
      }
    : null;

const hitFields = (hit: CatalogHit, owned: Owned | undefined): Record<string, unknown> => ({
  id: `igdb:${hit.igdbId}`,
  title: hit.title,
  year: hit.year,
  genres: hit.genres.slice(0, 4),
  platforms: hit.platforms.slice(0, 6),
  summary: clip(hit.summary, 240),
  inAfterplay: inAfterplay(owned),
});

// ── search_catalog ─────────────────────────────────────────────────────────

export const searchCatalog = defineTool({
  name: 'search_catalog',
  description:
    'Search the public game catalogue (IGDB, the one Afterplay uses to add games) by title, for games the player may NOT have. Use it after search_library when a game is not in Afterplay, to talk about it with real data, and whenever you recommend games from outside Afterplay: search each title you have in mind to get its exact title and id. Each result has an external id (`igdb:<n>`, use it with catalog_game, saga and show_games), title, release year, genres, platforms, a short summary and `inAfterplay` (where the player already has it, with its Afterplay id) or null. Titles only: it does not search by genre or mood.',
  input: z
    .object({
      query: z.string().trim().min(1).max(100).describe('A game title, or words from it.'),
    })
    .strict(),
  writes: 'none',
  strict: false,
  handler: async (ctx, input) => {
    const hits = await fromCatalog(() => companionCatalog().search(input.query));
    const owned = ownedByIgdb(ctx);
    return {
      total: hits.length,
      games: hits.slice(0, 8).map((hit) => hitFields(hit, owned.get(hit.igdbId))),
    };
  },
});

// ── catalog_game ───────────────────────────────────────────────────────────

export const catalogGame = defineTool({
  name: 'catalog_game',
  description:
    "The catalogue card of one game by its external id: the exact `igdb:<n>` that search_catalog, saga or coming_up returned (never a title: call search_catalog first if you only have a title). An Afterplay game id also works when that game has a catalogue id. It gives everything search_catalog gives plus the whole summary, its series, similar games according to the catalogue (each with its external id), release date, developer and publisher, critic and user scores (0-100) and how long people take to beat it in hours (HowLongToBeat, when known). Public data, not the player's: for their own games use get_game. Summaries can hint at story; never pass on more of it than the player asked for.",
  input: z.object({ game: id.describe('External id, `igdb:<n>`.') }).strict(),
  writes: 'none',
  strict: false,
  handler: async (ctx, input) => {
    // Un id de Afterplay vale si el juego tiene id de catálogo.
    const fromAfterplay = igdbOf(input.game) === null ? getGameById(ctx, input.game) : null;
    const igdbId = igdbOf(input.game) ?? fromAfterplay?.igdbId ?? null;
    if (igdbId === null) {
      throw new ToolFailure(
        'not_found',
        fromAfterplay
          ? `${fromAfterplay.title} has no catalogue id; use get_game for it.`
          : 'Use the exact external id search_catalog returned (like igdb:1234), not a title: call search_catalog first.',
      );
    }
    const game = await fromCatalog(() => companionCatalog().game(igdbId));
    if (!game)
      throw new ToolFailure('not_found', `No game with id ${input.game} in the catalogue.`);
    const owned = ownedByIgdb(ctx);
    return {
      ...hitFields(game, owned.get(game.igdbId)),
      summary: clip(game.summary, 1200),
      released: releaseLabel(game.release, game.year),
      series: game.series.map((series) => series.name),
      developer: game.developer,
      publisher: game.publisher,
      criticScore: game.criticScore,
      userScore: game.userScore,
      timeToBeatHours: game.timeToBeat,
      similar: game.similar.map((similar) => ({
        id: `igdb:${similar.igdbId}`,
        title: similar.title,
        year: similar.year,
        inAfterplay: inAfterplay(owned.get(similar.igdbId)),
      })),
    };
  },
});

// ── saga ───────────────────────────────────────────────────────────────────

export const saga = defineTool({
  name: 'saga',
  description:
    "The games of a game's series (catalogue collections), in release order, and which of them the player has: in the library (with status: finished, dropped…), in the Plan, or not at all. Give an Afterplay game id or an external id (`igdb:<n>`). A game with no known series returns an empty list.",
  input: z
    .object({ game: id.describe('An Afterplay game id, or an external id `igdb:<n>`.') })
    .strict(),
  writes: 'none',
  strict: false,
  handler: async (ctx, input) => {
    const igdbId = igdbOf(input.game);
    let series: { id: number; name: string }[];
    let title: string;
    if (igdbId === null) {
      const game = getGameById(ctx, input.game);
      if (!game) throw new ToolFailure('not_found', `No game with id ${input.game}.`);
      title = game.title;
      series = game.igdbCollections ?? [];
      // Sin sagas guardadas (un juego dado de alta antes de que se guardaran),
      // las del catálogo por su id, si lo tiene.
      if (series.length === 0 && game.igdbId !== null) {
        const known = game.igdbId;
        series = (await fromCatalog(() => companionCatalog().game(known)))?.series ?? [];
      }
    } else {
      const game = await fromCatalog(() => companionCatalog().game(igdbId));
      if (!game)
        throw new ToolFailure('not_found', `No game with id ${input.game} in the catalogue.`);
      title = game.title;
      series = game.series;
    }
    if (series.length === 0) return { game: title, series: [], games: [] };
    const members = await fromCatalog(() =>
      companionCatalog().series(series.map((entry) => entry.id)),
    );
    const owned = ownedByIgdb(ctx);
    const sorted = [...members].sort(
      (a, b) =>
        (a.release?.date.getTime() ?? (a.year ? Date.UTC(a.year, 0) : Infinity)) -
        (b.release?.date.getTime() ?? (b.year ? Date.UTC(b.year, 0) : Infinity)),
    );
    return {
      game: title,
      series: series.map((entry) => entry.name),
      games: sorted.slice(0, 30).map((member) => ({
        id: `igdb:${member.igdbId}`,
        title: member.title,
        released: releaseLabel(member.release, member.year),
        inAfterplay: inAfterplay(owned.get(member.igdbId)),
      })),
    };
  },
});

// ── coming_up ──────────────────────────────────────────────────────────────

/** El calendario que la app guarda en este PC (pestaña Upcoming), o null. */
let upcomingFeed: () => Promise<UpcomingFeed | null> = async () => {
  try {
    const service = await import('../../upcoming/service');
    return await service.getUpcomingFeed();
  } catch {
    return null;
  }
};

/** Solo pruebas: otro calendario. */
export const setUpcomingFeedSource = (source: () => Promise<UpcomingFeed | null>): void => {
  upcomingFeed = source;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const COMING_WEEKS_DAYS = 42;

export const comingUp = defineTool({
  name: 'coming_up',
  description:
    "What is about to come out that concerns the player, from what Afterplay already knows (no web): `fromPlan` are games in their Plan not out yet, with date; `fromRadar` are new entries of series they play that Afterplay's radar found; `alsoComingOut` is what comes out in the next weeks in the Upcoming calendar this PC keeps (popular releases in general, not chosen for the player), when that calendar has been loaded. Dates are YYYY-MM-DD, YYYY-MM or YYYY depending on what is known.",
  input: z.object({}).strict(),
  writes: 'none',
  strict: false,
  handler: async (ctx) => {
    const now = ctx.now().getTime();
    const titles = new Map(getPlannedGames(ctx).map((game) => [game.id, game]));
    const fromPlan = getPlannedGameExtras(ctx)
      .filter((extra) => extra.releaseDate && extra.releaseDate.getTime() > now)
      .sort((a, b) => a.releaseDate!.getTime() - b.releaseDate!.getTime())
      .slice(0, 20)
      .map((extra) => ({
        id: extra.id,
        title: titles.get(extra.id)?.title ?? null,
        releases: releaseLabel(
          { date: extra.releaseDate!, precision: extra.releaseDatePrecision ?? 'day' },
          null,
        ),
      }))
      .filter((game) => game.title !== null);
    const fromRadar = listRadarGames(ctx)
      .filter((game) => !game.releaseDate || game.releaseDate.getTime() > now - 30 * DAY_MS)
      .slice(0, 20)
      .map((game) => ({
        id: `igdb:${game.igdbId}`,
        title: game.title,
        series: game.collectionName,
        releases: game.releaseDate
          ? releaseLabel(
              { date: game.releaseDate, precision: game.releaseDatePrecision ?? 'day' },
              game.releaseYear,
            )
          : game.releaseYear === null
            ? 'not announced'
            : String(game.releaseYear),
      }));
    const feed = await upcomingFeed();
    const window = new Set(feed?.windowIds ?? []);
    const alsoComingOut = (feed?.releases ?? [])
      .map((release) => ({
        release,
        at: Math.min(
          ...release.dates
            .map((date) => date.date)
            .filter((date): date is number => date !== null && date > now),
        ),
      }))
      .filter(
        ({ release, at }) =>
          window.has(release.id) && Number.isFinite(at) && at <= now + COMING_WEEKS_DAYS * DAY_MS,
      )
      .sort((a, b) => a.at - b.at)
      .slice(0, 12)
      .map(({ release, at }) => ({
        id: release.igdbId ? `igdb:${release.igdbId}` : null,
        title: release.title,
        releases: dayKey(new Date(at)),
        genres: release.genres.slice(0, 3),
      }));
    return {
      today: dayKey(ctx.now()),
      fromPlan,
      fromRadar,
      alsoComingOut,
      upcomingCalendarLoaded: feed !== null && feed.generatedAt !== null,
    };
  },
});

// ── achievements ───────────────────────────────────────────────────────────

export const achievements = defineTool({
  name: 'achievements',
  description:
    "One game's achievements (Steam or RetroAchievements, as Afterplay keeps them): how many there are, how many the player has, and the unlocked ones with name, date and rarity (% of players who have it, when known), newest first. The ones still locked come as a number only: their names and descriptions can spoil the game. Set includeLocked only when the player asks what they are missing; even then, hidden ones stay hidden.",
  input: z
    .object({
      gameId: gameRef,
      includeLocked: z
        .boolean()
        .optional()
        .describe('Also list the locked ones (only when the player asks what they are missing).'),
    })
    .strict(),
  writes: 'none',
  strict: false,
  handler: (ctx, input) => {
    const gameId = resolveGameRef(ctx, input.gameId);
    const game = getGameById(ctx, gameId);
    if (!game) throw new ToolFailure('not_found', `No game with id ${input.gameId}.`);
    const data = getGameAchievements(ctx, gameId);
    const unlocked = data.entries
      .filter((entry) => entry.unlockedAt !== null)
      .sort((a, b) => b.unlockedAt!.getTime() - a.unlockedAt!.getTime());
    const locked = data.entries.filter((entry) => entry.unlockedAt === null);
    const rarity = (value: number | null): number | null =>
      value === null ? null : Math.round(value * 10) / 10;
    return {
      title: game.title,
      total: data.entries.length,
      unlocked: unlocked.length,
      locked: locked.length,
      ...(data.entries.length === 0
        ? { note: 'Afterplay has no achievements for this game.' }
        : {}),
      unlockedList: unlocked.slice(0, 40).map((entry) => ({
        name: entry.displayName,
        description: clip(entry.description, 160),
        unlocked: entry.dateReliable ? dayOrNull(entry.unlockedAt) : 'date unknown',
        rarityPercent: rarity(entry.globalPercent),
      })),
      ...(input.includeLocked
        ? {
            lockedList: locked.slice(0, 60).map((entry) =>
              entry.hidden
                ? { name: 'Hidden achievement', rarityPercent: rarity(entry.globalPercent) }
                : {
                    name: entry.displayName,
                    description: clip(entry.description, 160),
                    rarityPercent: rarity(entry.globalPercent),
                  },
            ),
          }
        : {}),
    };
  },
});

// ── my_numbers ─────────────────────────────────────────────────────────────

/** Una cifra de horas con el formato de la casa («26h 9m»), el mismo que Stats. */
const hoursText = (hours: number): string => formatHours(hours);

/**
 * Las cifras de un año o de toda la historia, con LAS MISMAS funciones que la
 * cabecera de Stats (`shared/domain/statsTotals`, TLK-H4): horas medidas MÁS
 * las escritas a mano, gasto, coste por hora y juegos terminados.
 */
function statsFigures(ctx: QueryContext, year: StatsYear): Record<string, unknown> {
  const games = getGames(ctx);
  const sessionStats = getSessionStats(ctx);
  const spend = getAllSpendEvents(ctx);
  const events = getAllStateEvents(ctx);
  const totals = yearTotals(games, sessionStats, spend, year);
  const measured = measuredHoursIn(sessionStats, year);
  const titles = new Map(
    [...games, ...getPlannedGames(ctx)].map((game) => [String(game.id), game.title]),
  );
  const inYear = (event: { occurredAt: Date; datePrecision: string }): boolean =>
    event.datePrecision !== 'unknown' &&
    (year === 'all' || event.occurredAt.getFullYear() === year);
  const named = (type: string): string[] => [
    ...new Set(
      events
        .filter((event) => event.type === type && inYear(event))
        .map((event) => titles.get(String(event.gameId)))
        .filter((title): title is string => title !== undefined),
    ),
  ];
  const top = [...totals.hoursByGame.entries()]
    .filter(([, hours]) => hours > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([gameId, hours]) => ({
      id: String(gameId),
      title: titles.get(String(gameId)) ?? null,
      hours: hoursText(hours),
    }));
  const finished = named('completed');
  return {
    period: year === 'all' ? 'all time' : String(year),
    sameAsStats: true,
    hours: hoursText(totals.totalHours),
    hoursMeasuredByAfterplay: hoursText(Math.min(measured, totals.totalHours)),
    hoursEnteredByHand: hoursText(Math.max(0, totals.totalHours - measured)),
    [year === 'all' ? 'gamesTracked' : 'gamesPlayed']: totals.totalGames,
    topGames: top,
    gamesFinished: finishedGamesIn(events, year),
    finished,
    dropped: named('dropped'),
    // P2-H5/H14: everything paid (purchases, DLC, in-game), per currency.
    spent: formatMoneyTotals(totals.spent),
    costPerHour: totals.costPerHourBy === null ? null : formatMoneyTotals(totals.costPerHourBy),
  };
}

export const myNumbers = defineTool({
  name: 'my_numbers',
  description:
    "The player's numbers, from the same figures and rules as Afterplay's Stats. For a whole year (`year`) or all time (`allTime: true`) it gives exactly what Stats shows: hours played (measured by Afterplay plus hours the player entered by hand, both also given apart), games played, the games with the most hours, games finished (a game finished twice counts once) and dropped, money spent and cost per hour. For any other period (`from` and `to`, local days, inclusive) it gives the hours Afterplay measured, sessions, days with play and top games, games finished and dropped, and money spent; hours entered by hand have no day, so they and the cost per hour are only given by year or all time (say so if it matters). Money and hours come already written the way the app writes them (with the currency, and like '26h 9m'): repeat them as they are. Use it for 'how was my month', 'how much did I play', 'what do I spend on', 'cost per hour'.",
  input: z
    .object({
      from: isoDay.optional(),
      to: isoDay.optional(),
      year: z.number().int().min(1970).max(2100).optional().describe('A whole year, as Stats.'),
      allTime: z.boolean().optional().describe('Everything, as Stats › All time.'),
    })
    .strict()
    .refine(
      (value) =>
        [
          value.from !== undefined || value.to !== undefined,
          value.year !== undefined,
          value.allTime === true,
        ].filter(Boolean).length === 1,
      { message: 'Give either from and to, or year, or allTime: true.' },
    )
    .refine(
      (value) =>
        (value.from === undefined) === (value.to === undefined) &&
        (value.from === undefined || value.from <= value.to!),
      { message: 'Give both `from` and `to`, with `from` not after `to`.' },
    ),
  writes: 'none',
  strict: false,
  handler: (ctx, input) => {
    if (input.allTime) return statsFigures(ctx, 'all');
    if (input.year !== undefined) return statsFigures(ctx, input.year);
    const fromDay = input.from!;
    const toDay = input.to!;
    const from = new Date(`${fromDay}T00:00:00`);
    const to = new Date(new Date(`${toDay}T00:00:00`).getTime() + DAY_MS);
    // Las sesiones van por días de juego (de 06:00 a 06:00, `shared/playDay`),
    // la misma regla que Stats y Sessions; las fechas de calendario (finales,
    // compras), por su medianoche.
    const summary = getSessionsSummary(ctx, {
      gameId: null,
      deviceId: null,
      from: playDayStartOf(from),
      to: playDayStartOf(new Date(new Date(`${toDay}T12:00:00`).getTime() + DAY_MS)),
    });
    const inPeriod = (date: Date): boolean =>
      date.getTime() >= from.getTime() && date.getTime() < to.getTime();
    const titles = new Map(
      [...getGames(ctx), ...getPlannedGames(ctx)].map((game) => [game.id, game.title]),
    );
    const events = getAllStateEvents(ctx).filter(
      (event) => event.datePrecision !== 'unknown' && inPeriod(event.occurredAt),
    );
    const named = (type: string): string[] => [
      ...new Set(
        events
          .filter((event) => event.type === type)
          .map((event) => titles.get(event.gameId))
          .filter((title): title is string => title !== undefined),
      ),
    ];
    const spendRows = getAllSpendEvents(ctx).filter((event) => inPeriod(event.occurredAt));
    const spent = moneyTotalsOf(spendRows);
    const spendByGame = new Map<string, typeof spendRows>();
    for (const event of spendRows) {
      spendByGame.set(event.gameId, [...(spendByGame.get(event.gameId) ?? []), event]);
    }
    const finished = named('completed');
    return {
      from: fromDay,
      to: toDay,
      hoursMeasuredByAfterplay: hoursText(summary.seconds / 3600),
      hoursEnteredByHand: 'not by day: ask with year or allTime',
      sessions: summary.sessions,
      daysPlayed: summary.days.length,
      gamesPlayed: summary.games,
      topGames: summary.topGames.map((game) => ({
        id: game.gameId,
        title: game.gameTitle,
        hours: hoursText(game.seconds / 3600),
        sessions: game.sessions,
      })),
      longestStreakDays: summary.streak.longest,
      gamesFinished: finished.length,
      finished,
      dropped: named('dropped'),
      spent: formatMoneyTotals(spent),
      spendByGame: [...spendByGame.entries()]
        .map(([gameId, rows]) => ({ gameId, totals: moneyTotalsOf(rows) }))
        .sort(
          (a, b) =>
            (b.totals[0]?.amount ?? 0) - (a.totals[0]?.amount ?? 0) ||
            (a.gameId < b.gameId ? -1 : 1),
        )
        .slice(0, 8)
        .map(({ gameId, totals }) => ({
          title: titles.get(gameId) ?? null,
          amount: formatMoneyTotals(totals),
        })),
      costPerHour: 'only by year or all time, as in Stats',
    };
  },
});

// ── show_games ─────────────────────────────────────────────────────────────

/** Razón de un juego puesto delante: una línea. */
export const SHOWN_WHY_MAX = 140;
export const SHOWN_GAMES_MAX = 8;

export const showGames = defineTool({
  name: 'show_games',
  description:
    "Put in front of the player the specific games you are recommending or discussing, as cards under your answer with their cover and a button (Open for theirs, Add to Plan for the rest). Call it once per answer, after looking the games up, with up to 8 games in the order you want them read: an Afterplay game id for theirs, an external id (`igdb:<n>`, from search_catalog) for the rest. `why` is one line, at most 140 characters, in the player's language, saying why THIS player might want it, with no spoilers. It adds nothing anywhere: only the player can. Not for games merely mentioned in passing. Returns where each game is (library, plan or outside Afterplay).",
  input: z
    .object({
      games: z
        .array(
          z
            .object({
              game: id.describe('An Afterplay game id, or an external id `igdb:<n>`.'),
              why: z.string().trim().min(1).max(SHOWN_WHY_MAX),
            })
            .strict(),
        )
        .min(1)
        .max(SHOWN_GAMES_MAX),
    })
    .strict(),
  writes: 'none',
  handler: async (ctx, input) => {
    const owned = ownedByIgdb(ctx);
    const shown = await Promise.all(
      input.games.map(async ({ game, why }) => {
        const igdbId = igdbOf(game);
        if (igdbId === null) {
          const found = getGameById(ctx, game);
          if (!found) return { game, error: 'No game with this id.' };
          return {
            game,
            where: found.planned ? ('plan' as const) : ('library' as const),
            id: found.id,
            externalId: found.igdbId === null ? null : `igdb:${found.igdbId}`,
            title: found.title,
            year: found.releaseYear,
            genres: (found.genres ?? []).slice(0, 3),
            why,
          };
        }
        const mine = owned.get(igdbId);
        if (mine) {
          const found = getGameById(ctx, mine.id);
          if (found) {
            return {
              game,
              where: mine.where,
              id: found.id,
              externalId: `igdb:${igdbId}`,
              title: found.title,
              year: found.releaseYear,
              genres: (found.genres ?? []).slice(0, 3),
              why,
            };
          }
        }
        const detail = await companionCatalog()
          .game(igdbId)
          .catch((error: unknown) => {
            if (error instanceof CatalogUnavailable) return 'unavailable' as const;
            throw error;
          });
        if (detail === 'unavailable') {
          return { game, error: 'The catalogue is unavailable; this game could not be shown.' };
        }
        if (!detail) return { game, error: 'No game with this id in the catalogue.' };
        return {
          game,
          where: 'outside' as const,
          id: null,
          externalId: `igdb:${igdbId}`,
          title: detail.title,
          year: detail.year,
          genres: detail.genres.slice(0, 3),
          coverUrl: detail.coverUrl,
          why,
        };
      }),
    );
    return { shown };
  },
});

export const WORLD_TOOLS = [
  searchCatalog,
  catalogGame,
  saga,
  comingUp,
  achievements,
  myNumbers,
  showGames,
] as const;
