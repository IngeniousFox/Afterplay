import Anthropic from '@anthropic-ai/sdk';
import { anthropicKeyFetch } from '../../config/anthropicKeyFetch';
import type { TalkApiModel, TalkImage, TalkUsage } from '../../../shared/companion';
import type { NotebookNote } from '../../../shared/companion';
import type { QueryContext } from '../../db/v2/queries/common/context';
import { listNotes } from '../../db/v2/queries/companion';
import { getCompanionTool, listCompanionTools, runCompanionTool } from '../tools/registry';
import { TurnRecorder } from './recorder';
import { dropNulls, toStrictSchema } from './strictSchema';
import {
  MISSING_PICTURE_NOTE,
  NO_ANSWER_NOTE,
  companionSystemPrompt,
  doneInAfterplayNote,
  turnContext,
} from './systemPrompt';
import {
  TurnCancelled,
  TurnError,
  type CompanionEngine,
  type TurnInput,
  type TurnOutput,
} from './types';

// EL MOTOR DE LA CLAVE DE API (§15.10): la clave de Anthropic que ya guarda la
// app (la misma que usan recaps, curiosidades y Player DNA), el SDK oficial,
// streaming y las herramientas del registro como herramientas de cliente.
//
// Bucle manual y no el «tool runner» del SDK: el runner es beta, y aquí cada
// herramienta tiene que contarse (evento y registro compacto) en el momento,
// el turno se puede cancelar a mitad y nunca se ejecuta una herramienta de una
// respuesta cortada. Las llamadas en paralelo de una respuesta se ejecutan y
// sus resultados vuelven JUNTOS en un solo mensaje.
//
// Pensamiento y esfuerzo (reglas de la API a 2026-11 para estos tres modelos):
// ninguno admite presupuesto de pensamiento ni `disabled`; se manda
// `thinking: {type: 'adaptive'}` (equivale a omitirlo) y el esfuerzo va en
// `output_config.effort`. Opus 5.5 tiene `medium` por defecto (se fija igual);
// Sonnet 5.5 lo tiene en `high` y aquí basta `medium` para conversar; Fable
// 5.2 empieza en `high`. Ninguno admite `tool_choice` forzado: va `auto`.
//
// Caché del prefijo estable: herramientas (con `cache_control` en la última),
// system prompt fijo y el cuaderno, cada uno con su marca. Lo que cambia de un
// turno a otro (fecha, juego) va en el mensaje del jugador, después.
//
// El historial sale de las tablas locales: solo texto de los turnos anteriores
// (sin bloques de pensamiento ni herramientas, que no se guardan). Quitar todo
// el pensamiento de turnos anteriores es una edición admitida por la regla de
// «preserved thinking»; dentro de un turno, la respuesta del modelo se devuelve
// entera, con sus bloques de pensamiento, como pide la API.
//
// La web (ajuste de Talk, de serie encendido): buscar y abrir páginas son
// herramientas de SERVIDOR (`WEB_TOOLS`): las ejecuta la API dentro de la
// misma respuesta, que trae la llamada (`server_tool_use`) y su resultado
// (`web_search_tool_result` / `web_fetch_tool_result`, un fallo como objeto de
// error, no como excepción). Se cuentan al completarse cada bloque
// (`onBlock`) y se repasan con la respuesta entera. Un turno largo de la API
// puede parar con `pause_turn`: se devuelve la respuesta tal cual y sigue. El
// único tope es API_MAX_STEPS, que cuenta también esas vueltas.

export const API_EFFORT: Record<TalkApiModel, 'medium' | 'high'> = {
  'claude-opus-5-5': 'medium',
  'claude-sonnet-5-5': 'medium',
  'claude-fable-5-2': 'high',
};

/** Tope por respuesta. Streaming: no hay riesgo de timeout HTTP. */
export const API_MAX_TOKENS = 64_000;
/**
 * Tope de idas y vueltas con herramientas en un turno: un freno para bucles,
 * no un límite del producto (el mismo que LOCAL_MAX_TURNS del motor local).
 */
export const API_MAX_STEPS = 40;
/** Cuántos mensajes anteriores se mandan como historial. */
export const API_HISTORY_LIMIT = 60;

/** Lo mínimo del cliente que se usa: los tests pasan un doble sin red. */
export type StreamMessage = (
  params: Anthropic.MessageCreateParamsNonStreaming,
  options: {
    signal: AbortSignal;
    onText: (delta: string) => void;
    /** Cada bloque en cuanto se completa (la búsqueda en la web se cuenta al empezar). */
    onBlock?: (block: Anthropic.ContentBlock) => void;
  },
) => Promise<Anthropic.Message>;

