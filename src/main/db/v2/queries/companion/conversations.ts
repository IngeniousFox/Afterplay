import { and, asc, desc, eq, inArray, isNotNull, max } from 'drizzle-orm';
import type {
  TalkEngine,
  TalkImage,
  TalkMessageEnding,
  TalkMessageRole,
} from '../../../../../shared/companion';
import { uuidv7 } from '../../../../../shared/sync/ids';
import {
  localTalkConversations,
  localTalkMessages,
  type TalkConversationRow,
  type TalkMessageRow,
  type TalkToolUse,
} from '../../schema';
import type { QueryContext } from '../common/context';

// Las conversaciones del compañero: LOCALES a este PC (§7.4 «Compañero»).
// Son tablas `local_*`: no tienen columnas de sync, no están en las tablas
// sincronizadas del registro y nunca se suben al hub. Se escriben directamente
// (la puerta de escritura es solo para lo que sincroniza). Lo que merezca
// cruzar de PC lo escribe el compañero en el cuaderno.
//
// Ninguna herramienta del compañero escribe aquí: lo hace el motor de la
// conversación (fase 2) al guardar cada turno.

export type TalkConversation = TalkConversationRow;

export type TalkMessage = TalkMessageRow;

export interface CreateConversationInput {
  readonly title: string;
  readonly engine: TalkEngine;
  readonly model?: string | null;
  readonly gameId?: string | null;
}

export function createConversation(
  ctx: QueryContext,
  input: CreateConversationInput,
): TalkConversation {
  const now = ctx.now();
  const row: TalkConversationRow = {
    id: uuidv7(now.getTime()),
    title: input.title,
    createdAt: now,
    lastActivityAt: now,
    gameId: input.gameId ?? null,
    engine: input.engine,
    model: input.model ?? null,
    cliSessionId: null,
    cliSessionSeen: null,
  };
  ctx.db.insert(localTalkConversations).values(row).run();
  return row;
}

/**
 * Tras un turno: con qué motor y modelo se habló por última vez y, con el
 * motor local, qué sesión del Claude Code la lleva y cuántos mensajes ha visto.
 */
export function updateConversationEngine(
  ctx: QueryContext,
  id: string,
  values: {
    readonly engine: TalkEngine;
    readonly model: string | null;
    readonly cliSession?: { readonly id: string; readonly seen: number };
  },
): void {
  ctx.db
    .update(localTalkConversations)
    .set({
      engine: values.engine,
      model: values.model,
      ...(values.cliSession
        ? { cliSessionId: values.cliSession.id, cliSessionSeen: values.cliSession.seen }
        : {}),
    })
    .where(eq(localTalkConversations.id, id))
    .run();
}

/** Cuántos mensajes tiene una conversación. */
export function countMessages(ctx: QueryContext, conversationId: string): number {
  return ctx.db
    .select({ id: localTalkMessages.id })
    .from(localTalkMessages)
    .where(eq(localTalkMessages.conversationId, conversationId))
    .all().length;
}

export interface AppendMessageInput {
  readonly role: TalkMessageRole;
  readonly text: string;
  /** Solo del asistente: herramienta y resumen corto, nunca la respuesta cruda. */
  readonly toolsUsed?: readonly TalkToolUse[];
  /** Solo del asistente: ids de las notas del cuaderno que usó. */
  readonly notesUsed?: readonly string[];
  /** Solo del asistente: si no terminó (la paró la persona o falló). */
  readonly endedAs?: TalkMessageEnding | null;
  /** Solo del jugador: las imágenes que mandó con el mensaje. */
  readonly attachments?: readonly TalkImage[];
}

/**
 * Añade un mensaje al final de la conversación (posición siguiente a la
 * mayor) y mueve su `lastActivityAt`. Null si la conversación no existe.
 */
export function appendMessage(
  ctx: QueryContext,
  conversationId: string,
  input: AppendMessageInput,
): TalkMessage | null {
  return ctx.store.transaction(() => {
    const conversation = ctx.db
      .select({ id: localTalkConversations.id })
      .from(localTalkConversations)
      .where(eq(localTalkConversations.id, conversationId))
      .get();
    if (!conversation) return null;
    const last = ctx.db
      .select({ position: max(localTalkMessages.position) })
      .from(localTalkMessages)
      .where(eq(localTalkMessages.conversationId, conversationId))
      .get();
    const now = ctx.now();
    const assistant = input.role === 'assistant';
    const row: TalkMessageRow = {
      id: uuidv7(now.getTime()),
      conversationId,
      position: (last?.position ?? -1) + 1,
      role: input.role,
      text: input.text,
      at: now,
      toolsUsed: assistant && input.toolsUsed ? [...input.toolsUsed] : null,
      notesUsed: assistant && input.notesUsed ? [...input.notesUsed] : null,
      endedAs: assistant ? (input.endedAs ?? null) : null,
      attachments: !assistant && input.attachments?.length ? [...input.attachments] : null,
    };
    ctx.db.insert(localTalkMessages).values(row).run();
    ctx.db
      .update(localTalkConversations)
      .set({ lastActivityAt: now })
      .where(eq(localTalkConversations.id, conversationId))
      .run();
    return row;
  });
}

/** Un mensaje por su id, o null. */
export function getMessage(ctx: QueryContext, messageId: string): TalkMessage | null {
  return (
    ctx.db.select().from(localTalkMessages).where(eq(localTalkMessages.id, messageId)).get() ?? null
  );
}

