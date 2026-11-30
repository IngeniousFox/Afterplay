import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  CLAUDE_IMAGES_MIN_VERSION,
  TALK_WEB_FETCH_TOOL,
  TALK_WEB_SEARCH_TOOL,
  type LocalClaudeState,
  type TalkImage,
  type TalkUsage,
} from '../../../shared/companion';
import type { ConnectorLaunchSpec } from '../connector/bridge';
import {
  CLI_WEB_FETCH,
  CLI_WEB_SEARCH,
  buildClaudeArgs,
  childEnv,
  compareVersions,
  parseCliLine,
  type ClaudeCli,
  type CliLine,
} from './claudeCli';
import { TurnRecorder } from './recorder';
import { companionSystemPrompt, turnContext } from './systemPrompt';
import {
  TurnCancelled,
  TurnError,
  type CompanionEngine,
  type TurnInput,
  type TurnOutput,
} from './types';

// EL MOTOR DEL CLAUDE CODE DE ESTE PC (§15.10). Afterplay lanza el Claude Code
// que el jugador ya tiene instalado y con su sesión iniciada, sin modificarlo,
// en modo `-p` con salida stream-json, y pinta lo que va diciendo. Sus únicas
// herramientas son las del conector de Afterplay (fase 1) y, con el ajuste de
// la web, buscar y abrir páginas; todas las demás propias (shell, ficheros)
// quedan fuera (`buildClaudeArgs`).
//
// La conversación sigue con la sesión del propio CLI: el primer turno la abre
// con `--session-id` y los siguientes la retoman con `--resume`. Los mensajes
// que esa sesión no ha visto (turnos hablados con el motor de API) se le
// repiten como contexto al principio del mensaje.
//
// Cada turno escribe en una carpeta temporal privada la configuración MCP (con
// el secreto del conector) y el system prompt, y trabaja en una subcarpeta
// vacía: ni CLAUDE.md ni `.mcp.json` de ningún proyecto. Todo se borra al
// terminar.

export const LOCAL_MAX_TURNS = 40;

/**
 * Con imágenes, el mensaje va por la entrada estándar como un mensaje de
 * usuario en `stream-json` (cli-reference: «`--input-format` … options:
 * `text`, `stream-json`»; agent-sdk «Send messages to a running agent»: un
 * `{type: "user", message: {role: "user", content: [...]}}` con bloques
 * `image` en base64). Comprobado de verdad con Claude Code 2.1.322 en modo
 * `-p`, y con `--resume` la sesión conserva la imagen. Sin imágenes, sigue
 * yendo como texto, igual que antes.
 */
export const STREAM_JSON_INPUT = ['--input-format', 'stream-json'] as const;

/** La línea de la entrada estándar: las imágenes delante y el texto del turno. */
export function imageStdin(
  images: readonly TalkImage[],
  loadImage: TurnInput['loadImage'],
  prompt: string,
): string {
  const content = [
    ...images.map((image) => {
      const data = loadImage?.(image) ?? null;
      return data === null
        ? { type: 'text', text: '(A picture the player sent here is no longer on this PC.)' }
        : { type: 'image', source: { type: 'base64', media_type: image.mediaType, data } };
    }),
    { type: 'text', text: prompt },
  ];
  return `${JSON.stringify({ type: 'user', message: { role: 'user', content }, parent_tool_use_id: null })}\n`;
}

/** Antes del mensaje del jugador, en cada turno del motor local. */
export const LOCAL_LANGUAGE_LINE =
  "Answer in the language of the player's message below, whatever the language of your notes or the library.";

/**
 * La cuenta de las manos del turno local en marcha (el freno, `ACTIONS_PER_TURN`).
 * Las herramientas llegan por el conector, que no sabe de turnos: la lee de aquí.
 * Solo hay un turno a la vez con este motor por conversación; si hubiera dos
 * en conversaciones distintas, comparten la cuenta, que es más prudente.
 */
export const localTurnBrake = { current: { count: 0 } };

