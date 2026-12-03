import { z } from 'zod';
import {
  CALL_RESOLUTIONS,
  CALL_RESOLUTION_TEXT_MAX,
  CALL_STANCES,
  CALL_STATEMENT_MAX,
  CALL_TITLE_MAX,
  NOTEBOOK_SECTIONS,
  NOTE_ORIGINS,
  NOTE_TEXT_MAX,
  ORIGIN_DETAIL_MAX,
  type NotebookCall,
  type NotebookNote,
} from '../../../shared/companion';
import {
  EXTERNAL_ID_PATTERN,
  addNote,
  confirmNote,
  getCall,
  listCalls,
  listNotes,
  recordCall,
  removeNote,
  resolveCall,
  rewriteNote,
} from '../../db/v2/queries/companion';
import { getGames, getPlannedGames } from '../../db/v2/queries/library';
import { CatalogUnavailable, companionCatalog } from '../catalog';
import { clip, dayOrNull } from './shape';
import { igdbOf } from './world';
import { ToolFailure, defineTool } from './types';

// Herramientas del cuaderno y de los pronósticos: las ÚNICAS que escriben, y
// solo en `notebook_notes` y `notebook_calls`.

const id = z.string().trim().min(1).max(64);
const oneLine = (max: number): z.ZodString =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((value) => !/[\r\n]/.test(value), 'one line, no line breaks');

const NOTES_MAX = 36;
const CALLS_MAX = 30;

const noteView = (note: NotebookNote): Record<string, unknown> => ({
  id: note.id,
  section: note.section,
  text: note.text,
  origin: note.originKind,
  originDetail: note.originDetail,
  originDay: dayOrNull(note.originAt),
  updated: dayOrNull(note.updatedAt),
  // «Antes del <replaced> decía …»
  before:
    note.previousText === null
      ? null
      : { text: clip(note.previousText, 140), until: dayOrNull(note.replacedAt) },
  confirmed: dayOrNull(note.confirmedAt),
});

const callView = (call: NotebookCall): Record<string, unknown> => ({
  id: call.id,
  gameId: call.gameId,
  title: call.gameTitle,
  externalId: call.externalId,
  stance: call.stance,
  statement: call.statement,
  made: dayOrNull(call.madeAt),
  resolution: call.resolution,
  resolved: dayOrNull(call.resolvedAt),
  resolutionText: call.resolutionText,
  rewrittenNoteId: call.rewrittenNoteId,
});

// ── Notas ───────────────────────────────────────────────────────────────────

export const listNotesTool = defineTool({
  name: 'list_notes',
  description:
    'Your notebook about this player (up to 36 notes; `total` says if there are more, then ask per section), grouped by section (pulls_you_in, wears_you_out, where_you_are). Each note keeps its origin, dates, what it said before its last rewrite, and when the player last confirmed it is still true. Read it at the start of a talk.',
  input: z.object({ section: z.enum(NOTEBOOK_SECTIONS).optional() }).strict(),
  writes: 'none',
  handler: (ctx, input) => {
    const notes = listNotes(ctx).filter((n) => !input.section || n.section === input.section);
    return {
      total: notes.length,
      // Si no caben todas, `total` lo dice y se piden por sección.
      notes: notes.slice(0, NOTES_MAX).map(noteView),
    };
  },
});

export const addNoteTool = defineTool({
  name: 'add_note',
  description:
    'Write a new short note in your own words about what you learned of the player. Only for things worth remembering across talks and PCs. Say where it came from: a talk, their sessions, or the player told you to write it.',
  input: z
    .object({
      section: z.enum(NOTEBOOK_SECTIONS),
      text: z.string().trim().min(1).max(NOTE_TEXT_MAX),
      origin: z.enum(NOTE_ORIGINS),
      originDetail: oneLine(ORIGIN_DETAIL_MAX).optional(),
    })
    .strict(),
  writes: 'notebook_notes',
  handler: (ctx, input) =>
    noteView(
      addNote(ctx, {
        section: input.section,
        text: input.text,
        originKind: input.origin,
        originDetail: input.originDetail ?? null,
      }),
    ),
});

export const rewriteNoteTool = defineTool({
  name: 'rewrite_note',
  description:
    'Correct a note in place when it turned out wrong or changed. The notebook keeps what it said before (one level). Optionally move it to another section and say where the correction came from.',
  input: z
    .object({
      noteId: id,
      text: z.string().trim().min(1).max(NOTE_TEXT_MAX),
      section: z.enum(NOTEBOOK_SECTIONS).optional(),
      origin: z.enum(NOTE_ORIGINS).optional(),
      originDetail: oneLine(ORIGIN_DETAIL_MAX).optional(),
    })
    .strict(),
  writes: 'notebook_notes',
  handler: (ctx, input) => {
    const note = rewriteNote(ctx, input.noteId, {
      text: input.text,
      section: input.section,
      originKind: input.origin,
      originDetail: input.originDetail ?? null,
    });
    if (!note) throw new ToolFailure('not_found', `No note with id ${input.noteId}.`);
    return noteView(note);
  },
});

export const confirmNoteTool = defineTool({
  name: 'confirm_note',
  description: 'Mark a note as still true today, after the player confirmed it.',
  input: z.object({ noteId: id }).strict(),
  writes: 'notebook_notes',
  handler: (ctx, input) => {
    const note = confirmNote(ctx, input.noteId);
    if (!note) throw new ToolFailure('not_found', `No note with id ${input.noteId}.`);
    return noteView(note);
  },
});

