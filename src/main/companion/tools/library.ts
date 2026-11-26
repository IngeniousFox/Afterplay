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

const normalise = (text: string): string =>
  text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();

// ── search_library ──────────────────────────────────────────────────────────

export const searchLibrary = defineTool({
  name: 'search_library',
  description:
    "Search the player's library (games they own or have played; not the Plan). Filter by words in the title, by status and by genre, and sort. Returns at most `limit` games with id, title, status, whether any playthrough was ever finished (finishedAtLeastOnce), hours played, last played day, genres and release year, plus how many matched in total. Dropped, set-down, in-progress and never-played games are not finished. Use the id with get_game for the full picture, including whether the base game itself was finished. Time-to-beat is not a filter here on purpose.",
  input: z
    .object({
      query: z.string().trim().max(100).optional().describe('Words that must appear in the title.'),
      status: z.enum(LIBRARY_STATUSES).optional(),
      genre: z.string().trim().min(1).max(60).optional().describe('A genre name, e.g. "Puzzle".'),
      sort: z.enum(['last_played', 'hours', 'added', 'title']).default('last_played'),
      limit: z.number().int().min(1).max(LIST_MAX).default(10),
    })
    .strict(),
  writes: 'none',
  handler: (ctx, input) => {
    const words = input.query ? normalise(input.query).split(/\s+/).filter(Boolean) : [];
    const genre = input.genre ? normalise(input.genre) : null;
    // Juegos con algún playthrough terminado alguna vez (aunque luego se volviera a empezar).
    const finished = new Set(
      getAllStateEvents(ctx)
        .filter((event) => event.type === 'completed')
        .map((event) => event.gameId),
    );
    const matches = getGames(ctx).filter((game) => {
      if (words.length > 0) {
        const title = normalise(game.title);
        if (!words.every((word) => title.includes(word))) return false;
      }
      if (input.status && statusOf(game.currentState) !== input.status) return false;
      if (genre && !(game.genres ?? []).some((g) => normalise(g).includes(genre))) return false;
      return true;
    });
    const time = (date: Date | null): number => date?.getTime() ?? -Infinity;
    const sorted = [...matches].sort((a, b) => {
      switch (input.sort) {
        case 'hours':
          return b.totalHours - a.totalHours || a.title.localeCompare(b.title);
        case 'added':
          return b.addedAt.getTime() - a.addedAt.getTime() || a.title.localeCompare(b.title);
        case 'title':
          return a.title.localeCompare(b.title);
        default:
          return time(b.lastPlayedAt) - time(a.lastPlayedAt) || a.title.localeCompare(b.title);
      }
    });
    return {
      total: matches.length,
      games: sorted.slice(0, input.limit).map((game) => ({
        id: game.id,
        title: game.title,
        status: statusOf(game.currentState),
        finishedAtLeastOnce: finished.has(game.id),
        hours: round1(game.totalHours),
        lastPlayed: dayOrNull(game.lastPlayedAt),
        genres: (game.genres ?? []).slice(0, 3),
        releaseYear: game.releaseYear,
        playingNow: game.isLive,
      })),
    };
  },
});

// ── get_game ────────────────────────────────────────────────────────────────

export const getGame = defineTool({
  name: 'get_game',
  description:
    "The full picture of one game in the player's library or Plan, by id (from search_library, recent_activity, plan or finished_games): status, hours, how the sessions spread over evenings and gaps, each playthrough and how it ended, the player's own score (1-5) and notes, platforms, genres, and time-to-beat data if stored (information only, never a reason to pick or skip a game). Completion is explicit: each playthrough says whether it was finished and whether it was an extra-content-only run, and `completion` says whether the base game was ever finished. Afterplay does NOT track which DLC, expansions, post-game content or alternative routes and endings the player owns or has played: an extra-content run only says that some added content was played, not which. Treat anything not shown as finished as unseen.",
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
    return {
      id: game.id,
      title: game.title,
      inPlan: game.planned,
      status: statusOf(game.currentState),
      playingNow: game.isLive,
      hours: round1(game.totalHours),
      endless: game.endless,
      genres: (game.genres ?? []).slice(0, 5),
      platforms: (game.officialPlatforms ?? []).slice(0, 6),
      releaseYear: game.releaseYear,
      developer: game.developer,
      timeToBeatHours: {
        main: game.hltbMain,
        mainPlusExtras: game.hltbMainExtras,
        completionist: game.hltbCompletionist,
      },
      criticScore: game.ratingCritics === null ? null : Math.round(game.ratingCritics),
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
    "What is in the player's Plan (the games they intend to play, which is also Afterplay's wishlist): pinned \"up next\" games first, then the queue. Includes the player's own note on why they planned it and the release date for games not out yet. A game in the Plan counts as not finished unless get_game shows a finished playthrough.",
  input: z.object({ limit: z.number().int().min(1).max(LIST_MAX).default(LIST_MAX) }).strict(),
  writes: 'none',
  handler: (ctx, input) => {
    const planned = getPlannedGames(ctx);
    const extras = new Map(getPlannedGameExtras(ctx).map((e) => [e.id, e]));
    const now = ctx.now().getTime();
    const ordered = orderPlan(planned);
    return {
      total: planned.length,
      upNextCount: planned.filter((g) => g.planPinnedAt !== null).length,
      games: ordered.slice(0, input.limit).map((game) => {
        const extra = extras.get(game.id);
        const release = extra?.releaseDate ?? null;
        return {
          id: game.id,
          title: game.title,
          upNext: game.planPinnedAt !== null,
          genres: (game.genres ?? []).slice(0, 3),
          releaseYear: game.releaseYear,
          notOutUntil: release && release.getTime() > now ? dayKey(release) : null,
          timeToBeatMainHours: game.hltbMain,
          note: clip(extra?.planNote ?? null, 200),
        };
      }),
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

export const LIBRARY_TOOLS = [
  searchLibrary,
  getGame,
  recentActivity,
  plan,
  finishedGames,
  tasteFacts,
] as const;
