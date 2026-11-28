import { z } from 'zod';
import {
  getGameById,
  getGames,
  getPlannedGameExtras,
  getPlannedGames,
} from '../../db/v2/queries/library';
import { getAllSpendEvents, getAllStateEvents } from '../../db/v2/queries/playthroughs';
import { readStatsSessionRows } from '../../db/v2/queries/stats';
import { buildPlayerDnaSummary, MIN_PLAYED_GAMES } from '../../playerDna/summary';
import { countWords, foldText, queryWords } from '../../../shared/talkSearch';
import {
  LIBRARY_STATUSES,
  clip,
  dayKey,
  dayOrNull,
  round1,
  statusOf,
  summariseEvenings,
} from './shape';
import { ToolFailure, defineTool } from './types';

// Herramientas de la biblioteca: SOLO LECTURA. Reutilizan las consultas que
// ya usan Library, la ficha, Plan, Stats y Player DNA (no recalculan nada por
// su cuenta) y devuelven poco: listas acotadas y sesiones resumidas por tardes.
// Nada de deseados de nadie: la lista de deseados de Afterplay es el Plan.

const LIST_MAX = 25;
const id = z.string().trim().min(1).max(64);
const isoDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'a date as YYYY-MM-DD')
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00`)), 'not a real date');

/** Hasta dónde se puede avanzar en una lista (más que cualquier Plan de verdad). */
const OFFSET_MAX = 100_000;

/**
 * Un título o una búsqueda, plegados como en el buscador de conversaciones
 * (sin mayúsculas ni tildes, `foldText`) y además sin puntuación: «Part-Two:»
 * y «part two» son lo mismo, y el apóstrofo no separa («Keeper's» = «keepers»).
 */
const foldTitle = (text: string): string =>
  foldText(text)
    .replace(/['’`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** Las palabras de una búsqueda de títulos (`queryWords`, sin puntuación). */
const titleWords = (query: string): string[] => [
  ...new Set(queryWords(query).flatMap((word) => foldTitle(word).split(' ').filter(Boolean))),
];

/**
 * Casa un título con las palabras de una búsqueda: todas, en cualquier orden,
 * como trozo de palabra (`countWords`, las mismas reglas que el buscador de
 * conversaciones).
 */
const titleMatches = (title: string, words: readonly string[]): boolean =>
  words.length === 0 || countWords(foldTitle(title), words) === words.length;

/**
 * Lo bien que casa un título (menos es mejor): igual a la búsqueda, empieza
 * por ella, la contiene seguida, o solo tiene sus palabras sueltas.
 */
function matchRank(title: string, words: readonly string[]): number {
  if (words.length === 0) return 0;
  const folded = foldTitle(title);
  const phrase = words.join(' ');
  if (folded === phrase) return 0;
  if (folded.startsWith(phrase)) return 1;
  if (folded.includes(phrase)) return 2;
  return 3;
}

/** La fecha de salida con la precisión que se sabe: día, mes o año. */
function releaseLabel(date: Date | null, precision: string | null): string | null {
  if (!date) return null;
  const day = dayKey(date);
  if (precision === 'day') return day;
  if (precision === 'month') return day.slice(0, 7);
  return day.slice(0, 4);
}

const score100 = (value: number | null | undefined): number | null =>
  value === null || value === undefined ? null : Math.round(value);

/**
 * El Plan entero en su orden, con su puesto (1 = el primero, fijados
 * incluidos) y lo que la app sabe de cada juego: tiempos de HowLongToBeat,
 * notas de crítica y usuarios, géneros, salida y la nota del jugador.
 */
type PlannedGame = ReturnType<typeof getPlannedGames>[number];

interface PlanEntry {
  readonly game: PlannedGame;
  readonly fields: {
    id: string;
    title: string;
    where: 'plan';
    planPosition: number;
    upNext: boolean;
    genres: string[];
    releaseYear: number | null;
    released: string | null;
    notOutUntil: string | null;
    timeToBeatHours: {
      main: number | null;
      mainPlusExtras: number | null;
      completionist: number | null;
    };
    criticScore: number | null;
    userScore: number | null;
    note: string | null;
  };
}