export interface LocalEngineOptions {
  readonly detect: () => Promise<{ state: LocalClaudeState; cli: ClaudeCli | null }>;
  /** Arranca (si hace falta) el conector y dice cómo lanzar su puente; null si no pudo. */
  readonly launchSpec: () => Promise<ConnectorLaunchSpec | null>;
  readonly env?: () => NodeJS.ProcessEnv;
  /** El modelo elegido en Ajustes; null (o sin la opción) deja elegir a Claude Code. */
  readonly model?: () => string | null;
  readonly tempRoot?: () => string;
}

const errorForState = (state: LocalClaudeState): TurnError => {
  switch (state.state) {
    case 'missing':
      return new TurnError('claude_missing', 'Claude Code is not installed on this PC.');
    case 'too_old':
      return new TurnError(
        'claude_too_old',
        `Claude Code ${state.version} is too old; Afterplay needs ${state.minimum} or later.`,
      );
    case 'signed_out':
      return new TurnError('claude_signed_out', 'Claude Code on this PC is not signed in.');
    case 'unsupported':
      return new TurnError('claude_unsupported', state.detail);
    default:
      return new TurnError('engine_failed', 'Claude Code is not available.');
  }
};

const RETRY_REASONS: Record<string, TurnError['reason']> = {
  authentication_failed: 'claude_signed_out',
  oauth_org_not_allowed: 'claude_signed_out',
  rate_limit: 'rate_limited',
  overloaded: 'overloaded',
  server_error: 'overloaded',
  max_output_tokens: 'too_long',
};

/** El texto de un `tool_result` (texto o lista de bloques de texto). */
const resultText = (content: unknown): string => {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .map((block) =>
      typeof block === 'object' && block !== null && (block as CliLine).type === 'text'
        ? String((block as CliLine).text ?? '')
        : '',
    )
    .join('');
};

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const contentOf = (line: CliLine): CliLine[] => {
  const message = line.message as CliLine | undefined;
  const content = message?.content;
  return Array.isArray(content) ? (content as CliLine[]) : [];
};

/**
 * El coste de ESTE turno. Con `--resume`, `total_cost_usd` es el de toda la
 * sesión del CLI (visto en v2.1.322: crece turno a turno); el del turno va en
 * `model_usage_since_last_result`, por modelo. Sin ese campo, nada.
 */
export function turnCost(result: CliLine): number | null {
  const since = result.model_usage_since_last_result;
  if (typeof since !== 'object' || since === null) return null;
  let total = 0;
  let any = false;
  for (const usage of Object.values(since as Record<string, unknown>)) {
    const cost = (usage as CliLine | null)?.costUSD;
    if (typeof cost === 'number') {
      total += cost;
      any = true;
    }
  }
  return any ? total : null;
}

/** Las herramientas de la web de Claude Code, con el nombre con que se guardan. */
const WEB_TOOL_OF: Record<string, typeof TALK_WEB_SEARCH_TOOL | typeof TALK_WEB_FETCH_TOOL> = {
  [CLI_WEB_SEARCH]: TALK_WEB_SEARCH_TOOL,
  [CLI_WEB_FETCH]: TALK_WEB_FETCH_TOOL,
};

/** Lo que importa de la entrada de WebSearch (`query`) o WebFetch (`url`). */
function webInput(name: string, input: unknown): Record<string, unknown> {
  const args = (typeof input === 'object' && input !== null ? input : {}) as CliLine;
  return name === CLI_WEB_SEARCH ? { query: args.query } : { url: args.url };
}

type Page = { title?: unknown; url?: unknown };

const pagesIn = (value: unknown): Page[] =>
  Array.isArray(value)
    ? value.filter((item): item is Page => typeof item === 'object' && item !== null)
    : [];

/**
 * Las páginas de un resultado de la web de Claude Code. Su forma NO está
 * documentada (tools-reference solo dice que WebSearch «returns result titles
 * and URLs»), así que se lee con cuidado y lo que no se reconoce se ignora:
 * - WebFetch: la página es la dirección que se pidió abrir.
 * - WebSearch: primero el `tool_use_result` estructurado de la línea `user`
 *   si lo trae (`results[].content[].{title,url}`); si no, la lista JSON que
 *   sigue a «Links:» en el texto del resultado.
 */
