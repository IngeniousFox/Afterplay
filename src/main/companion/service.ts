import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  effectiveTalkEngine,
  talkCoverOf,
  TALK_IMAGES_PER_REQUEST,
  TALK_MESSAGE_MAX,
  TALK_TITLE_MAX,
  type LocalClaudeState,
  type TalkEngine,
  type StartTurnRequest,
  type StartTurnResult,
  type TalkAction,
  type TalkActionResult,
  type TalkAddImageResult,
  type TalkImage,
  type TalkImageView,
  type TalkToolRecord,
  type TalkConversationDetail,
  type TalkConversationSummary,
  type TalkEvent,
  type TalkMessageEnding,
  type TalkRefusal,
  type TalkSearchResult,
  type TalkSettings,
  type TalkStarter,
  type TalkStatus,
} from '../../shared/companion';
import type { QueryContext } from '../db/v2/queries/common/context';
import {
  appendMessage,
  conversationExists,
  conversationImages,
  conversationTools,
  countMessages,
  createConversation,
  deleteConversation,
  getConversation,
  getMessage,
  referencedImageFiles,
  listConversations,
  renameConversation,
  searchConversations,
  updateConversationEngine,
  updateMessageTools,
  type TalkConversation,
} from '../db/v2/queries/companion';
import { undoAcceptedStatus, undoAction, undoBlocked } from './tools/hands';
import {
  deleteImages,
  imagePath,
  readImageBase64,
  saveImage,
  sweepOrphanImages,
  type ImageRejection,
} from './talkImages';
import { getGameById } from '../db/v2/queries/library';
import { talkStarters } from './starters';
import { dayKey, eveningKey } from './tools/shape';
import { playerSnapshot } from './snapshot';
import { TurnCancelled, TurnError, type CompanionEngine, type EngineEvent } from './engine/types';
import type { TurnContext } from './engine/systemPrompt';
import { describeError } from '../lib/safeLog';

type TurnFollowUp = NonNullable<TurnContext['followUps']>[number];

// EL SERVICIO DE CONVERSACIONES (§15.10): la única puerta entre la interfaz y
// los dos motores. Guarda los mensajes en las tablas locales, reparte los
// eventos, permite un solo turno a la vez por conversación y cancela. Con Talk
// apagado no hace NADA: rechaza todo y mata lo que estuviera en marcha.

export interface TalkServiceOptions {
  readonly ctx: () => QueryContext;
  readonly settings: () => TalkSettings;
  readonly engines: {
    readonly 'api-key': CompanionEngine;
    readonly 'local-claude': CompanionEngine;
  };
  readonly emit: (event: TalkEvent) => void;
  readonly apiKeyPresent: () => boolean;
  readonly localClaude: (fresh: boolean) => Promise<LocalClaudeState>;
  /**
   * Antes de cada turno (§15.10.4): aplica la regla de lo jugado y devuelve
   * los fallos de los que aún no se habló, para el contexto del turno.
   */
  readonly prepareTurn?: () => readonly (TurnFollowUp & { readonly id: string })[];
  /** Esos fallos ya estuvieron en un turno: no se vuelven a preguntar. */
  readonly followedUp?: (ids: readonly string[]) => void;
  /** Al apagar Talk o salir: parar el conector local. */
  readonly stopConnector?: () => Promise<void>;
  /**
   * Dónde viven las imágenes de Talk en este PC y cómo se pintan (la app:
   * `<perfil>/talk-images` y `afterplay-image:`). Sin la opción, una carpeta
   * temporal (tests).
   */
  readonly images?: { readonly dir: () => string; readonly src: (path: string) => string };
}

const IMAGE_REFUSALS: Record<ImageRejection, string> = {
  not_image: 'That is not a picture Talk can show to Claude (PNG, JPEG, WebP or GIF).',
  too_large: 'That picture is too large to send, even made smaller.',
  too_many_pixels: 'That picture is larger than Claude can look at.',
};

const TALK_OFF: TalkRefusal = {
  ok: false,
  reason: 'talk_off',
  message: 'Talk is turned off on this PC.',
};

const ACTIONS_OFF: TalkActionResult = { ok: false, reason: 'talk_off', message: TALK_OFF.message };