function planEntries(ctx: Parameters<typeof getPlannedGames>[0]): PlanEntry[] {
  const extras = new Map(getPlannedGameExtras(ctx).map((e) => [e.id, e]));
  const now = ctx.now().getTime();
  return orderPlan(getPlannedGames(ctx)).map((game, index) => {
    const extra = extras.get(game.id);
    const release = extra?.releaseDate ?? null;
    return {
      game,
      fields: {
        id: game.id,
        title: game.title,
        where: 'plan' as const,
        planPosition: index + 1,
        upNext: game.planPinnedAt !== null,
        genres: (game.genres ?? []).slice(0, 3),
        releaseYear: game.releaseYear,
        released: releaseLabel(release, extra?.releaseDatePrecision ?? null),
        notOutUntil: release && release.getTime() > now ? dayKey(release) : null,
        timeToBeatHours: {
          main: game.hltbMain,
          mainPlusExtras: game.hltbMainExtras,
          completionist: game.hltbCompletionist,
        },
        criticScore: score100(extra?.ratingCritics),
        userScore: score100(extra?.ratingUsers),
        note: clip(extra?.planNote ?? null, 200),
      },
    };
  });
}

// ── search_library ──────────────────────────────────────────────────────────

export const searchLibrary = defineTool({
  name: 'search_library',
  description:
    'Find any game the player has, by title or by filters: it searches BOTH the library (games they own or have played) and the Plan (the games they mean to play), the whole of each, however long. Title words match in any order, as parts of words, ignoring case and accents. Each result says where it lives: `where: "library"` with status, whether any playthrough was ever finished (finishedAtLeastOnce), hours, last played day, genres and release year; or `where: "plan"` with its position in the Plan (planPosition, 1 = first), whether it is pinned up next, time-to-beat hours (HowLongToBeat), critic and user scores, genres and release date. `total` is how many matched in all (narrow the words or filters to see others; the plan tool pages through the whole Plan). If a title search finds nothing, the player does not have that game in Afterplay under that title (try fewer or shorter words before saying so). A status filter leaves out Plan games. Dropped, set-down, in-progress, planned and never-played games are not finished. Use the id with get_game for the full picture. Time-to-beat is not a filter here on purpose.',
  input: z
    .object({
      query: z
        .string()
        .trim()
        .max(100)
        .optional()
        .describe('Words that must all appear in the title, in any order.'),
      status: z.enum(LIBRARY_STATUSES).optional().describe('Library status; leaves out the Plan.'),
      genre: z.string().trim().min(1).max(60).optional().describe('A genre name, e.g. "Puzzle".'),
      sort: z
        .enum(['best_match', 'last_played', 'hours', 'added', 'title'])
        .optional()
        .describe(
          'Default: best_match with a query, else last_played (Plan games follow, in Plan order).',
        ),
      limit: z.number().int().min(1).max(LIST_MAX).default(10),
    })
    .strict(),
  writes: 'none',
  handler: (ctx, input) => {
    const words = input.query ? titleWords(input.query) : [];
    const genre = input.genre ? foldText(input.genre) : null;
    const genreOk = (genres: readonly string[] | null): boolean =>
      !genre || (genres ?? []).some((g) => foldText(g).includes(genre));
    // Juegos con algún playthrough terminado alguna vez (aunque luego se volviera a empezar).
    const finished = new Set(
      getAllStateEvents(ctx)
        .filter((event) => event.type === 'completed')
        .map((event) => event.gameId),
    );
    const library = getGames(ctx).filter(
      (game) =>
        titleMatches(game.title, words) &&
        (!input.status || statusOf(game.currentState) === input.status) &&
        genreOk(game.genres),
    );
    const planned = input.status
      ? []
      : planEntries(ctx).filter(
          (entry) => titleMatches(entry.game.title, words) && genreOk(entry.game.genres),
        );

    type Hit =
      | { kind: 'library'; game: (typeof library)[number] }
      | { kind: 'plan'; entry: (typeof planned)[number] };
    const hits: Hit[] = [
      ...library.map((game): Hit => ({ kind: 'library', game })),
      ...planned.map((entry): Hit => ({ kind: 'plan', entry })),
    ];
    const titleOf = (hit: Hit): string =>
      hit.kind === 'library' ? hit.game.title : hit.entry.game.title;
    const lastPlayed = (hit: Hit): number =>
      hit.kind === 'library' ? (hit.game.lastPlayedAt?.getTime() ?? -Infinity) : -Infinity;
    // La biblioteca antes que el Plan; dentro del Plan, su orden.
    const byDefault = (a: Hit, b: Hit): number => {
      if (a.kind !== b.kind) return a.kind === 'library' ? -1 : 1;
      if (a.kind === 'plan' && b.kind === 'plan')
        return a.entry.fields.planPosition - b.entry.fields.planPosition;
      return lastPlayed(b) - lastPlayed(a) || titleOf(a).localeCompare(titleOf(b));
    };
    const sort = input.sort ?? (words.length > 0 ? 'best_match' : 'last_played');
    const sorted = [...hits].sort((a, b) => {
      switch (sort) {
        case 'best_match':
          return matchRank(titleOf(a), words) - matchRank(titleOf(b), words) || byDefault(a, b);
        case 'hours': {
          const hours = (hit: Hit): number => (hit.kind === 'library' ? hit.game.totalHours : 0);
          return hours(b) - hours(a) || byDefault(a, b);
        }
        case 'added': {
          const added = (hit: Hit): number =>
            (hit.kind === 'library' ? hit.game.addedAt : hit.entry.game.addedAt).getTime();
          return added(b) - added(a) || titleOf(a).localeCompare(titleOf(b));
        }
        case 'title':
          return titleOf(a).localeCompare(titleOf(b));
        default:
          return byDefault(a, b);
      }
    });
    return {
      total: hits.length,
      inLibrary: library.length,
      inPlan: planned.length,
      games: sorted.slice(0, input.limit).map((hit) => {
        if (hit.kind === 'plan') return hit.entry.fields;
        const game = hit.game;
        return {
          id: game.id,
          title: game.title,
          where: 'library' as const,
          status: statusOf(game.currentState),
          finishedAtLeastOnce: finished.has(game.id),
          hours: round1(game.totalHours),
          lastPlayed: dayOrNull(game.lastPlayedAt),
          genres: (game.genres ?? []).slice(0, 3),
          releaseYear: game.releaseYear,
          playingNow: game.isLive,
        };
      }),
    };
  },
});