let cachedClient: { apiKey: string; client: Anthropic } | null = null;

export const sdkStreamFor =
  (apiKey: string): StreamMessage =>
  async (params, { signal, onText, onBlock }) => {
    if (cachedClient?.apiKey !== apiKey) {
      cachedClient = { apiKey, client: new Anthropic({ apiKey, fetch: anthropicKeyFetch }) };
    }
    const stream = cachedClient.client.messages.stream(params, { signal });
    stream.on('text', (delta) => onText(delta));
    if (onBlock) stream.on('contentBlock', (block) => onBlock(block));
    return stream.finalMessage();
  };

/**
 * La búsqueda en la web y abrir páginas de Anthropic, herramientas de
 * servidor (las ejecuta la API, no la app). Forma leída en la skill
 * `claude-api` (tabla «Server Tools» y `shared/tool-use-concepts.md`),
 * comprobada contra los tipos del SDK instalado (`WebSearchTool20260209` y
 * `WebFetchTool20260209` en `resources/messages/messages.d.ts`) y la página
 * «Web search tool» de platform.claude.com: `type: 'web_search_20260209'` /
 * `'web_fetch_20260209'`, `name: 'web_search'` / `'web_fetch'`. Esas
 * variantes (con filtrado dinámico) las admiten los tres modelos de Talk; no
 * se declara a la vez la ejecución de código. Abrir solo abre direcciones que
 * ya están en la conversación (las de una búsqueda o las que escribe el
 * jugador). Sin `max_uses`: el tope del turno es API_MAX_STEPS, como para
 * todo lo demás. Sin dominios ni ubicación: nada del jugador viaja en la
 * definición.
 */
export const WEB_TOOLS: Anthropic.ToolUnion[] = [
  { type: 'web_search_20260209', name: 'web_search' },
  { type: 'web_fetch_20260209', name: 'web_fetch' },
];

const EPHEMERAL = { type: 'ephemeral' } as const;

/** El cuaderno como texto, para el prefijo cacheado. */
export function notebookBlock(notes: readonly NotebookNote[]): string {
  if (notes.length === 0) {
    return 'Your notebook about this player is empty so far. There is no need to call list_notes this turn.';
  }
  const lines = notes.map((note) => {
    const before = note.previousText ? ` (before: ${note.previousText})` : '';
    return `- [${note.section}] ${note.text}${before} (id ${note.id}, from ${note.originKind})`;
  });
  return `Your notebook about this player, as it is now (there is no need to call list_notes this turn):\n${lines.join('\n')}`;
}

/**
 * Las herramientas en la forma de la API: las de Afterplay, estrictas, y con
 * el ajuste encendido las de la web al final. Mismo ajuste, misma lista, byte
 * a byte (el prefijo cacheado). La marca de caché, en la última.
 */
export function apiTools(webSearch: boolean, actions = true): Anthropic.ToolUnion[] {
  const tools: Anthropic.ToolUnion[] = listCompanionTools({ actions }).map((tool) => ({
    name: tool.name,
    description: tool.description,
    input_schema: toStrictSchema(tool.inputSchema) as Anthropic.Tool.InputSchema,
    ...(getCompanionTool(tool.name)?.strict === false ? {} : { strict: true }),
  }));
  if (webSearch) tools.push(...WEB_TOOLS.map((tool) => ({ ...tool })));
  const last = tools.length - 1;
  tools[last] = { ...tools[last]!, cache_control: EPHEMERAL };
  return tools;
}

/** Las páginas citadas en el texto de una respuesta (citas de la búsqueda en la web). */
export function citedPages(
  content: readonly Anthropic.ContentBlock[],
): { title: unknown; url: unknown }[] {
  const pages: { title: unknown; url: unknown }[] = [];
  for (const block of content) {
    if (block.type !== 'text' || !block.citations) continue;
    for (const citation of block.citations) {
      if (citation.type === 'web_search_result_location') {
        pages.push({ title: citation.title, url: citation.url });
      }
    }
  }
  return pages;
}

/**
 * Cuenta lo que hace en la web un bloque: la llamada (empieza) o su
 * resultado. Un fallo no es una excepción: llega como un resultado cuyo
 * `content` es un objeto de error (`web_search_tool_result_error` /
 * `web_fetch_tool_result_error`) en vez de la lista de resultados o la página.
 */