const TITLE_MAX = TALK_TITLE_MAX;

/** Una línea, sin espacios de sobra y como mucho `TITLE_MAX` (cortada en palabra, con «…»). */
function oneLineTitle(text: string): string {
  const line = text.replace(/\s+/g, ' ').trim();
  if (line.length <= TITLE_MAX) return line;
  // Sin partir un emoji (par sustituto) por la mitad.
  const cut = line.slice(0, TITLE_MAX - 1).replace(/[\uD800-\uDBFF]$/, '');
  const space = cut.lastIndexOf(' ');
  return `${(space > TITLE_MAX / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** El título de una conversación: su primer mensaje, en una línea y corto. Sin modelo. */
export function titleFrom(text: string): string {
  return oneLineTitle(text) || 'New talk';
}

/** El título que pone la persona: la misma limpieza; vacío = null (se rechaza). */
export function cleanTitle(text: string): string | null {
  return oneLineTitle(text) || null;
}

/** Lo hecho que ya no se puede deshacer, con su porqué (al leer la charla). */
function withUndoState(ctx: QueryContext, tools: TalkToolRecord[] | null): TalkToolRecord[] | null {
  if (!tools?.some((tool) => tool.action?.state === 'done')) return tools;
  return tools.map((tool) =>
    tool.action?.state === 'done'
      ? { ...tool, action: { ...tool.action, undoBlocked: undoBlocked(ctx, tool.action) } }
      : tool,
  );
}

const blocked = (message: string): TalkActionResult => ({ ok: false, reason: 'blocked', message });

/**
 * Cambia una acción guardada con una respuesta: `change` hace lo que toque y
 * devuelve la acción en su estado nuevo (o un rechazo). Se guarda en el
 * registro de la respuesta, así al reabrir la charla se ve igual.
 */
function changeAction(
  ctx: QueryContext,
  messageId: string,
  index: number,
  change: (action: TalkAction) => TalkAction | TalkActionResult,
): TalkActionResult {
  const message = getMessage(ctx, messageId);
  const tools = message?.toolsUsed ?? null;
  const action = tools?.[index]?.action;
  if (!message || !tools || !action) {
    return { ok: false, reason: 'not_found', message: 'That is no longer in this talk.' };
  }
  return ctx.store.transaction(() => {
    const next = change(action);
    if ('ok' in next) return next;
    const clean: TalkAction = { ...next };
    delete clean.undoBlocked;
    const updated = tools.map((tool, at) => (at === index ? { ...tool, action: clean } : tool));
    updateMessageTools(ctx, messageId, updated);
    return { ok: true, action: clean };
  });
}

interface Running {
  readonly turnId: string;
  readonly controller: AbortController;
  readonly done: Promise<void>;
}

export interface TalkService {
  status(fresh?: boolean): Promise<TalkStatus>;
  listConversations(limit?: number): TalkConversationSummary[] | TalkRefusal;
  getConversation(id: string): TalkConversationDetail | null | TalkRefusal;
  /** Título o mensajes; sin mayúsculas ni tildes; todas las palabras. Vacío = []. */
  searchConversations(query: string): TalkSearchResult[] | TalkRefusal;
  /** Null si no existe; rechazo `empty` si el título queda vacío. No reordena. */
  renameConversation(id: string, title: string): TalkConversationSummary | null | TalkRefusal;
  /** Cancela su turno si lo hay y la borra con sus mensajes. Notas y pronósticos se quedan. */
  deleteConversation(id: string): boolean | TalkRefusal;
  /** De qué hablar en una conversación vacía: solo la biblioteca de este PC. */
  starters(): TalkStarter[] | TalkRefusal;
  startTurn(request: StartTurnRequest): StartTurnResult;
  /** Guarda una imagen pendiente (aún sin mensaje): para mandarla con el siguiente. */
  addImage(bytes: Uint8Array): TalkAddImageResult;
  /** Quita una pendiente (su fichero también). */
  discardImage(id: string): boolean;
  /** Borra los ficheros que no son de ningún mensaje (adjuntos olvidados). */
  sweepImages(now?: number): number;
  /** Deshace lo que hizo Talk (la acción `index` del registro de esa respuesta). */
  undoAction(messageId: string, index: number): TalkActionResult;
  /** La persona pulsó una propuesta de estado (aceptada: ya aplicada, con lo que creó). */
  settleProposal(
    messageId: string,
    index: number,
    settle: {
      outcome: 'accepted' | 'declined';
      created?: { eventIds: string[]; iterationId: string | null };
    },
  ): TalkActionResult;
  cancel(conversationId: string): boolean;
  /** Talk se apagó o la app se cierra: cancela todo y para el conector. */
  shutdown(): Promise<void>;
  /** Espera a que termine el turno en marcha de una conversación (tests). */
  idle(conversationId: string): Promise<void>;
}

export function createTalkService(options: TalkServiceOptions): TalkService {
  const running = new Map<string, Running>();

  // Lo que la lista enseña de cada charla. Su carátula sale de lo que hicieron
  // sus respuestas: se lee de una vez para todas las que se piden.
  const summaries = (conversations: readonly TalkConversation[]): TalkConversationSummary[] => {
    const tools = conversationTools(
      options.ctx(),
      conversations.filter((conversation) => !conversation.gameId).map(({ id }) => id),
    );
    return conversations.map((conversation) => ({
      id: conversation.id,
      title: conversation.title,
      createdAt: conversation.createdAt,
      lastActivityAt: conversation.lastActivityAt,
      gameId: conversation.gameId,
      cover: talkCoverOf(
        conversation.gameId ? { id: conversation.gameId, title: conversation.title } : null,
        tools.get(conversation.id) ?? [],
      ),
      engine: conversation.engine,
      model: conversation.model,
      running: running.has(conversation.id),
    }));
  };
  const summary = (conversation: TalkConversation): TalkConversationSummary =>
    summaries([conversation])[0] as TalkConversationSummary;

  const enabled = (): boolean => options.settings().enabled;

  // Lo último que se supo del Claude Code de este PC (Settings y Talk lo miran
  // al abrirse): con ello, el motor que contesta sin esperar a otra mirada.
  let lastLocalClaude: LocalClaudeState | null = null;
  const engineInUseNow = (settings: TalkSettings): TalkEngine =>
    effectiveTalkEngine(settings.engine, options.apiKeyPresent(), lastLocalClaude);

  // Las imágenes: su carpeta, cómo se pintan y las pendientes (aún sin mensaje).
  // Sin la opción (tests que no usan imágenes), una carpeta fija del temporal.
  const imagesDir = (): string => options.images?.dir() ?? join(tmpdir(), 'afterplay-talk-images');
  const imageView = (image: TalkImage): TalkImageView => {
    const path = imagePath(imagesDir(), image) ?? '';
    const view = { ...image, src: options.images?.src(path) ?? path };
    return path !== '' && existsSync(path) ? view : { ...view, missing: true };
  };
  const pending = new Map<string, TalkImage>();

  const runTurn = async (
    conversation: TalkConversation,
    turnId: string,
    text: string,
    controller: AbortController,
    images: readonly TalkImage[] = [],
    retryOf: string | null = null,
  ): Promise<void> => {
    const ctx = options.ctx();
    const settings = options.settings();
    // REC-H12: contesta el motor que puede (el elegido, o el otro si el elegido
    // no está y el otro sí), el mismo que dice Settings.
    // Sin esperar: el turno arranca en el acto (borrar o cancelar justo
    // después tiene que encontrar el motor ya en marcha). Lo último sabido del
    // Claude Code de este PC basta: Talk y Settings lo miran al abrirse.
    const engine = options.engines[engineInUseNow(settings)];
    // Lo que el motor hizo en este turno, tal como lo fue contando: si el turno
    // se para o falla después de una herramienta, lo hecho se queda (el Plan ya
    // cambió) y su tarjeta con «Undo» también (TLK-H7).
    const seenTools: TalkToolRecord[] = [];
    const seenNotes = new Set<string>();
    const send = (event: EngineEvent): void => {
      if (event.type === 'tool') {
        seenTools.push({
          tool: event.tool,
          summary: event.summary,
          ...(event.games ? { games: event.games } : {}),
          ...(event.outside ? { outside: event.outside } : {}),
          ...(event.shown ? { shown: event.shown } : {}),
          ...(event.action ? { action: event.action } : {}),
        });
      } else if (event.type === 'note') {
        seenNotes.add(event.noteId);
        const last = seenTools.at(-1);
        if (last && !last.ref) last.ref = { kind: 'note', id: event.noteId, action: event.kind };
      } else if (event.type === 'call') {
        const last = seenTools.at(-1);
        if (last) last.ref = { kind: 'call', id: event.callId, action: event.kind };
      }
      if (controller.signal.aborted && event.type === 'text') return;
      options.emit({ ...event, conversationId: conversation.id, turnId } as TalkEvent);
    };
    const detail = getConversation(ctx, conversation.id);
    // «Try again» de una pregunta que se quedó sin respuesta: la misma pregunta
    // guardada vuelve a ir al motor; no se guarda otra vez (TLK-H6).
    const history = detail
      ? retryOf
        ? detail.messages.filter((message) => message.id !== retryOf)
        : detail.messages
      : [];
    if (!retryOf) appendMessage(ctx, conversation.id, { role: 'user', text, attachments: images });
    const game = conversation.gameId ? getGameById(ctx, conversation.gameId) : null;
    const followUps = options.prepareTurn?.() ?? [];
    send({ type: 'started', engine: engine.kind });

    const saveAssistant = (
      reply: string,
      toolsUsed: Parameters<typeof appendMessage>[2]['toolsUsed'],
      notesUsed: readonly string[],
      endedAs: TalkMessageEnding | null = null,
    ): string | null => {
      if (reply.trim() === '' && (toolsUsed?.length ?? 0) === 0) return null;
      return (
        appendMessage(ctx, conversation.id, {
          role: 'assistant',
          text: reply,
          toolsUsed,
          notesUsed,
          endedAs,
        })?.id ?? null
      );
    };

    try {
      const output = await engine.runTurn({
        conversation,
        history,
        userText: text,
        game: game ? { id: game.id, title: game.title } : null,
        today: dayKey(ctx.now()),
        playDay: eveningKey(ctx.now()),
        followUps,
        snapshot: history.length === 0 ? playerSnapshot(ctx) : null,
        webSearch: settings.webSearch,
        actions: settings.actions,
        images,
        loadImage: (image) => readImageBase64(imagesDir(), image),
        signal: controller.signal,
        emit: send,
      });
      // La conversación pudo borrarse mientras el motor contestaba: entonces
      // no se escribe nada (ni mensaje ni motor) y los fallos siguen sin
      // hablarse. `appendMessage` ya no crearía filas huérfanas, pero así queda dicho.
      if (!conversationExists(ctx, conversation.id)) {
        send({ type: 'done', messageId: '', usage: output.usage });
        return;
      }
      const messageId = saveAssistant(output.text, output.toolsUsed, output.notesUsed);
      updateConversationEngine(ctx, conversation.id, {
        engine: engine.kind,
        model: output.model,
        ...(output.cliSessionId
          ? { cliSession: { id: output.cliSessionId, seen: countMessages(ctx, conversation.id) } }
          : {}),
      });
      if (followUps.length > 0) options.followedUp?.(followUps.map((call) => call.id));
      send({ type: 'done', messageId: messageId ?? '', usage: output.usage });
    } catch (error) {
      // La conversación pudo borrarse mientras tanto: nada que guardar.
      const alive = conversationExists(ctx, conversation.id);
      if (error instanceof TurnCancelled) {
        const messageId = alive
          ? saveAssistant(error.partialText, seenTools, [...seenNotes], 'stopped')
          : null;
        send({ type: 'cancelled', messageId });
        return;
      }
      const failure =
        error instanceof TurnError
          ? error
          : new TurnError('engine_failed', 'The talk failed unexpectedly.');
      if (!(error instanceof TurnError))
        console.warn('[companion] el turno falló:', describeError(error));
      if (alive) saveAssistant(failure.partialText, seenTools, [...seenNotes], 'failed');
      send({ type: 'error', reason: failure.reason, message: failure.message });
    }
  };

  return {
    async status(fresh = false) {
      const settings = options.settings();
      const apiKeyPresent = options.apiKeyPresent();
      // Con Talk apagado no se lanza ni `claude --version`.
      const localClaude = settings.enabled ? await options.localClaude(fresh) : null;
      if (localClaude) lastLocalClaude = localClaude;
      return {
        enabled: settings.enabled,
        engine: settings.engine,
        engineInUse: effectiveTalkEngine(settings.engine, apiKeyPresent, localClaude),
        apiModel: settings.apiModel,
        localModel: settings.localModel,
        apiKeyPresent,
        localClaude,
      };
    },

    listConversations(limit = 50) {
      if (!enabled()) return TALK_OFF;
      return summaries(listConversations(options.ctx(), limit));
    },

    getConversation(id) {
      if (!enabled()) return TALK_OFF;
      const found = getConversation(options.ctx(), id);
      if (!found) return null;
      return {
        conversation: summary(found.conversation),
        messages: found.messages.map((m) => ({
          id: m.id,
          position: m.position,
          role: m.role,
          text: m.text,
          at: m.at,
          toolsUsed: withUndoState(options.ctx(), m.toolsUsed),
          notesUsed: m.notesUsed,
          endedAs: m.endedAs,
          attachments: m.attachments?.length ? m.attachments.map(imageView) : null,
        })),
      };
    },

    searchConversations(query) {
      if (!enabled()) return TALK_OFF;
      return searchConversations(options.ctx(), query).map((hit) => ({
        conversation: summary(hit.conversation),
        matchIn: hit.matchIn,
        messageId: hit.messageId,
        snippet: hit.snippet,
        snippetRanges: hit.snippetRanges,
        titleRanges: hit.titleRanges,
        messageMatches: hit.messageMatches,
      }));
    },

    renameConversation(id, title) {
      if (!enabled()) return TALK_OFF;
      const clean = cleanTitle(title);
      if (clean === null) return { ok: false, reason: 'empty', message: 'A talk needs a title.' };
      const renamed = renameConversation(options.ctx(), id, clean);
      return renamed ? summary(renamed) : null;
    },

    deleteConversation(id) {
      if (!enabled()) return TALK_OFF;
      // Primero se corta el turno en marcha; las filas se borran ya, sin
      // esperarle: lo que acabe después no encuentra la conversación y no
      // escribe nada (ver `runTurn` y `appendMessage`). Del Claude Code local
      // solo se olvida el id de su sesión: sus ficheros no son nuestros.
      running.get(id)?.controller.abort();
      // Sus imágenes, del disco también (son de este PC y de esta charla).
      const images = conversationImages(options.ctx(), id);
      const deleted = deleteConversation(options.ctx(), id);
      if (deleted && images.length > 0) deleteImages(imagesDir(), images);
      return deleted;
    },

    addImage(bytes) {
      if (!enabled()) return { ok: false, reason: 'talk_off', message: TALK_OFF.message };
      const saved = saveImage(imagesDir(), bytes);
      if (typeof saved === 'string') {
        return { ok: false, reason: saved, message: IMAGE_REFUSALS[saved] };
      }
      pending.set(saved.id, saved);
      return { ok: true, image: imageView(saved) };
    },

    discardImage(id) {
      const image = pending.get(id);
      if (!image) return false;
      pending.delete(id);
      deleteImages(imagesDir(), [image]);
      return true;
    },

    sweepImages(now = Date.now()) {
      const keep = referencedImageFiles(options.ctx());
      for (const image of pending.values()) keep.add(image.fileName);
      return sweepOrphanImages(imagesDir(), keep, now);
    },

    starters() {
      if (!enabled()) return TALK_OFF;
      return talkStarters(options.ctx());
    },

    startTurn(request) {
      if (!enabled()) return TALK_OFF;
      const text = request.text.trim();
      // Las pendientes que van con el mensaje: todas o ninguna.
      const imageIds = request.imageIds ?? [];
      const images = imageIds.map((imageId) => pending.get(imageId));
      if (images.some((image) => image === undefined)) {
        return {
          ok: false,
          reason: 'image_missing',
          message: 'A picture is no longer there. Add it again.',
        };
      }
      const attached = images as TalkImage[];
      if (text === '' && attached.length === 0) {
        return { ok: false, reason: 'empty', message: 'Say something first.' };
      }
      if (text.length > TALK_MESSAGE_MAX) {
        return { ok: false, reason: 'too_long', message: 'That message is too long.' };
      }
      const ctx = options.ctx();
      let conversation: TalkConversation;
      let retryOf: string | null = null;
      let turnImages = attached;
      if (request.conversationId) {
        const found = getConversation(ctx, request.conversationId);
        if (!found)
          return { ok: false, reason: 'not_found', message: 'That talk no longer exists.' };
        if (running.has(found.conversation.id)) {
          return { ok: false, reason: 'busy', message: 'Wait for the answer before saying more.' };
        }
        // El tope de la API cuenta las imágenes de toda la petición, historial incluido.
        const before = found.messages.reduce((sum, m) => sum + (m.attachments?.length ?? 0), 0);
        if (before + attached.length > TALK_IMAGES_PER_REQUEST) {
          return {
            ok: false,
            reason: 'too_many_images',
            message: `This talk already has ${before} pictures, and Claude takes at most ${TALK_IMAGES_PER_REQUEST} in one message, history included. Start a new talk to show more.`,
          };
        }
        conversation = found.conversation;
        // «Try again»: si la última es esa misma pregunta, sin respuesta, se
        // vuelve a contestar esa (con sus imágenes) en vez de guardarla otra vez.
        const lastMessage = found.messages.at(-1);
        if (
          request.retry === true &&
          attached.length === 0 &&
          lastMessage?.role === 'user' &&
          lastMessage.text.trim() === text
        ) {
          retryOf = lastMessage.id;
          turnImages = lastMessage.attachments ?? [];
        }
      } else {
        const settings = options.settings();
        const gameId = request.gameId && getGameById(ctx, request.gameId) ? request.gameId : null;
        const inUse = engineInUseNow(settings);
        conversation = createConversation(ctx, {
          title: text === '' ? 'A picture' : titleFrom(text),
          engine: inUse,
          model: inUse === 'api-key' ? settings.apiModel : null,
          gameId,
        });
      }
      const turnId = randomUUID();
      const controller = new AbortController();
      for (const image of attached) pending.delete(image.id);
      const done = runTurn(conversation, turnId, text, controller, turnImages, retryOf)
        .catch((error: unknown) => {
          // Solo llega aquí un fallo de la base al guardar: el turno se da por perdido.
          console.warn('[companion] no se pudo guardar el turno:', describeError(error));
          options.emit({
            type: 'error',
            conversationId: conversation.id,
            turnId,
            reason: 'engine_failed',
            message: 'The talk could not be saved.',
          });
        })
        .finally(() => {
          if (running.get(conversation.id)?.turnId === turnId) running.delete(conversation.id);
        });
      running.set(conversation.id, { turnId, controller, done });
      return { ok: true, conversationId: conversation.id, turnId };
    },

    undoAction(messageId, index) {
      if (!enabled()) return ACTIONS_OFF;
      const ctx = options.ctx();
      return changeAction(ctx, messageId, index, (action) => {
        if (action.kind === 'status') {
          if (action.state !== 'accepted') return blocked('Only an accepted change can be undone.');
          const undone = undoAcceptedStatus(ctx, action);
          return undone.ok ? { ...action, state: 'undone' } : blocked(undone.reason);
        }
        const undone = undoAction(ctx, action);
        return undone.ok ? { ...action, state: 'undone' } : blocked(undone.reason);
      });
    },

    settleProposal(messageId, index, settle) {
      if (!enabled()) return ACTIONS_OFF;
      const ctx = options.ctx();
      return changeAction(ctx, messageId, index, (action) => {
        if (action.kind !== 'status' || action.state !== 'proposed') {
          return blocked('That proposal is already settled.');
        }
        if (settle.outcome === 'declined') return { ...action, state: 'declined' };
        return {
          ...action,
          state: 'accepted',
          created: settle.created ?? { eventIds: [], iterationId: null },
        };
      });
    },

    cancel(conversationId) {
      const turn = running.get(conversationId);
      if (!turn) return false;
      turn.controller.abort();
      return true;
    },

    async shutdown() {
      const turns = [...running.values()];
      for (const turn of turns) turn.controller.abort();
      await Promise.allSettled(turns.map((turn) => turn.done));
      await options.stopConnector?.();
    },

    async idle(conversationId) {
      await running.get(conversationId)?.done;
    },
  };
}