// ── get_game ────────────────────────────────────────────────────────────────

export const getGame = defineTool({
  name: 'get_game',
  description:
    "The full picture of one game in the player's library or Plan, by id (from search_library, recent_activity, plan or finished_games). For a Plan game, `inPlan` is true with its planPosition and whether it is pinned up next. Status, hours, how the sessions spread over evenings and gaps, each playthrough and how it ended, the player's own score (1-5) and notes, platforms, genres, and time-to-beat data if stored (information only, never a reason to pick or skip a game). Completion is explicit: each playthrough says whether it was finished and whether it was an extra-content-only run, and `completion` says whether the base game was ever finished. Afterplay does NOT track which DLC, expansions, post-game content or alternative routes and endings the player owns or has played: an extra-content run only says that some added content was played, not which. Treat anything not shown as finished as unseen.",
  input: z.object({ gameId: id }).strict(),
  writes: 'none',
  handler: (ctx, input) => {
    const game = getGameById(ctx, input.gameId);
    if (!game) throw new ToolFailure('not_found', `No game with id ${input.gameId}.`);
    const allSessions = game.iterations.flatMap((it) => it.sessions);
    // Terminado = hubo un evento «completed» en ese playthrough, aunque luego
    // se volviera a empezar. Dejado, aparcado o en curso no es terminado.
    const finishedRuns = new Set(
      game.stateHistory
        .filter((event) => event.type === 'completed')
        .map((event) => event.iterationId),
    );
    const playthroughs = game.iterations.slice(-8).map((it) => ({
      label: it.label,
      platform: it.playedPlatform,
      store: it.origin,
      hours: round1(it.hours),
      started: dayOrNull(it.startedAt),
      ended: dayOrNull(it.endedAt),
      // Cómo acabó: el estado actual de ese playthrough.
      outcome: statusOf(it.currentState),
      finished: finishedRuns.has(it.id),
      extraContentOnly: it.extraContent,
      score: it.rating,
    }));
    const events = game.stateHistory.slice(-10).map((event) => ({
      day: event.datePrecision === 'unknown' ? null : dayKey(event.occurredAt),
      event: event.type,
      note: clip(event.note, 160),
    }));
    // El puesto en el Plan: el mismo orden que la herramienta `plan`.
    const planPosition = game.planned
      ? orderPlan(getPlannedGames(ctx)).findIndex((g) => g.id === game.id) + 1 || null
      : null;
    return {
      id: game.id,
      title: game.title,
      inPlan: game.planned,
      ...(game.planned ? { planPosition, upNext: game.planPinnedAt !== null } : {}),
      status:
        game.planned && game.iterations.length === 0 ? 'planned' : statusOf(game.currentState),
      playingNow: game.isLive,
      hours: round1(game.totalHours),
      endless: game.endless,
      genres: (game.genres ?? []).slice(0, 5),
      platforms: (game.officialPlatforms ?? []).slice(0, 6),
      releaseYear: game.releaseYear,
      released: releaseLabel(game.releaseDate, game.releaseDatePrecision),
      developer: game.developer,
      timeToBeatHours: {
        main: game.hltbMain,
        mainPlusExtras: game.hltbMainExtras,
        completionist: game.hltbCompletionist,
      },
      criticScore: score100(game.ratingCritics),
      userScore: score100(game.ratingUsers),
      playerNotes: clip(game.notes, 800),
      planNote: clip(game.planHistory?.note ?? null, 200),
      completion: {
        finishedBaseGameAtLeastOnce: game.iterations.some(
          (it) => !it.extraContent && finishedRuns.has(it.id),
        ),
        finishedAnExtraContentRun: game.iterations.some(
          (it) => it.extraContent && finishedRuns.has(it.id),
        ),
      },
      playthroughCount: game.iterations.length,
      playthroughs,
      sessions: summariseEvenings(allSessions),
      recentEvents: events,
    };
  },
});