export function webPages(name: string, input: unknown, line: CliLine, text: string): Page[] {
  if (name === CLI_WEB_FETCH) {
    const args = (typeof input === 'object' && input !== null ? input : {}) as CliLine;
    return [{ title: null, url: args.url }];
  }
  const structured = line.tool_use_result as CliLine | undefined;
  if (structured && Array.isArray(structured.results)) {
    const pages = (structured.results as unknown[]).flatMap((result) =>
      typeof result === 'object' && result !== null ? pagesIn((result as CliLine).content) : [],
    );
    if (pages.length > 0) return pages;
  }
  const pages: Page[] = [];
  for (const match of text.matchAll(/Links:\s*(\[[^\n]*\])/g)) {
    try {
      pages.push(...pagesIn(JSON.parse(match[1]!)));
    } catch {
      // Una lista que no se entiende: sin fuentes, nada más.
    }
  }
  return pages;
}

/** Lo que el CLI no ha visto todavía, repetido como contexto. */
export function unseenPreamble(input: TurnInput): string {
  const seen = input.conversation.cliSessionId ? (input.conversation.cliSessionSeen ?? 0) : 0;
  const unseen = input.history
    .slice(seen)
    .filter((m) => m.text.trim() !== '' || (m.attachments?.length ?? 0) > 0);
  if (unseen.length === 0) return '';
  const lines = unseen.map((m) => {
    // Las imágenes de esos turnos no se repiten: se dice que las hubo.
    const pictures = m.attachments?.length ?? 0;
    const shown =
      pictures > 0 ? ` [showed ${pictures} picture${pictures === 1 ? '' : 's'} then]` : '';
    return `${m.role === 'user' ? 'Player' : 'You'}: ${m.text}${shown}`;
  });
  return `Earlier in this talk:\n${lines.join('\n\n')}\n\n`;
}

export function createLocalEngine(options: LocalEngineOptions): CompanionEngine {
  return {
    kind: 'local-claude',
    async runTurn(input: TurnInput): Promise<TurnOutput> {
      const detected = await options.detect();
      if (!detected.cli) throw errorForState(detected.state);
      const cli = detected.cli;
      if (input.signal.aborted) throw new TurnCancelled();
      if (
        (input.images?.length ?? 0) > 0 &&
        compareVersions(cli.version, CLAUDE_IMAGES_MIN_VERSION) < 0
      ) {
        // No se manda nada a medias: ni la imagen ni el texto sin ella.
        throw new TurnError(
          'claude_images_unsupported',
          `This Claude Code version (${cli.version}) can't take pictures here.`,
        );
      }
      const spec = await options.launchSpec();
      if (!spec)
        throw new TurnError(
          'connector_failed',
          'Afterplay could not start its tools for Claude Code.',
        );

      const root = mkdtempSync(join(options.tempRoot?.() ?? tmpdir(), 'afterplay-talk-'));
      try {
        const work = join(root, 'work');
        mkdirSync(work);
        const mcpConfigPath = join(root, 'mcp.json');
        const systemPromptPath = join(root, 'system-prompt.txt');
        writeFileSync(
          mcpConfigPath,
          JSON.stringify({
            mcpServers: { [spec.name]: { command: spec.command, args: spec.args, env: spec.env } },
          }),
          { mode: 0o600 },
        );
        const actions = input.actions !== false;
        writeFileSync(systemPromptPath, companionSystemPrompt(input.webSearch, actions), {
          mode: 0o600,
        });
        localTurnBrake.current = { count: 0 };

        const session = input.conversation.cliSessionId
          ? ({ mode: 'resume', id: input.conversation.cliSessionId } as const)
          : ({ mode: 'new', id: randomUUID() } as const);
        const args = buildClaudeArgs({
          mcpConfigPath,
          systemPromptPath,
          session,
          maxTurns: LOCAL_MAX_TURNS,
          model: options.model?.() ?? null,
          webSearch: input.webSearch,
          actions,
        });
        // El idioma, dicho otra vez junto al mensaje: con Claude Code (visto con
        // Sonnet 5.5 de serie) una pregunta en inglés salía a veces en español,
        // el idioma de las notas y de la biblioteca. Con la API no pasa.
        const prompt = `${unseenPreamble(input)}${turnContext({ today: input.today, game: input.game, followUps: input.followUps, snapshot: input.snapshot ?? null })}\n${LOCAL_LANGUAGE_LINE}\n\n${input.userText}`;
        const images = input.images ?? [];
        return await runCli(
          cli,
          images.length > 0 ? [...args, ...STREAM_JSON_INPUT] : args,
          images.length > 0 ? imageStdin(images, input.loadImage, prompt) : prompt,
          work,
          session.id,
          input,
          options.env?.() ?? childEnv(),
        );
      } finally {
        try {
          rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
        } catch {
          // Una carpeta temporal que no se pudo borrar no estropea el turno.
        }
      }
    },
  };
}

