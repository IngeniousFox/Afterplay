import { z } from 'zod';
import { formatDayMonthYear } from '../../../shared/format';
import { isStatusAllowed, statusOptionsFor } from '../../../shared/gameStatus';
import {
  TALK_STATUS_PROPOSALS,
  type TalkAction,
  type TalkCatalogCard,
  type TalkStatusProposal,
} from '../../../shared/companion';
import { planAddUndoBlocked } from '../../../shared/planUndo';
import type { QueryContext } from '../../db/v2/queries/common/context';
import {
  createPlannedGame,
  deleteGame,
  findLiveGameIdForIgdb,
  reorderUpNext,
  setPlanPinned,
  updateGame,
} from '../../db/v2/queries/games';
import { getGameById, getPlannedGames } from '../../db/v2/queries/library';
import { deleteIteration, deleteStateEvent } from '../../db/v2/queries/playthroughs';
import { CatalogUnavailable, companionCatalog } from '../catalog';
import { orderPlan } from './library';
import { dayKey } from './shape';
import { ToolFailure, defineTool } from './types';
import { igdbOf, ownedByIgdb } from './world';

// LAS MANOS DEL COMPAÑERO (decisión del usuario: «directo con deshacer»).
// Hace directamente lo que solo AÑADE y se puede deshacer: apuntar en el Plan
// un juego del catálogo, fijarlo o soltarlo en Up next, ordenar Up next y
// añadir un párrafo a las notas de un juego. Lo que cambia el historial (un
// estado) solo lo PROPONE: lo pulsa la persona. Nunca borra. Cada herramienta
// devuelve `action` con lo necesario para deshacerla (`actions.ts`), que el
// registro guarda con la respuesta. Con el ajuste apagado no existen para el
// modelo (`hands: true`, ver el registro).

/** Lo que crea un juego en el Plan a partir de su ficha del catálogo. */
export type PlanAdder = (ctx: QueryContext, card: TalkCatalogCard) => Promise<{ id: string }>;

/** Sin red: la ficha del catálogo hace de datos del alta (pruebas, e2e, la eval). */
export const offlinePlanAdder: PlanAdder = async (ctx, card) => {
  const game = createPlannedGame(
    ctx,
    {
      source: { igdbId: card.igdbId },
      note: null,
      gameNotes: null,
      coverUrl: card.coverUrl,
      heroUrl: null,
      steamGridDbId: null,
    },
    {
      title: card.title,
      igdbId: card.igdbId,
      steamAppId: null,
      steamGridDbId: null,
      coverUrl: card.coverUrl,
      heroUrl: null,
      developer: card.developer,
      publisher: card.publisher,
      genres: card.genres,
      officialPlatforms: card.platforms,
      releaseYear: card.year,
      releaseDate: card.release ? new Date(card.release.date) : null,
      releaseDatePrecision: card.release?.precision ?? null,
      summary: card.summary,
      igdbCollections: card.series,
      hltbMain: card.timeToBeat?.main ?? null,
      hltbMainExtras: card.timeToBeat?.mainPlusExtras ?? null,
      hltbCompletionist: card.timeToBeat?.completionist ?? null,
      ratingCritics: card.criticScore,
      ratingCriticsCount: null,
      ratingUsers: card.userScore,
      ratingUsersCount: null,
    },
  );
  return { id: game.id };
};

let planAdder: PlanAdder = offlinePlanAdder;

/** La app pone el alta del Plan de verdad (la misma que «Add game»); las pruebas, la de sin red. */
export const setPlanAdder = (adder: PlanAdder): void => {
  planAdder = adder;
};

const id = z.string().trim().min(1).max(64);

/** Up next ahora, en su orden (los fijados del Plan). */
export const upNextIds = (ctx: QueryContext): string[] =>
  orderPlan(getPlannedGames(ctx))
    .filter((game) => game.planPinnedAt !== null)
    .map((game) => game.id);

const plannedGame = (ctx: QueryContext, gameId: string): { id: string; title: string } => {
  const game = getPlannedGames(ctx).find((entry) => entry.id === gameId);
  if (!game) {
    throw new ToolFailure(
      'not_found',
      `No game with id ${gameId} in the Plan. Use the Afterplay id of a Plan game (from plan or search_library).`,
    );
  }
  return { id: game.id, title: game.title };
};