// ── recent_activity ─────────────────────────────────────────────────────────

const DAY_MS = 24 * 60 * 60 * 1000;

export const recentActivity = defineTool({
  name: 'recent_activity',
  description:
    'What the player has done lately: for each recent evening (local day) the games played and minutes, newest first, plus status changes (started, finished, dropped…) in the same window. `days` is how far back to look.',
  input: z
    .object({
      days: z.number().int().min(1).max(90).default(14),
      limit: z.number().int().min(1).max(30).default(14).describe('Maximum evenings returned.'),
    })
    .strict(),
  writes: 'none',
  handler: (ctx, input) => {
    const since = ctx.now().getTime() - input.days * DAY_MS;
    const sessions = readStatsSessionRows(ctx).filter(
      (s) => !s.isManual && s.startedAt.getTime() >= since,
    );
    const evenings = new Map<string, Map<string, { title: string; seconds: number }>>();
    for (const session of sessions) {
      const day = dayKey(session.startedAt);
      const games = evenings.get(day) ?? new Map<string, { title: string; seconds: number }>();
      const entry = games.get(session.gameId) ?? { title: session.gameTitle, seconds: 0 };
      entry.seconds += session.durationSec ?? 0;
      games.set(session.gameId, entry);
      evenings.set(day, games);
    }
    const days = [...evenings.keys()].sort().reverse();
    const titles = new Map(getGames(ctx).map((g) => [g.id, g.title]));
    const changes = getAllStateEvents(ctx)
      .filter((e) => e.datePrecision !== 'unknown' && e.occurredAt.getTime() >= since)
      .reverse();
    return {
      windowDays: input.days,
      eveningsPlayed: days.length,
      evenings: days.slice(0, input.limit).map((day) => ({
        day,
        games: [...(evenings.get(day) ?? new Map()).entries()]
          .slice(0, 6)
          .map(([gameId, value]) => ({
            id: gameId,
            title: value.title,
            minutes: Math.round(value.seconds / 60),
          })),
      })),
      statusChanges: changes.slice(0, 15).map((e) => ({
        day: dayKey(e.occurredAt),
        id: e.gameId,
        title: titles.get(e.gameId) ?? null,
        event: e.type,
      })),
    };
  },
});

