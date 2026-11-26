import { and, asc, eq } from 'drizzle-orm';
import {
  NOTEBOOK_SECTIONS,
  type NotebookNote,
  type NotebookSection,
  type NoteOrigin,
} from '../../../../../shared/companion';
import { notebookNotes, type NotebookNoteRow } from '../../schema';
import { liveRow } from '../common/alive';
import type { QueryContext } from '../common/context';

// El cuaderno del compañero (AFTERPLAY-2.0.md §7.4 «Compañero»). Notas cortas
// en palabras del compañero, cada una con su origen y sus fechas. Sincroniza
// (tabla U) y se escribe solo por la puerta. Validar longitudes y claves es
// cosa de quien llama (la capa de herramientas); la puerta ya rechaza una
// clave de sección u origen que no exista.

const toNote = (row: NotebookNoteRow): NotebookNote => ({
  id: row.id,
  text: row.text,
  section: row.section,
  originKind: row.originKind,
  originDetail: row.originDetail,
  originAt: row.originAt,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
  previousText: row.previousText,
  replacedAt: row.replacedAt,
  confirmedAt: row.confirmedAt,
});

const sectionOrder = (section: NotebookSection): number => NOTEBOOK_SECTIONS.indexOf(section);

/**
 * Todas las notas vivas, por sección (en el orden de `NOTEBOOK_SECTIONS`) y
 * dentro de cada una por creación (`createdAt`, y el id para desempatar). Nunca
 * por orden de inserción: dos PCs insertan en órdenes distintos.
 */
export function listNotes(ctx: QueryContext): NotebookNote[] {
  const rows = ctx.db
    .select()
    .from(notebookNotes)
    .where(liveRow.notebook_notes())
    .orderBy(asc(notebookNotes.createdAt), asc(notebookNotes.id))
    .all();
  return rows.map(toNote).sort((a, b) => sectionOrder(a.section) - sectionOrder(b.section));
}

/** Una nota viva, o null si no existe o se quitó. */
export function getNote(ctx: QueryContext, id: string): NotebookNote | null {
  const row = ctx.db
    .select()
    .from(notebookNotes)
    .where(and(eq(notebookNotes.id, id), liveRow.notebook_notes()))
    .get();
  return row ? toNote(row) : null;
}

export interface AddNoteInput {
  readonly text: string;
  readonly section: NotebookSection;
  readonly originKind: NoteOrigin;
  readonly originDetail?: string | null;
  /** Por defecto, ahora. */
  readonly originAt?: Date;
}

export function addNote(ctx: QueryContext, input: AddNoteInput): NotebookNote {
  const now = ctx.now();
  const { id } = ctx.store.create('notebook_notes', {
    text: input.text,
    section: input.section,
    originKind: input.originKind,
    // Omitir no es lo mismo que null (H-2): sin detalle, la columna no se indica.
    ...(input.originDetail ? { originDetail: input.originDetail } : {}),
    originAt: input.originAt ?? now,
    createdAt: now,
    updatedAt: now,
  });
  return getNote(ctx, id) as NotebookNote;
}

export interface RewriteNoteInput {
  readonly text: string;
  /** Opcionales: de dónde sale la corrección. Si se da, `originAt` pasa a ahora. */
  readonly originKind?: NoteOrigin;
  readonly originDetail?: string | null;
  /** Mover la nota de sección al corregirla. */
  readonly section?: NotebookSection;
}

/**
 * Reescribe una nota en su sitio y guarda UN nivel de historia: lo que decía
 * pasa a `previousText` y `replacedAt` es ahora. Todo en una escritura, para
 * que comparta reloj (§8.3). Devuelve la nota, o null si no existe o se quitó.
 * Si el texto es el mismo, no reescribe nada (ni pisa la historia).
 */
export function rewriteNote(
  ctx: QueryContext,
  id: string,
  input: RewriteNoteInput,
): NotebookNote | null {
  return ctx.store.transaction(() => {
    const current = getNote(ctx, id);
    if (!current) return null;
    if (current.text === input.text && input.section === undefined) return current;
    const now = ctx.now();
    ctx.store.patch('notebook_notes', id, {
      ...(current.text === input.text
        ? {}
        : { text: input.text, previousText: current.text, replacedAt: now, updatedAt: now }),
      ...(input.section ? { section: input.section } : {}),
      ...(input.originKind
        ? { originKind: input.originKind, originDetail: input.originDetail ?? null, originAt: now }
        : {}),
    });
    return getNote(ctx, id);
  });
}

/** «Sigue siendo verdad»: sella `confirmedAt`. Null si no existe o se quitó. */
export function confirmNote(ctx: QueryContext, id: string): NotebookNote | null {
  return ctx.store.transaction(() => {
    if (!getNote(ctx, id)) return null;
    ctx.store.patch('notebook_notes', id, { confirmedAt: ctx.now() });
    return getNote(ctx, id);
  });
}

/** Quita una nota (lápida). False si no existía o ya estaba quitada. */
export function removeNote(ctx: QueryContext, id: string): boolean {
  return ctx.store.transaction(() => {
    if (!getNote(ctx, id)) return false;
    ctx.store.remove('notebook_notes', id);
    return true;
  });
}