const done = (action: TalkAction): { done: true; action: TalkAction } => ({ done: true, action });

// ── add_to_plan ────────────────────────────────────────────────────────────

export const addToPlan = defineTool({
  name: 'add_to_plan',
  description:
    "Add a game from the catalogue to the player's Plan, the same way Add game does (with its cover and data). Only when the player asked for it in this talk or said yes to your offer. Give the external id from search_catalog (`igdb:<n>`). If the game is already in Afterplay it does nothing and says where it is. The player can undo it from the talk.",
  input: z.object({ game: id.describe('External id, `igdb:<n>`, from search_catalog.') }).strict(),
  writes: 'plan',
  hands: true,
  handler: async (ctx, input) => {
    const igdbId = igdbOf(input.game);
    if (igdbId === null) {
      throw new ToolFailure(
        'not_found',
        'Use the exact external id search_catalog returned (like igdb:1234).',
      );
    }
    const known = ownedByIgdb(ctx).get(igdbId);
    const ownedId = known?.id ?? findLiveGameIdForIgdb(ctx, igdbId);
    const owned = ownedId ? getGameById(ctx, ownedId) : null;
    if (owned) {
      return {
        done: false,
        alreadyIn: owned.planned ? 'plan' : 'library',
        id: owned.id,
        title: owned.title,
      };
    }
    const card = await companionCatalog()
      .game(igdbId)
      .catch((error: unknown) => {
        if (error instanceof CatalogUnavailable) {
          throw new ToolFailure(
            'unavailable',
            'The catalogue is unavailable, so the game cannot be added now. Tell the player they can add it from Add game.',
          );
        }
        throw error;
      });
    if (!card)
      throw new ToolFailure('not_found', `No game with id ${input.game} in the catalogue.`);
    const added = await planAdder(ctx, card);
    return done({
      kind: 'add_to_plan',
      gameId: added.id,
      title: card.title,
      detail: null,
      state: 'done',
    });
  },
});

// ── pin_up_next ────────────────────────────────────────────────────────────

export const pinUpNext = defineTool({
  name: 'pin_up_next',
  description:
    "Pin a game of the player's Plan to Up next (pinned: true, it goes last in Up next) or unpin it (pinned: false). Only when the player asked for it in this talk or said yes to your offer. Use the Afterplay id of a Plan game. The player can undo it from the talk.",
  input: z
    .object({
      gameId: id.describe('The Afterplay id of a game in the Plan.'),
      pinned: z.boolean().describe('true to pin to Up next, false to unpin.'),
    })
    .strict(),
  writes: 'plan',
  hands: true,
  handler: (ctx, input) => {
    const game = plannedGame(ctx, input.gameId);
    const before = upNextIds(ctx);
    if (before.includes(game.id) === input.pinned) {
      return { done: false, alreadyPinned: input.pinned, title: game.title };
    }
    setPlanPinned(ctx, game.id, input.pinned);
    return done({
      kind: input.pinned ? 'pin' : 'unpin',
      gameId: game.id,
      title: game.title,
      detail: null,
      state: 'done',
      upNextBefore: before,
    });
  },
});

// ── order_up_next ──────────────────────────────────────────────────────────

export const orderUpNext = defineTool({
  name: 'order_up_next',
  description:
    'Put Up next in the order given: the same games that are pinned now, all of them, in a new order (first = next to play). Only when the player asked for it in this talk or said yes to your offer. Use their Afterplay ids (from plan). To add or remove a game from Up next use pin_up_next. The player can undo it from the talk.',
  input: z
    .object({
      gameIds: z.array(id).min(1).max(50).describe('Every Up next game, in the new order.'),
    })
    .strict(),
  writes: 'plan',
  hands: true,
  handler: (ctx, input) => {
    const before = upNextIds(ctx);
    const wanted = [...new Set(input.gameIds)];
    const same =
      wanted.length === before.length && wanted.every((gameId) => before.includes(gameId));
    if (!same) {
      throw new ToolFailure(
        'conflict',
        `Give exactly the ${before.length} games pinned in Up next now (in plan, upNext: true), in the new order; use pin_up_next to add or remove one.`,
      );
    }
    if (wanted.every((gameId, index) => before[index] === gameId)) {
      return { done: false, unchanged: true };
    }
    reorderUpNext(ctx, wanted);
    const titles = new Map(getPlannedGames(ctx).map((game) => [game.id, game.title]));
    return done({
      kind: 'order',
      gameId: wanted[0]!,
      title: titles.get(wanted[0]!) ?? '',
      detail: wanted.map((gameId) => titles.get(gameId) ?? '?').join(', '),
      state: 'done',
      upNextBefore: before,
      upNextAfter: wanted,
    });
  },
});