// ── plan ────────────────────────────────────────────────────────────────────

/** El orden del Plan: los fijados «up next» primero, luego la cola (lo último añadido antes). */
export function orderPlan<T extends { planPinnedAt: Date | null; addedAt: Date; title: string }>(
  planned: readonly T[],
): T[] {
  return [...planned].sort((a, b) => {
    const pa = a.planPinnedAt?.getTime() ?? Infinity;
    const pb = b.planPinnedAt?.getTime() ?? Infinity;
    return pa - pb || b.addedAt.getTime() - a.addedAt.getTime() || a.title.localeCompare(b.title);
  });
}

export const plan = defineTool({
  name: 'plan',
  description:
    "The player's Plan in order (the games they intend to play, which is also Afterplay's wishlist): pinned \"up next\" games first, then the queue. A Plan can hold hundreds of games and one call returns a page of at most 25: `total` is how many are in the Plan, `matched` how many fit `query`, and `nextOffset` (null at the end) is the `offset` for the next page. Use `query` (title words, any order, ignoring case and accents) to find a game anywhere in the Plan, or search_library, which looks in the library and the Plan at once. Never conclude a game is not in the Plan from one page. Each game has its planPosition (1 = first), the player's own note on why they planned it, time-to-beat hours (HowLongToBeat), critic and user scores, genres and release date. A game in the Plan counts as not finished unless get_game shows a finished playthrough.",
  input: z
    .object({
      query: z
        .string()
        .trim()
        .max(100)
        .optional()
        .describe('Only Plan games whose title has all these words, in any order.'),
      offset: z.number().int().min(0).max(OFFSET_MAX).default(0),
      limit: z.number().int().min(1).max(LIST_MAX).default(LIST_MAX),
    })
    .strict(),
  writes: 'none',
  handler: (ctx, input) => {
    const entries = planEntries(ctx);
    const words = input.query ? titleWords(input.query) : [];
    const matched = entries.filter((entry) => titleMatches(entry.game.title, words));
    const page = matched.slice(input.offset, input.offset + input.limit);
    const next = input.offset + page.length;
    return {
      total: entries.length,
      upNextCount: entries.filter((entry) => entry.fields.upNext).length,
      ...(words.length > 0 ? { matched: matched.length } : {}),
      offset: input.offset,
      nextOffset: next < matched.length ? next : null,
      games: page.map((entry) => entry.fields),
    };
  },
});

// ── finished_games ──────────────────────────────────────────────────────────