function runCli(
  cli: ClaudeCli,
  args: string[],
  prompt: string,
  cwd: string,
  sessionId: string,
  input: TurnInput,
  env: NodeJS.ProcessEnv,
): Promise<TurnOutput> {
  return new Promise((resolve, reject) => {
    const recorder = new TurnRecorder(input.emit);
    const pending = new Map<string, { name: string; input: unknown }>();
    const texts: string[] = [];
    let current = '';
    let result: CliLine | null = null;
    let retryCategory: string | null = null;
    let connectorFailed = false;
    let model: string | null = null;
    let apiError: string | null = null;
    let settled = false;
    let buffer = '';
    const partial = (): string => [...texts, current].filter(Boolean).join('\n\n');
    // Lo escrito después de la última herramienta: la respuesta (ver apiEngine).
    let afterLastTool: string[] = [];

    const child = spawn(cli.command, [...cli.prefixArgs, ...args], {
      cwd,
      env,
      shell: false,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    const finish = (fn: () => void): void => {
      if (settled) return;
      settled = true;
      input.signal.removeEventListener('abort', onAbort);
      fn();
    };
    let aborted = false;
    const onAbort = (): void => {
      // Se mata y se espera a que salga de verdad (como mucho 3 s): en Windows
      // su carpeta de trabajo no se puede borrar mientras siga vivo.
      aborted = true;
      child.kill();
      setTimeout(() => finish(() => reject(new TurnCancelled(partial()))), 3_000).unref();
    };
    input.signal.addEventListener('abort', onAbort);

    const handle = (line: CliLine): void => {
      switch (line.type) {
        case 'system':
          if (line.subtype === 'init' && typeof line.model === 'string') {
            model = line.model;
            input.emit({ type: 'model', model: line.model });
          }
          if (line.subtype === 'init' && Array.isArray(line.mcp_servers)) {
            const ours = (line.mcp_servers as CliLine[]).find((s) => s.name === 'afterplay');
            if (!ours || ours.status === 'failed') {
              connectorFailed = true;
              child.kill();
            }
          } else if (line.subtype === 'api_retry' && typeof line.error === 'string') {
            retryCategory = line.error;
          }
          break;
        case 'stream_event': {
          const event = line.event as CliLine | undefined;
          const delta = event?.delta as CliLine | undefined;
          if (
            event?.type === 'content_block_delta' &&
            delta?.type === 'text_delta' &&
            typeof delta.text === 'string'
          ) {
            current += delta.text;
            input.emit({ type: 'text', delta: delta.text });
          }
          break;
        }
        case 'assistant': {
          // Un fallo de la API llega como un mensaje «sintético» con `error`
          // (visto en 2.1.322: `model_not_found` con un `--model` que la
          // cuenta no tiene). Su texto habla de la línea de órdenes: no se
          // enseña como respuesta.
          if (line.is_api_error_message === true) {
            if (typeof line.error === 'string') apiError = line.error;
            current = '';
            break;
          }
          const text = contentOf(line)
            .filter((block) => block.type === 'text')
            .map((block) => String(block.text ?? ''))
            .join('');
          current = '';
          if (text.trim() !== '') texts.push(text.trim());
          for (const block of contentOf(line)) {
            if (block.type === 'text') afterLastTool.push(String(block.text ?? ''));
            else if (block.type === 'tool_use') {
              // Lo de antes de una herramienta no es la respuesta: fuera de lo que se ve.
              if (afterLastTool.join('').trim() !== '') input.emit({ type: 'discard' });
              afterLastTool = [];
            }
            if (block.type === 'tool_use' && typeof block.id === 'string') {
              const name = String(block.name ?? '');
              pending.set(block.id, { name, input: block.input });
              // La web se cuenta al empezar: «Searching the web…» mientras busca.
              const web = WEB_TOOL_OF[name];
              if (web) recorder.startWeb(web, block.id, webInput(name, block.input));
            }
          }
          break;
        }
        case 'user':
          for (const block of contentOf(line)) {
            if (block.type !== 'tool_result' || typeof block.tool_use_id !== 'string') continue;
            const call = pending.get(block.tool_use_id);
            if (!call) continue;
            pending.delete(block.tool_use_id);
            const ok = block.is_error !== true;
            const web = WEB_TOOL_OF[call.name];
            if (web) {
              recorder.finishWeb(
                web,
                block.tool_use_id,
                ok,
                ok ? webPages(call.name, call.input, line, resultText(block.content)) : [],
              );
              continue;
            }
            recorder.record(
              call.name,
              call.input,
              ok,
              ok ? parseJson(resultText(block.content)) : null,
            );
          }
          break;
        case 'result':
          result = line;
          break;
        default:
          break;
      }
    };

    child.stdout.on('data', (chunk: Buffer) => {
      buffer += chunk.toString('utf8');
      let newline = buffer.indexOf('\n');
      while (newline !== -1) {
        const parsed = parseCliLine(buffer.slice(0, newline));
        buffer = buffer.slice(newline + 1);
        if (parsed) handle(parsed);
        newline = buffer.indexOf('\n');
      }
    });
    // stderr se lee para que no se llene el búfer, pero no se guarda ni se
    // registra: puede llevar rutas o datos de la cuenta.
    child.stderr.on('data', () => {});
    child.on('error', () =>
      finish(() =>
        reject(new TurnError('claude_missing', 'Claude Code could not be started.', partial())),
      ),
    );
    child.on('close', (code) => {
      const last = parseCliLine(buffer);
      if (last) handle(last);
      finish(() => {
        if (aborted) {
          reject(new TurnCancelled(partial()));
          return;
        }
        if (connectorFailed) {
          reject(
            new TurnError(
              'connector_failed',
              "Claude Code could not reach Afterplay's tools.",
              partial(),
            ),
          );
          return;
        }
        const done = result as CliLine | null;
        if (done && done.is_error !== true && done.subtype === 'success') {
          const usage = done.usage as CliLine | undefined;
          const num = (value: unknown): number => (typeof value === 'number' ? value : 0);
          const talkUsage: TalkUsage | null = usage
            ? {
                inputTokens: num(usage.input_tokens),
                outputTokens: num(usage.output_tokens),
                cacheReadTokens: num(usage.cache_read_input_tokens),
                cacheWriteTokens: num(usage.cache_creation_input_tokens),
                costUsd: turnCost(done),
              }
            : null;
          resolve({
            text: afterLastTool.join('').trim() || partial(),
            toolsUsed: recorder.toolsUsed,
            notesUsed: recorder.notesUsed,
            usage: talkUsage,
            model,
            cliSessionId: typeof done.session_id === 'string' ? done.session_id : sessionId,
          });
          return;
        }
        if (done?.subtype === 'error_max_turns') {
          reject(new TurnError('too_long', 'The talk took too many steps to answer.', partial()));
          return;
        }
        if (apiError === 'model_not_found') {
          reject(
            new TurnError(
              'claude_model_rejected',
              `Claude Code could not use the model ${model ?? 'chosen in Talk settings'}.`,
              partial(),
            ),
          );
          return;
        }
        const category = apiError ?? retryCategory;
        const mapped = category ? RETRY_REASONS[category] : undefined;
        reject(
          new TurnError(
            mapped ?? 'engine_failed',
            mapped
              ? 'Claude Code could not answer.'
              : `Claude Code stopped without an answer (exit ${code ?? 'killed'}).`,
            partial(),
          ),
        );
      });
    });

    child.stdin.on('error', () => {});
    child.stdin.end(prompt, 'utf8');
  });
}