// ── add_game_note ──────────────────────────────────────────────────────────

/** Tope de un párrafo añadido a las notas de un juego. */
export const GAME_NOTE_MAX = 600;

/** La marca de un párrafo de Talk: quién y cuándo, para que se vea y se pueda quitar. */
export const talkNoteParagraph = (text: string, at: Date): string =>
  `*Talk, ${formatDayMonthYear(at)}:* ${text.replace(/\s+/g, ' ').trim()}`;

export const addGameNote = defineTool({
  name: 'add_game_note',
  description:
    "Add a paragraph to the player's own notes on a game (the notes field of its page), marked as written by you with today's date. It never rewrites or removes what is there. Only when the player asked you to note something on that game in this talk or said yes to your offer. In the player's language, no spoilers. The player can undo it from the talk. Not for your notebook about the player (that is add_note).",
  input: z
    .object({
      gameId: id.describe('The Afterplay id of the game (library or Plan).'),
      text: z.string().trim().min(1).max(GAME_NOTE_MAX).describe('The paragraph to add.'),
    })
    .strict(),
  writes: 'game_notes',
  hands: true,
  handler: (ctx, input) => {
    const game = getGameById(ctx, input.gameId);
    if (!game) throw new ToolFailure('not_found', `No game with id ${input.gameId}.`);
    const before = game.notes ?? '';
    const paragraph = talkNoteParagraph(input.text, ctx.now());
    const appended = before.trim() === '' ? paragraph : `\n\n${paragraph}`;
    updateGame(ctx, game.id, { notes: `${before.trimEnd()}${appended}` });
    return done({
      kind: 'note',
      gameId: game.id,
      title: game.title,
      detail: input.text.replace(/\s+/g, ' ').trim(),
      state: 'done',
      appended,
    });
  },
});

// ── propose_status ─────────────────────────────────────────────────────────

const STATUS_LABEL: Record<TalkStatusProposal, string> = {
  playing: 'Playing',
  beaten: 'Beaten',
  dropped: 'Dropped',
  on_hold: 'On Hold',
  resting: 'Resting',
};