export function recordWebBlock(recorder: TurnRecorder, block: Anthropic.ContentBlock): void {
  if (block.type === 'server_tool_use') {
    if (block.name === 'web_search' || block.name === 'web_fetch') {
      recorder.startWeb(block.name, block.id, block.input);
    }
  } else if (block.type === 'web_search_tool_result') {
    const content = block.content;
    if (Array.isArray(content)) {
      recorder.finishWeb(
        'web_search',
        block.tool_use_id,
        true,
        content.map((result) => ({ title: result.title, url: result.url })),
      );
    } else {
      recorder.finishWeb('web_search', block.tool_use_id, false, []);
    }
  } else if (block.type === 'web_fetch_tool_result') {
    const content = block.content;
    if (content.type === 'web_fetch_result') {
      recorder.finishWeb('web_fetch', block.tool_use_id, true, [
        { title: content.content.title, url: content.url },
      ]);
    } else {
      recorder.finishWeb('web_fetch', block.tool_use_id, false, []);
    }
  }
}

/** Códigos de Node y de undici de una conexión que se cae o no llega. */
const NETWORK_CODES = new Set([
  'ECONNRESET',
  'ECONNREFUSED',
  'ECONNABORTED',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EAI_AGAIN',
  'ENETUNREACH',
  'ENETDOWN',
  'EHOSTUNREACH',
  'EPIPE',
  'UND_ERR_SOCKET',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT',
  'UND_ERR_CLOSED',
]);

/**
 * La red se cayó A MITAD de la respuesta (TLK-H11): el SDK ya no lo envuelve
 * en `APIConnectionError`, llega el fallo crudo de la lectura del cuerpo
 * («terminated», un socket cerrado, ECONNRESET…), a veces en su `cause`. Se
 * mira la cadena entera, por código y por las palabras de undici.
 */