export const removeNoteTool = defineTool({
  name: 'remove_note',
  description: 'Remove a note that is no longer true or that the player asked you to forget.',
  input: z.object({ noteId: id }).strict(),
  writes: 'notebook_notes',
  handler: (ctx, input) => {
    if (!removeNote(ctx, input.noteId)) {
      throw new ToolFailure('not_found', `No note with id ${input.noteId}.`);
    }
    return { removed: input.noteId };
  },
});

// ── Pronósticos ─────────────────────────────────────────────────────────────

export const listCallsTool = defineTool({
  name: 'list_calls',
  description:
    'Your past calls ("you will / won\'t like X"), newest first, with how each was resolved (open, right, wrong). Filter by resolution or by game id.',
  input: z
    .object({
      resolution: z.enum(CALL_RESOLUTIONS).optional(),
      gameId: id.optional(),
      limit: z.number().int().min(1).max(CALLS_MAX).default(15),
    })
    .strict(),
  writes: 'none',
  handler: (ctx, input) => {
    const page = listCalls(ctx, input);
    return { total: page.total, calls: page.calls.map(callView) };
  },
});

export const recordCallTool = defineTool({
  name: 'record_call',
  description:
    'Record a call you just made about whether the player will like a game, so it can be checked later against what they actually play. At most one or two per answer, for the games you really commit to: never one per recommended game, and never the same game again in a talk. A game has one open call at a time: recording another for a game whose call is still open does not add a second one, it makes that call say the new sentence (so only do it when your view has changed). Always say which game. Use gameId when the game is in the library (or Plan); otherwise give its title, its external id (externalId, like "igdb:1234" from search_catalog, or "steam:5678"), or both. The statement is the call as you said it: one spoiler-free sentence of about 140 characters at most. The app shows it under a short headline ("You\'ll like this one." and so on), so don\'t start it by repeating that.',
  input: z
    .object({
      gameId: id.optional(),
      title: oneLine(CALL_TITLE_MAX).optional(),
      externalId: z.string().regex(EXTERNAL_ID_PATTERN, 'igdb:<id> or steam:<appid>').optional(),
      stance: z.enum(CALL_STANCES),
      statement: oneLine(CALL_STATEMENT_MAX),
    })
    .strict()
    .refine(
      (value) =>
        value.gameId !== undefined
          ? value.title === undefined
          : value.title !== undefined || value.externalId !== undefined,
      {
        message:
          'Say which game: gameId (its Afterplay id, from search_library or get_game) or, for a game outside Afterplay, title and/or externalId (from search_catalog). Not gameId and title together.',
      },
    ),
  writes: 'notebook_calls',
  handler: async (ctx, input) => {
    // Solo el id de catálogo: el juego, si ya está en Afterplay; si no, su
    // título en el catálogo (sin catálogo, que lo diga con su título).
    if (input.gameId === undefined && input.title === undefined) {
      const igdbId = igdbOf(input.externalId ?? '');
      if (igdbId === null) {
        throw new ToolFailure(
          'not_found',
          'Give the title too: this external id cannot be looked up.',
        );
      }
      const owned = [...getGames(ctx), ...getPlannedGames(ctx)].find(
        (game) => game.igdbId === igdbId,
      );
      const title = owned
        ? null
        : await companionCatalog()
            .game(igdbId)
            .then((game) => game?.title ?? null)
            .catch((error: unknown) => {
              if (error instanceof CatalogUnavailable) return null;
              throw error;
            });
      if (!owned && !title) {
        throw new ToolFailure(
          'not_found',
          'Give the title too: the catalogue could not name this game.',
        );
      }
      input = owned ? { ...input, gameId: owned.id } : { ...input, title: title as string };
    }
    const result = recordCall(
      ctx,
      input.gameId !== undefined
        ? {
            gameId: input.gameId,
            stance: input.stance,
            statement: input.statement,
            externalId: input.externalId,
          }
        : {
            title: input.title as string,
            stance: input.stance,
            statement: input.statement,
            externalId: input.externalId,
          },
    );
    if (!result.ok) throw new ToolFailure('not_found', `No game with id ${input.gameId}.`);
    return callView(result.call);
  },
});

export const resolveCallTool = defineTool({
  name: 'resolve_call',
  description:
    'Resolve a call as right or wrong when you know something the library does not (for example the player told you), or reopen it with "open", with a one-line reason and no spoilers. Afterplay also resolves calls by itself from what the player plays (finished, dropped, set down or left); a call you resolve here is not overwritten by that. A call the player settled themselves is theirs: you cannot change it. If it was wrong and you rewrote a note because of it, link that note.',
  input: z
    .object({
      callId: id,
      resolution: z.enum(CALL_RESOLUTIONS),
      text: oneLine(CALL_RESOLUTION_TEXT_MAX).optional(),
      rewrittenNoteId: id.optional(),
    })
    .strict(),
  writes: 'notebook_calls',
  handler: (ctx, input) => {
    // La persona tiene la última palabra: lo que decidió ella no lo cambia el modelo.
    if (getCall(ctx, input.callId)?.resolvedBy === 'user') {
      throw new ToolFailure(
        'conflict',
        `The player settled call ${input.callId} themselves. Leave it as they said.`,
      );
    }
    const result = resolveCall(ctx, input.callId, {
      resolution: input.resolution,
      text: input.text ?? null,
      rewrittenNoteId: input.rewrittenNoteId,
    });
    if (!result.ok) {
      throw new ToolFailure(
        'not_found',
        result.reason === 'call_not_found'
          ? `No call with id ${input.callId}.`
          : `No note with id ${input.rewrittenNoteId}.`,
      );
    }
    return callView(result.call);
  },
});

export const NOTEBOOK_TOOLS = [
  listNotesTool,
  addNoteTool,
  rewriteNoteTool,
  confirmNoteTool,
  removeNoteTool,
  listCallsTool,
  recordCallTool,
  resolveCallTool,
] as const;