export const proposeStatus = defineTool({
  name: 'propose_status',
  description:
    'Propose a status change for a game in the player\'s library (playing, beaten, dropped, on_hold; resting only for a game without an ending), with an optional short note. It changes NOTHING: the player sees a card with a button and decides. Use it whenever the player tells you a game\'s status changed ("I finished X"), instead of saying it is recorded. When the player says WHEN it happened ("yesterday", "on Sunday", "last week on the 3rd"), give that day as `on` (YYYY-MM-DD, worked out from the "Today is" line); leave it out when it is now or they did not say.',
  input: z
    .object({
      gameId: id.describe('The Afterplay id of a library game.'),
      status: z.enum(TALK_STATUS_PROPOSALS),
      note: z.string().trim().max(200).optional().describe('A short note for the history.'),
      on: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, 'a date as YYYY-MM-DD')
        .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00`)), 'not a real date')
        .optional()
        .describe('The day it happened, when the player said one (YYYY-MM-DD).'),
    })
    .strict(),
  writes: 'none',
  hands: true,
  // Sin esquema estricto: con su nota opcional se pasaría del tope de 24
  // parámetros opcionales de la API (Zod valida igual al ejecutar).
  strict: false,
  handler: (ctx, input) => {
    const game = getGameById(ctx, input.gameId);
    if (!game || game.planned) {
      throw new ToolFailure(
        'not_found',
        `No library game with id ${input.gameId}. A status is for games in the library, not the Plan.`,
      );
    }
    // La misma regla que el botón de estado de la ficha y la guarda del main
    // (shared/gameStatus.ts): Resting solo para un endless, y un endless ni
    // se termina ni se aparca.
    const allowed: readonly TalkStatusProposal[] = statusOptionsFor(game.endless);
    if (!isStatusAllowed(input.status, game.endless)) {
      throw new ToolFailure(
        'conflict',
        `${game.title} ${game.endless ? 'has no ending' : 'has an ending'}: its statuses are ${allowed.join(', ')}.`,
      );
    }
    // Un día que dice la persona es de calendario (no el día de juego de
    // 06:00 a 06:00): «ayer» es la fecha de ayer. Nunca en el futuro.
    if (input.on && input.on > dayKey(ctx.now())) {
      throw new ToolFailure('conflict', `${input.on} has not happened yet: give a past day.`);
    }
    return {
      proposed: true,
      action: {
        kind: 'status',
        gameId: game.id,
        title: game.title,
        detail: STATUS_LABEL[input.status],
        state: 'proposed',
        proposed: {
          status: input.status,
          note: input.note ?? null,
          ...(input.on && input.on !== dayKey(ctx.now()) ? { on: input.on } : {}),
        },
      } satisfies TalkAction,
    };
  },
});

export const HAND_TOOLS = [addToPlan, pinUpNext, orderUpNext, addGameNote, proposeStatus] as const;

// ── Deshacer ───────────────────────────────────────────────────────────────

/**
 * Dónde está el párrafo que escribió Talk, ENTERO y como párrafo suelto (de
 * un salto de párrafo o el principio al siguiente o el final), el último si
 * hay varios. Null si ya no está así: un párrafo al que la persona añadió
 * texto sigue conteniendo el de Talk, pero ya no es solo de Talk (TLK-H8).
 */
export function findTalkParagraph(
  notes: string,
  appended: string,
): { before: string; after: string } | null {
  const paragraph = appended.trim();
  if (paragraph === '') return null;
  let at = notes.lastIndexOf(paragraph);
  while (at >= 0) {
    const before = notes.slice(0, at);
    const after = notes.slice(at + paragraph.length);
    const startsParagraph = /^\s*$/.test(before) || /\n[ \t]*\n\s*$/.test(before);
    const endsParagraph = /^\s*$/.test(after) || /^[ \t]*\n[ \t]*\n/.test(after);
    if (startsParagraph && endsParagraph) return { before, after };
    at = at === 0 ? -1 : notes.lastIndexOf(paragraph, at - 1);
  }
  return null;
}

/** Las notas sin el párrafo de Talk (y sin el salto que lo separaba). */
const withoutParagraph = ({ before, after }: { before: string; after: string }): string => {
  if (/^\s*$/.test(before)) return after.replace(/^\s+/, '');
  return `${before.replace(/\s+$/, '')}${after.replace(/\s+$/, '')}`;
};

/** El juego sigue en el Plan (vivo). */
const inPlan = (ctx: QueryContext, gameId: string): boolean =>
  getPlannedGames(ctx).some((game) => game.id === gameId);

/**
 * Por qué ya no se puede deshacer algo hecho (null: se puede). Deshacer
 * vuelve EXACTAMENTE lo que hizo Talk y nada que la persona hiciera a mano
 * después: un juego apuntado en el Plan solo sale si no se ha tocado desde
 * entonces; un párrafo, si sigue entero y tal cual en las notas; un pin, si
 * ese juego sigue como Talk lo dejó; un orden, si Up next sigue igual.
 */
export function undoBlocked(ctx: QueryContext, action: TalkAction): string | null {
  if (action.state !== 'done') return null;
  switch (action.kind) {
    case 'add_to_plan':
      // La misma cautela que el «Add to Plan» directo de Ctrl K.
      return planAddUndoBlocked(getGameById(ctx, action.gameId));
    case 'note': {
      const game = getGameById(ctx, action.gameId);
      if (!game) return 'The game is no longer in Afterplay.';
      return action.appended && findTalkParagraph(game.notes ?? '', action.appended)
        ? null
        : 'The note has been changed since.';
    }
    case 'pin':
      if (!inPlan(ctx, action.gameId)) return 'The game is no longer in the Plan.';
      return upNextIds(ctx).includes(action.gameId) ? null : 'It is no longer in Up next.';
    case 'unpin':
      if (!inPlan(ctx, action.gameId)) return 'The game is no longer in the Plan.';
      return upNextIds(ctx).includes(action.gameId) ? 'It is back in Up next already.' : null;
    case 'order': {
      const now = upNextIds(ctx);
      // Sin el orden de después (charlas de antes): basta con que sean los mismos.
      const same = action.upNextAfter
        ? now.length === action.upNextAfter.length &&
          now.every((gameId, index) => action.upNextAfter![index] === gameId)
        : now.length === (action.upNextBefore ?? []).length &&
          now.every((gameId) => (action.upNextBefore ?? []).includes(gameId));
      return same ? null : 'Up next has changed since.';
    }
    case 'status':
      return null;
  }
}

/** Un estado aceptado se deshace quitando lo que creó (si sigue siendo de ese juego). */
export function undoAcceptedStatus(
  ctx: QueryContext,
  action: TalkAction,
): { ok: true } | { ok: false; reason: string } {
  if (action.kind !== 'status' || action.state !== 'accepted' || !action.created) {
    return { ok: false, reason: 'Nothing to undo.' };
  }
  const game = getGameById(ctx, action.gameId);
  if (!game) return { ok: false, reason: 'The game is no longer in Afterplay.' };
  const own = new Set(game.stateHistory.map((event) => String(event.id)));
  for (const eventId of [...action.created.eventIds].reverse()) {
    if (own.has(eventId)) deleteStateEvent(ctx, eventId);
  }
  const iteration = action.created.iterationId
    ? game.iterations.find((entry) => String(entry.id) === action.created!.iterationId)
    : undefined;
  if (iteration && iteration.sessions.length === 0) deleteIteration(ctx, String(iteration.id));
  return { ok: true };
}

/** Deshace algo hecho por Talk (no las propuestas: esas las deshace quien las pulsó). */
export function undoAction(
  ctx: QueryContext,
  action: TalkAction,
): { ok: true } | { ok: false; reason: string } {
  if (action.state !== 'done') return { ok: false, reason: 'Nothing to undo.' };
  const blocked = undoBlocked(ctx, action);
  if (blocked) return { ok: false, reason: blocked };
  switch (action.kind) {
    case 'add_to_plan':
      deleteGame(ctx, action.gameId);
      return { ok: true };
    case 'note': {
      const game = getGameById(ctx, action.gameId)!;
      const found = findTalkParagraph(game.notes ?? '', action.appended!)!;
      const next = withoutParagraph(found);
      updateGame(ctx, game.id, { notes: next.trim() === '' ? null : next });
      return { ok: true };
    }
    case 'pin':
      // Solo el pin de Talk: los que la persona puso después se quedan (TLK-H2).
      setPlanPinned(ctx, action.gameId, false);
      return { ok: true };
    case 'unpin': {
      // Vuelve a su sitio de antes: detrás del último de los que tenía delante
      // que sigue fijado; lo demás de Up next, como esté ahora.
      setPlanPinned(ctx, action.gameId, true);
      const before = action.upNextBefore ?? [];
      const ahead = before.slice(0, Math.max(0, before.indexOf(action.gameId)));
      const rest = upNextIds(ctx).filter((gameId) => gameId !== action.gameId);
      let insertAt = 0;
      rest.forEach((gameId, index) => {
        if (ahead.includes(gameId)) insertAt = index + 1;
      });
      reorderUpNext(ctx, [...rest.slice(0, insertAt), action.gameId, ...rest.slice(insertAt)]);
      return { ok: true };
    }
    case 'order': {
      const before = (action.upNextBefore ?? []).filter((gameId) => inPlan(ctx, gameId));
      if (before.length > 0) reorderUpNext(ctx, before);
      return { ok: true };
    }
    case 'status':
      return { ok: false, reason: 'A proposal is not something done.' };
  }
}