export function isNetworkFailure(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current; depth++) {
    if (current instanceof Anthropic.APIConnectionError) return true;
    if (typeof current !== 'object') return false;
    const { code, message, name } = current as {
      code?: unknown;
      message?: unknown;
      name?: unknown;
    };
    if (typeof code === 'string' && NETWORK_CODES.has(code)) return true;
    if (name === 'SocketError' || name === 'ConnectTimeoutError') return true;
    if (
      typeof message === 'string' &&
      /^(terminated|fetch failed|other side closed|socket hang up|network error)$/i.test(
        message.trim(),
      )
    ) {
      return true;
    }
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

/** Por qué falló una petición, sin el texto de la API (que puede llevar datos). */
export function reasonOf(error: unknown): TurnError {
  if (
    error instanceof Anthropic.AuthenticationError ||
    error instanceof Anthropic.PermissionDeniedError
  ) {
    return new TurnError('bad_key', 'The Anthropic API key was rejected.');
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new TurnError(
      'rate_limited',
      'The Anthropic API is rate limiting this key. Try again in a moment.',
    );
  }
  if (error instanceof Anthropic.APIConnectionError || isNetworkFailure(error)) {
    return new TurnError('network', 'Could not reach the Anthropic API.');
  }
  if (error instanceof Anthropic.APIError && error.status !== undefined) {
    if (error.status === 529 || error.status >= 500) {
      return new TurnError(
        'overloaded',
        'The Anthropic API is busy right now. Try again in a moment.',
      );
    }
    if (error.status === 413) return new TurnError('too_long', 'This talk is too long to send.');
    return new TurnError('rejected', `The Anthropic API rejected the request (${error.status}).`);
  }
  return new TurnError('engine_failed', 'The talk failed unexpectedly.');
}

const addUsage = (total: TalkUsage, usage: Anthropic.Usage): void => {
  total.inputTokens += usage.input_tokens;
  total.outputTokens += usage.output_tokens;
  total.cacheReadTokens += usage.cache_read_input_tokens ?? 0;
  total.cacheWriteTokens += usage.cache_creation_input_tokens ?? 0;
};

/**
 * Las imágenes de un mensaje como bloques de la API (base64), en su orden.
 * Una cuyo fichero ya no está se dice con una línea, sin inventarla.
 */
export function imageBlocks(
  images: readonly TalkImage[],
  load: ((image: TalkImage) => string | null) | undefined,
): Anthropic.ContentBlockParam[] {
  return images.map((image): Anthropic.ContentBlockParam => {
    const data = load?.(image) ?? null;
    return data === null
      ? { type: 'text', text: MISSING_PICTURE_NOTE }
      : { type: 'image', source: { type: 'base64', media_type: image.mediaType, data } };
  });
}

/**
 * El historial de las tablas locales, empezando por el jugador: el texto y,
 * de los mensajes del jugador, sus imágenes (delante del texto), para que se
 * pueda volver sobre ellas. Van en el prefijo cacheado de la vuelta siguiente.
 */
export function historyMessages(
  history: TurnInput['history'],
  loadImage?: TurnInput['loadImage'],
): Anthropic.MessageParam[] {
  const recent = history
    .slice(-API_HISTORY_LIMIT)
    // Una respuesta sin texto (visto con Claude Opus 5.5: un pronóstico
    // apuntado y nada escrito) sigue contando como respuesta. Si se quitara,
    // quedarían dos mensajes del jugador seguidos y el modelo volvería a
    // contestar el anterior. Un mensaje con solo imágenes también cuenta.
    .filter(
      (m) => m.text.trim() !== '' || m.role === 'assistant' || (m.attachments?.length ?? 0) > 0,
    )
    .map((m) => {
      if (m.role !== 'assistant') return m;
      // Lo que hizo en Afterplay con esa respuesta, para que no lo niegue luego (TLK-H15).
      const done = doneInAfterplayNote(m.toolsUsed);
      const text = m.text.trim() === '' ? '(No written answer.)' : m.text;
      return { ...m, text: done ? `${text}\n\n${done}` : text };
    })
    // Una pregunta seguida de otra (o la última del historial, antes de la
    // nueva) se quedó sin respuesta (TLK-H6). Se dice, para que no la conteste
    // ahora creyendo que la acaba de recibir.
    .flatMap((m, index, all) =>
      m.role === 'user' && (all[index + 1] === undefined || all[index + 1]!.role === 'user')
        ? [
            m,
            {
              ...m,
              id: `${m.id}:no-answer`,
              role: 'assistant' as const,
              text: NO_ANSWER_NOTE,
              attachments: null,
            },
          ]
        : [m],
    );
  const firstUser = recent.findIndex((m) => m.role === 'user');
  if (firstUser === -1) return [];
  return recent.slice(firstUser).map((m): Anthropic.MessageParam => {
    const images = m.role === 'user' ? (m.attachments ?? []) : [];
    if (images.length === 0) return { role: m.role, content: m.text };
    return {
      role: 'user',
      content: [
        ...imageBlocks(images, loadImage),
        ...(m.text.trim() === '' ? [] : [{ type: 'text' as const, text: m.text }]),
      ],
    };
  });
}

export interface ApiEngineOptions {
  readonly ctx: () => QueryContext;
  readonly getApiKey: () => string | undefined;
  readonly getModel: () => TalkApiModel;
  readonly streamFor?: (apiKey: string) => StreamMessage;
}

export function createApiEngine(options: ApiEngineOptions): CompanionEngine {
  const streamFor = options.streamFor ?? sdkStreamFor;
  return {
    kind: 'api-key',
    async runTurn(input: TurnInput): Promise<TurnOutput> {
      const apiKey = options.getApiKey();
      if (!apiKey) {
        throw new TurnError('no_key', 'There is no Anthropic API key in Settings → Integrations.');
      }
      const model = options.getModel();
      input.emit({ type: 'model', model });
      const stream = streamFor(apiKey);
      const ctx = options.ctx();
      const actions = input.actions !== false;
      const recorder = new TurnRecorder(input.emit);
      const usage: TalkUsage = {
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        costUsd: null,
      };
      const system: Anthropic.TextBlockParam[] = [
        {
          type: 'text',
          text: companionSystemPrompt(input.webSearch, actions),
          cache_control: EPHEMERAL,
        },
        { type: 'text', text: notebookBlock(listNotes(ctx)), cache_control: EPHEMERAL },
      ];
      const tools = apiTools(input.webSearch, actions);
      // El freno de las manos: una cuenta por turno.
      const toolOptions = { actions, brake: { count: 0 } };
      const cited: { title: unknown; url: unknown }[] = [];
      const messages: Anthropic.MessageParam[] = [
        ...historyMessages(input.history, input.loadImage),
        {
          role: 'user',
          content: [
            // Las imágenes, delante del texto (lo que recomienda la guía de visión).
            ...imageBlocks(input.images ?? [], input.loadImage),
            {
              type: 'text',
              text: turnContext({
                today: input.today,
                playDay: input.playDay,
                game: input.game,
                followUps: input.followUps,
                snapshot: input.snapshot ?? null,
              }),
            },
            ...(input.userText.trim() === ''
              ? []
              : [{ type: 'text' as const, text: input.userText }]),
          ],
        },
      ];
      const texts: string[] = [];
      let current = '';
      const partial = (): string => [...texts, current].filter(Boolean).join('\n\n');
      // Lo escrito después de la última herramienta (la respuesta). Lo de
      // antes de una herramienta no llega al jugador: si hay texto final, la
      // respuesta es ese; si no, lo que haya (`partial`).
      let afterLastTool: string[] = [];
      let liveSinceDiscard = false;
      const toolish = (block: Anthropic.ContentBlock): boolean =>
        block.type !== 'text' && block.type !== 'thinking' && block.type !== 'redacted_thinking';

      for (let step = 0; step < API_MAX_STEPS; step++) {
        if (input.signal.aborted) throw new TurnCancelled(partial());
        let response: Anthropic.Message;
        current = '';
        try {
          response = await stream(
            {
              model,
              max_tokens: API_MAX_TOKENS,
              thinking: { type: 'adaptive' },
              output_config: { effort: API_EFFORT[model] },
              system,
              tools,
              tool_choice: { type: 'auto' },
              // La cuarta marca, automática: la última del historial, para que
              // cada vuelta del bucle reutilice la anterior.
              cache_control: EPHEMERAL,
              messages,
            },
            {
              signal: input.signal,
              onText: (delta) => {
                current += delta;
                liveSinceDiscard = true;
                input.emit({ type: 'text', delta });
              },
              onBlock: (block) => {
                recordWebBlock(recorder, block);
                if (toolish(block) && liveSinceDiscard) {
                  liveSinceDiscard = false;
                  input.emit({ type: 'discard' });
                }
              },
            },
          );
        } catch (error) {
          if (input.signal.aborted || error instanceof Anthropic.APIUserAbortError) {
            throw new TurnCancelled(partial());
          }
          const reason = reasonOf(error);
          console.warn(
            `[companion] la petición falló: ${reason.reason}${error instanceof Anthropic.APIError ? ` (${error.status ?? 'sin estado'})` : ''}`,
          );
          throw new TurnError(reason.reason, reason.message, partial());
        }
        addUsage(usage, response.usage);
        // Lo que no contó el streaming (o un doble sin él), ahora: cada
        // búsqueda cuenta una vez. Y las páginas que citó el texto.
        for (const block of response.content) recordWebBlock(recorder, block);
        cited.push(...citedPages(response.content));
        const text = response.content
          .filter((block): block is Anthropic.TextBlock => block.type === 'text')
          .map((block) => block.text)
          .join('');
        current = '';
        if (text.trim() !== '') texts.push(text.trim());
        for (const block of response.content) {
          if (block.type === 'text') afterLastTool.push(block.text);
          else if (toolish(block)) afterLastTool = [];
        }
        if (response.stop_reason === 'tool_use') {
          afterLastTool = [];
          // Un doble sin streaming no avisó con `onBlock`: se avisa ahora.
          if (liveSinceDiscard) {
            liveSinceDiscard = false;
            input.emit({ type: 'discard' });
          }
        }

        switch (response.stop_reason) {
          case 'refusal':
            throw new TurnError('refused', 'Claude declined to answer this.', partial());
          case 'max_tokens':
            // Una herramienta cortada a medias no se ejecuta nunca.
            throw new TurnError(
              'too_long',
              'The answer was cut off before it finished.',
              partial(),
            );
          case 'model_context_window_exceeded':
            throw new TurnError('too_long', 'This talk is too long. Start a new one.', partial());
          case 'pause_turn':
            // El modelo pidió seguir: se le devuelve su respuesta tal cual.
            messages.push({ role: 'assistant', content: response.content });
            continue;
          case 'tool_use': {
            messages.push({ role: 'assistant', content: response.content });
            const results: Anthropic.ToolResultBlockParam[] = [];
            // Las llamadas en paralelo se ejecutan a la vez (las del catálogo
            // salen a la red); se cuentan y vuelven en su orden.
            const uses = response.content.filter(
              (block): block is Anthropic.ToolUseBlock => block.type === 'tool_use',
            );
            const outcomes = await Promise.all(
              uses.map((block) =>
                runCompanionTool(ctx, block.name, dropNulls(block.input), toolOptions),
              ),
            );
            for (const [index, block] of uses.entries()) {
              const outcome = outcomes[index]!;
              recorder.record(
                block.name,
                block.input,
                outcome.ok,
                outcome.ok ? outcome.output : null,
              );
              results.push({
                type: 'tool_result',
                tool_use_id: block.id,
                content: outcome.text,
                ...(outcome.ok ? {} : { is_error: true }),
              });
            }
            // Todas las respuestas de una vez, en un solo mensaje.
            messages.push({ role: 'user', content: results });
            continue;
          }
          default:
            recorder.keepCitedSources(cited);
            return {
              text: afterLastTool.join('').trim() || partial(),
              toolsUsed: recorder.toolsUsed,
              notesUsed: recorder.notesUsed,
              usage,
              model,
            };
        }
      }
      throw new TurnError('too_long', 'The talk took too many steps to answer.', partial());
    },
  };
}