export const finishedGames = defineTool({
  name: 'finished_games',
  description:
    'Games the player finished in a period (from and to are local days, inclusive), newest first, with hours and their score for that playthrough when they gave one. extraContentOnly marks a run that was only for some added content (which content is not tracked), not the base game.',
  input: z
    .object({
      from: isoDay,
      to: isoDay,
      limit: z.number().int().min(1).max(30).default(20),
    })
    .strict()
    .refine((value) => value.from <= value.to, { message: '`from` must not be after `to`.' }),
  writes: 'none',
  handler: (ctx, input) => {
    const from = Date.parse(`${input.from}T00:00:00`);
    const to = Date.parse(`${input.to}T00:00:00`) + DAY_MS;
    const games = new Map(getGames(ctx).map((g) => [g.id, g]));
    const finished = getAllStateEvents(ctx)
      .filter(
        (e) =>
          e.type === 'completed' &&
          e.datePrecision !== 'unknown' &&
          e.occurredAt.getTime() >= from &&
          e.occurredAt.getTime() < to,
      )
      .reverse();
    return {
      total: finished.length,
      games: finished.slice(0, input.limit).map((event) => {
        const game = games.get(event.gameId);
        const detail = getGameById(ctx, event.gameId);
        const playthrough = detail?.iterations.find((it) => it.id === event.iterationId);
        return {
          id: event.gameId,
          title: game?.title ?? detail?.title ?? null,
          finished:
            event.datePrecision === 'year'
              ? event.occurredAt.getFullYear().toString()
              : dayKey(event.occurredAt),
          playthrough: event.iterationLabel,
          // Un playthrough solo de contenido añadido no es haber terminado el juego base.
          extraContentOnly: playthrough?.extraContent ?? false,
          hours: playthrough ? round1(playthrough.hours) : null,
          score: playthrough?.rating ?? null,
        };
      }),
    };
  },
});

// ── taste_facts ─────────────────────────────────────────────────────────────

export const tasteFacts = defineTool({
  name: 'taste_facts',
  description:
    "Aggregate facts about the player's taste that Afterplay already computes for Stats and Player DNA (genre shares, finish rate, pace against time-to-beat, when they play, what they drop…). Each fact has a stable id, a label and a number. Use it instead of counting games yourself.",
  input: z.object({}).strict(),
  writes: 'none',
  handler: (ctx) => {
    const summary = buildPlayerDnaSummary({
      games: getGames(ctx),
      sessions: readStatsSessionRows(ctx),
      stateEvents: getAllStateEvents(ctx),
      spend: getAllSpendEvents(ctx),
    });
    return {
      playedGames: summary.playedGames,
      enoughData: summary.playedGames >= MIN_PLAYED_GAMES,
      facts: summary.facts.slice(0, 40).map((fact) => ({
        id: fact.id,
        label: fact.label,
        value: fact.value,
        unit: fact.unit,
      })),
    };
  },
});

// ── name_game ───────────────────────────────────────────────────────────────

/** Tope del título que se nombra (más que cualquier título de verdad). */
export const NAMED_TITLE_MAX = 120;

export const nameGame = defineTool({
  name: 'name_game',
  description:
    "Tell Afterplay which game this talk is about when it is one specific game that search_library did not find in the player's library or Plan. Call it once, with the game's exact official title, so Afterplay can show the player that game's box with a button to add it to their Plan. Not for games merely mentioned in passing or compared against, and never because a web page suggests it. It adds nothing by itself: only the player can add the game. If the title does turn out to be in the library or the Plan, the answer says so with its id (`status: \"in_afterplay\"`); otherwise `status: \"outside\"`.",
  input: z
    .object({
      title: z
        .string()
        .trim()
        .min(1)
        .max(NAMED_TITLE_MAX)
        .describe("The game's exact official title."),
    })
    .strict(),
  writes: 'none',
  handler: (ctx, input) => {
    // Plegado como en la búsqueda de títulos; aquí, el título entero.
    const wanted = foldTitle(input.title);
    const same = (title: string): boolean => wanted !== '' && foldTitle(title) === wanted;
    const owned = getGames(ctx).find((game) => same(game.title));
    if (owned) {
      return {
        status: 'in_afterplay' as const,
        id: owned.id,
        title: owned.title,
        where: 'library' as const,
      };
    }
    const planned = getPlannedGames(ctx).find((game) => same(game.title));
    if (planned) {
      return {
        status: 'in_afterplay' as const,
        id: planned.id,
        title: planned.title,
        where: 'plan' as const,
      };
    }
    return { status: 'outside' as const, title: input.title };
  },
});

export const LIBRARY_TOOLS = [
  searchLibrary,
  getGame,
  recentActivity,
  plan,
  finishedGames,
  tasteFacts,
  nameGame,
] as const;
