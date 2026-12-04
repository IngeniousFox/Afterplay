import {
  NOTE_TEXT_MAX,
  type CallResolution,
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
  removeCall,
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
 * La persona tiene la última palabra sobre un pronóstico (el agua del cielo).
 * `right`/`wrong`: lo da por bueno o por malo, esté abierto o lo haya resuelto
 * quien sea (ella, el modelo o la regla de lo jugado); queda `by: 'user'`, sin
 * frase (la interfaz dice «You said so on…»), y ni la regla ni el modelo lo
 * vuelven a tocar. Repetir su propio veredicto no escribe nada.
 * `open`: retira un veredicto suyo y el pronóstico vuelve a ser uno abierto
 * cualquiera (la regla puede resolverlo otra vez). Solo el suyo: lo que
 * decidió otro se cambia, no se retira.
 * Uno que no existe, o un `open` que no toca: null.
 */
export function userResolveCall(
  ctx: QueryContext,
  id: string,
  resolution: CallResolution,
): NotebookCall | null {
  const call = getCall(ctx, id);
  if (!call) return null;
  if (resolution === 'open') {
    if (call.resolution === 'open' || call.resolvedBy !== 'user') return null;
  } else if (call.resolution === resolution && call.resolvedBy === 'user') {
    return call;
  }
  const result = resolveCall(ctx, id, { resolution, by: 'user', text: null });
  if (!result.ok) return null;
  return resolution === 'open'
    ? { ...result.call, notPlayedSince: notPlayedSince(ctx, result.call, ctx.now()) }
    : result.call;
}

/**
 * La persona borra un pronóstico que no quiere ver más (cualquiera, abierto o
 * resuelto). Solo ella: el modelo no tiene herramienta para borrar los suyos,
 * que si no podría quitar de en medio los que falla.
 */
export const userRemoveCall = (ctx: QueryContext, id: string): boolean => removeCall(ctx, id);

/** El pronóstico más reciente sobre un juego de la biblioteca, si hay alguno. */
export function latestCallForGame(ctx: QueryContext, gameId: string): NotebookCall | null {
  const call = listCalls(ctx, { gameId, limit: 1 }).calls[0];
  if (!call) return null;
  return call.resolution === 'open'
    ? { ...call, notPlayedSince: notPlayedSince(ctx, call, ctx.now()) }
    : call;
}
