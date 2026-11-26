import {
  NOTE_TEXT_MAX,
  type NotebookCall,
  type NotebookNote,
  type NotebookSection,
  type NotebookView,
} from '../../shared/companion';
import type { QueryContext } from '../db/v2/queries/common/context';
import {
  addNote,
  confirmNote,
  listCalls,
  listNotes,
  removeNote,
  rewriteNote,
} from '../db/v2/queries/companion';

// LO QUE LA PERSONA HACE A MANO EN EL CUADERNO (fase 3, página del cuaderno y
// notas de la conversación). Mismas consultas que las herramientas del modelo
// (§15.10), con una regla propia: lo que escribe o reescribe la persona lleva
// origen `user`, y una reescritura guarda lo que decía antes, como siempre.

/** Cuántos pronósticos viajan a la interfaz (los más recientes). */
export const VIEW_CALLS_MAX = 100;

export function notebookView(ctx: QueryContext): NotebookView {
  const total = (resolution: 'right' | 'wrong' | 'open'): number =>
    listCalls(ctx, { resolution, limit: 0 }).total;
  return {
    notes: listNotes(ctx),
    calls: listCalls(ctx, { limit: VIEW_CALLS_MAX }).calls,
    counts: { right: total('right'), wrong: total('wrong'), open: total('open') },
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

/** El pronóstico más reciente sobre un juego de la biblioteca, si hay alguno. */
export function latestCallForGame(ctx: QueryContext, gameId: string): NotebookCall | null {
  return listCalls(ctx, { gameId, limit: 1 }).calls[0] ?? null;
}
