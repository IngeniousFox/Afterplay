import {
  NOTE_TEXT_MAX,
  type NotebookCall,
  type NotebookNote,
  type NotebookSection,
  type NotebookView,
} from '../../shared/companion';
import type { CallGameFacts } from '../../shared/callCheck';
import type { QueryContext } from '../db/v2/queries/common/context';
import { notPlayedSince } from './callChecks';
import {
  addNote,
  confirmNote,
  getCall,
  listCalls,
  listNotes,
  removeNote,
  resolveCall,
  rewriteNote,
} from '../db/v2/queries/companion';

// LO QUE LA PERSONA HACE A MANO EN EL CUADERNO (fase 3, página del cuaderno y
// notas de la conversación). Mismas consultas que las herramientas del modelo
// (§15.10), con una regla propia: lo que escribe o reescribe la persona lleva
// origen `user`, y una reescritura guarda lo que decía antes, como siempre.

/** Cuántos pronósticos viajan a la interfaz (los más recientes). */
export const VIEW_CALLS_MAX = 100;

export function notebookView(ctx: QueryContext, now: Date = ctx.now()): NotebookView {
  const total = (resolution: 'right' | 'wrong'): number =>
    listCalls(ctx, { resolution, limit: 0 }).total;
  const cache = new Map<string, CallGameFacts | null>();
  // «Not played since» se calcula al leer (depende de hoy) y sale de la cuenta.
  const open = listCalls(ctx, { resolution: 'open' }).calls.map((call) => ({
    id: call.id,
    stale: notPlayedSince(ctx, call, now, cache),
  }));
  const stale = new Set(open.filter((call) => call.stale).map((call) => call.id));
  return {
    notes: listNotes(ctx),
    calls: listCalls(ctx, { limit: VIEW_CALLS_MAX }).calls.map((call) => ({
      ...call,
      notPlayedSince: stale.has(call.id),
    })),
    counts: {
      right: total('right'),
      wrong: total('wrong'),
      open: open.length - stale.size,
      notPlayedSince: stale.size,
    },
  };
}
const cleanText = (text: string): string | null => {
  const trimmed = text.replace(/\s+/g, ' ').trim();
  return trimmed === '' || trimmed.length > NOTE_TEXT_MAX ? null : trimmed;
};

export function userAddNote(
  ctx: QueryContext,
  input: { section: NotebookSection; text: string },
): NotebookNote | null {
  const text = cleanText(input.text);
  if (!text) return null;
  return addNote(ctx, { section: input.section, text, originKind: 'user' });
}

export function userRewriteNote(ctx: QueryContext, id: string, text: string): NotebookNote | null {
  const clean = cleanText(text);
  if (!clean) return null;
  return rewriteNote(ctx, id, { text: clean, originKind: 'user', originDetail: null });
}

export const userConfirmNote = (ctx: QueryContext, id: string): NotebookNote | null =>
  confirmNote(ctx, id);

export const userRemoveNote = (ctx: QueryContext, id: string): boolean => removeNote(ctx, id);

/**
 * La persona da por bueno o por malo un pronóstico abierto (el agua del
 * cielo): `by: 'user'`, sin frase (la interfaz dice «You said so on…»). La
 * regla de lo jugado no toca lo que no decidió ella. Uno ya resuelto, o que no
 * existe, no cambia: null.
 */
export function userResolveCall(
  ctx: QueryContext,
  id: string,
  resolution: 'right' | 'wrong',
): NotebookCall | null {
  const call = getCall(ctx, id);
  if (!call || call.resolution !== 'open') return null;
  const result = resolveCall(ctx, id, { resolution, by: 'user', text: null });
  return result.ok ? { ...result.call, notPlayedSince: false } : null;
}

/** El pronóstico más reciente sobre un juego de la biblioteca, si hay alguno. */
export function latestCallForGame(ctx: QueryContext, gameId: string): NotebookCall | null {
  const call = listCalls(ctx, { gameId, limit: 1 }).calls[0];
  if (!call) return null;
  return call.resolution === 'open'
    ? { ...call, notPlayedSince: notPlayedSince(ctx, call, ctx.now()) }
    : call;
}