/**
 * Reescribe el registro de herramientas de una respuesta: al deshacer algo
 * que hizo Talk o al pulsar una propuesta, para que al reabrir la charla se
 * vea en qué quedó. No mueve `lastActivityAt`.
 */
export function updateMessageTools(
  ctx: QueryContext,
  messageId: string,
  toolsUsed: readonly TalkToolUse[],
): boolean {
  const result = ctx.db
    .update(localTalkMessages)
    .set({ toolsUsed: [...toolsUsed] })
    .where(eq(localTalkMessages.id, messageId))
    .run();
  return Number(result.changes) > 0;
}

/** Las imágenes de los mensajes de una conversación (para borrar sus ficheros). */
export function conversationImages(ctx: QueryContext, conversationId: string): TalkImage[] {
  return ctx.db
    .select({ attachments: localTalkMessages.attachments })
    .from(localTalkMessages)
    .where(eq(localTalkMessages.conversationId, conversationId))
    .all()
    .flatMap((row) => row.attachments ?? []);
}

/**
 * Lo que hicieron las respuestas de unas conversaciones (sus registros de
 * herramientas), por conversación y en el orden de la charla. Para lo que la
 * lista de charlas enseña de cada una sin abrirla (su carátula).
 */
export function conversationTools(
  ctx: QueryContext,
  conversationIds: readonly string[],
): Map<string, TalkToolUse[][]> {
  const out = new Map<string, TalkToolUse[][]>();
  const CHUNK = 200;
  for (let start = 0; start < conversationIds.length; start += CHUNK) {
    const rows = ctx.db
      .select({
        conversationId: localTalkMessages.conversationId,
        toolsUsed: localTalkMessages.toolsUsed,
      })
      .from(localTalkMessages)
      .where(
        and(
          inArray(localTalkMessages.conversationId, conversationIds.slice(start, start + CHUNK)),
          isNotNull(localTalkMessages.toolsUsed),
        ),
      )
      .orderBy(asc(localTalkMessages.conversationId), asc(localTalkMessages.position))
      .all();
    for (const row of rows) {
      const list = out.get(row.conversationId) ?? [];
      list.push(row.toolsUsed ?? []);
      out.set(row.conversationId, list);
    }
  }
  return out;
}

/** Los ficheros de imagen que nombra algún mensaje (los demás sobran). */
export function referencedImageFiles(ctx: QueryContext): Set<string> {
  return new Set(
    ctx.db
      .select({ attachments: localTalkMessages.attachments })
      .from(localTalkMessages)
      .where(isNotNull(localTalkMessages.attachments))
      .all()
      .flatMap((row) => (row.attachments ?? []).map((image) => image.fileName)),
  );
}

/** Las conversaciones, de la más reciente a la más antigua. */
export function listConversations(ctx: QueryContext, limit = 50): TalkConversation[] {
  return ctx.db
    .select()
    .from(localTalkConversations)
    .orderBy(desc(localTalkConversations.lastActivityAt), desc(localTalkConversations.id))
    .limit(limit)
    .all();
}

/** Una conversación con sus mensajes en orden, o null. */
export function getConversation(
  ctx: QueryContext,
  id: string,
): { conversation: TalkConversation; messages: TalkMessage[] } | null {
  const conversation = ctx.db
    .select()
    .from(localTalkConversations)
    .where(eq(localTalkConversations.id, id))
    .get();
  if (!conversation) return null;
  const messages = ctx.db
    .select()
    .from(localTalkMessages)
    .where(eq(localTalkMessages.conversationId, id))
    .orderBy(asc(localTalkMessages.position))
    .all();
  return { conversation, messages };
}

/** Si la conversación sigue existiendo. */
export function conversationExists(ctx: QueryContext, id: string): boolean {
  return (
    ctx.db
      .select({ id: localTalkConversations.id })
      .from(localTalkConversations)
      .where(eq(localTalkConversations.id, id))
      .get() !== undefined
  );
}

/**
 * Cambia el título (ya limpio). No toca `lastActivityAt`: renombrar no
 * reordena la lista. Null si la conversación no existe.
 */
export function renameConversation(
  ctx: QueryContext,
  id: string,
  title: string,
): TalkConversation | null {
  return ctx.store.transaction(() => {
    const result = ctx.db
      .update(localTalkConversations)
      .set({ title })
      .where(eq(localTalkConversations.id, id))
      .run();
    if (Number(result.changes) === 0) return null;
    return (
      ctx.db.select().from(localTalkConversations).where(eq(localTalkConversations.id, id)).get() ??
      null
    );
  });
}

/**
 * Borra una conversación y sus mensajes de este PC, en una transacción (es
 * local: no hay lápida). Las notas y los pronósticos del cuaderno no se tocan:
 * lo aprendido se queda, y ninguno guarda el id de la conversación.
 */
export function deleteConversation(ctx: QueryContext, id: string): boolean {
  return ctx.store.transaction(() => {
    ctx.db.delete(localTalkMessages).where(eq(localTalkMessages.conversationId, id)).run();
    const result = ctx.db
      .delete(localTalkConversations)
      .where(eq(localTalkConversations.id, id))
      .run();
    return Number(result.changes) > 0;
  });
}
