import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import type { LocalClaudeState } from '../../../shared/companion';
import { COMPANION_TOOLS, companionToolsFor } from '../tools/registry';
import { MCP_TOOL_PREFIX } from './recorder';

// EL CLAUDE CODE DE ESTE PC (§15.10): encontrarlo, saber si sirve y con qué
// argumentos se lanza. Afterplay NUNCA lee, copia ni reenvía credenciales de
// Claude: no abre `~/.claude*`, no toca el llavero, no ofrece iniciar sesión y
// no trae el binario. Si se ha iniciado sesión lo dice el propio CLI
// (`claude auth status`: código 0 si sí, 1 si no; documentado en la referencia
// del CLI) y solo se mira su código de salida.
//
// Documentación en la que se apoya cada argumento: https://code.claude.com/docs/en/cli-reference
// y https://code.claude.com/docs/en/headless (ver `buildClaudeArgs`).

/**
 * Versión mínima: `--restricted` la exige (v2.1.248, referencia del CLI) y es
 * la más alta de las que se usan; la espera a los servidores de
 * `--mcp-config` con `-p` pide v2.1.221.
 */
export const MIN_CLAUDE_VERSION = '2.1.248';

/** Lo que hace falta para lanzarlo: el ejecutable y, en los tests, un script delante. */
export interface ClaudeCli {
  readonly command: string;
  /** Argumentos que van ANTES de los de Claude (el script del doble en los tests). */
  readonly prefixArgs: readonly string[];
  readonly version: string;
}

export const compareVersions = (a: string, b: string): number => {
  const pa = a.split('.').map((part) => Number.parseInt(part, 10) || 0);
  const pb = b.split('.').map((part) => Number.parseInt(part, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return Math.sign(diff);
  }
  return 0;
};

/** «2.1.300 (Claude Code)» → «2.1.300». */
export const parseVersion = (output: string): string | null =>
  /(\d+\.\d+\.\d+)/.exec(output)?.[1] ?? null;

export interface FindOptions {
  readonly platform: NodeJS.Platform;
  readonly pathEnv: string;
  readonly homeDir: string;
  readonly exists?: (path: string) => boolean;
}

/** Dónde deja el paquete de npm el ejecutable nativo, junto a su `claude.cmd`. */
const NPM_NATIVE_EXE = ['node_modules', '@anthropic-ai', 'claude-code', 'bin', 'claude.exe'];

/**
 * Dónde puede estar. En Windows solo un `claude.exe`: el atajo `claude.cmd` de
 * npm solo se puede lanzar a través de una shell, y aquí no se usa ninguna.
 * Si junto al atajo está el ejecutable nativo que trae el paquete de npm, se
 * usa ese; si no, se informa como «no compatible». Se busca en el PATH y en `~/.local/bin`,
 * donde deja el ejecutable el instalador nativo (sin verificar en la
 * documentación: solo se comprueba que el fichero existe).
 */
export function findClaude(
  options: FindOptions,
): { kind: 'found'; path: string } | { kind: 'shim'; path: string } | { kind: 'missing' } {
  const exists = options.exists ?? existsSync;
  const windows = options.platform === 'win32';
  const dirs = [
    ...options.pathEnv.split(windows ? ';' : delimiter).filter(Boolean),
    join(options.homeDir, '.local', 'bin'),
  ];
  let shim: string | null = null;
  for (const dir of dirs) {
    const exe = join(dir, windows ? 'claude.exe' : 'claude');
    if (exists(exe)) return { kind: 'found', path: exe };
    if (windows) {
      const cmd = join(dir, 'claude.cmd');
      if (exists(cmd)) {
        // El paquete de npm trae hoy el ejecutable nativo y `claude.cmd` solo
        // lo llama (visto en v2.1.322): ese .exe se lanza sin shell.
        const native = join(dir, ...NPM_NATIVE_EXE);
        if (exists(native)) return { kind: 'found', path: native };
        shim ??= cmd;
      }
    }
  }
  return shim ? { kind: 'shim', path: shim } : { kind: 'missing' };
}

export interface RunResult {
  readonly code: number | null;
  readonly stdout: string;
}

/** Ejecuta sin shell, con tope de tiempo, y devuelve código y salida. */
export function runQuiet(
  command: string,
  args: readonly string[],
  env: NodeJS.ProcessEnv,
  timeoutMs = 15_000,
): Promise<RunResult> {
  return new Promise((resolve) => {
    let stdout = '';
    let settled = false;
    const child = spawn(command, [...args], {
      env,
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const timer = setTimeout(() => {
      child.kill();
      finish(null);
    }, timeoutMs);
    const finish = (code: number | null): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code, stdout });
    };
    child.stdout?.on('data', (chunk: Buffer) => {
      if (stdout.length < 64_000) stdout += chunk.toString('utf8');
    });
    child.on('error', () => finish(null));
    child.on('close', (code) => finish(code));
  });
}

/**
 * El entorno del proceso hijo: el de la app SIN la clave de API que guarda
 * Afterplay (`config/credentials` la pone en `ANTHROPIC_API_KEY`). El Claude
 * Code de este PC tiene que usar su propio inicio de sesión, no la clave de la
 * app: si la heredara, la usaría antes que la suscripción.
 */
export function childEnv(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = { ...env };
  delete out.ANTHROPIC_API_KEY;
  return out;
}

export interface DetectOptions {
  readonly find: () => ReturnType<typeof findClaude>;
  readonly run?: typeof runQuiet;
  readonly env?: NodeJS.ProcessEnv;
}

/** Busca el CLI, mira su versión y si tiene sesión iniciada. */
export async function detectClaude(
  options: DetectOptions,
): Promise<{ state: LocalClaudeState; cli: ClaudeCli | null }> {
  const run = options.run ?? runQuiet;
  const env = childEnv(options.env);
  const found = options.find();
  if (found.kind === 'missing') return { state: { state: 'missing' }, cli: null };
  if (found.kind === 'shim') {
    return {
      state: {
        state: 'unsupported',
        detail:
          'Found the npm launcher (claude.cmd), which needs a shell. Install the native Claude Code build.',
      },
      cli: null,
    };
  }
  const versionRun = await run(found.path, ['--version'], env);
  const version = versionRun.code === 0 ? parseVersion(versionRun.stdout) : null;
  if (!version) {
    return {
      state: { state: 'unsupported', detail: 'claude --version did not answer.' },
      cli: null,
    };
  }
  if (compareVersions(version, MIN_CLAUDE_VERSION) < 0) {
    return { state: { state: 'too_old', version, minimum: MIN_CLAUDE_VERSION }, cli: null };
  }
  // Solo el código de salida: 0 = sesión iniciada, 1 = no. No se lee su JSON.
  const auth = await run(found.path, ['auth', 'status'], env);
  if (auth.code !== 0) return { state: { state: 'signed_out', version }, cli: null };
  return {
    state: { state: 'found', version },
    cli: { command: found.path, prefixArgs: [], version },
  };
}

export interface ClaudeArgsInput {
  readonly mcpConfigPath: string;
  readonly systemPromptPath: string;
  /** Sesión nueva (`--session-id`) o una que sigue (`--resume`). */
  readonly session: { readonly mode: 'new' | 'resume'; readonly id: string };
  readonly maxTurns: number;
  /** Un modelo elegido en Ajustes (nombre completo); null deja que elija el propio Claude Code. */
  readonly model?: string | null;
  /** El ajuste de la web: deja también buscar (WebSearch) y abrir páginas (WebFetch). */
  readonly webSearch?: boolean;
  /** El ajuste de las manos; sin él, encendido (como viene de serie). */
  readonly actions?: boolean;
}

/** Las herramientas que se permiten: SOLO las del conector, por su nombre completo. */
export const ALLOWED_TOOLS = COMPANION_TOOLS.map((tool) => `${MCP_TOOL_PREFIX}${tool.name}`);

/** Las del conector con ese ajuste de las manos (apagado, ni se permiten). */
export const allowedTools = (actions: boolean): string[] =>
  companionToolsFor(actions).map((tool) => `${MCP_TOOL_PREFIX}${tool.name}`);

/**
 * Las herramientas propias de Claude Code para la web, por su nombre exacto
 * (tools-reference y permissions: «WebSearch», «WebFetch»). Una entrada sin
 * especificar en `--allowedTools` cubre toda búsqueda y todo sitio
 * (tools-reference: «Every site | `WebFetch`»; permissions: WebSearch no
 * admite especificador).
 */
export const CLI_WEB_SEARCH = 'WebSearch';
export const CLI_WEB_FETCH = 'WebFetch';
export const CLI_WEB_TOOLS = [CLI_WEB_SEARCH, CLI_WEB_FETCH] as const;

/**
 * Los argumentos exactos. Cada uno, con dónde está documentado:
 * - `-p` / `--print`: sin modo interactivo (cli-reference). El mensaje va por
 *   stdin («Non-interactive mode reads stdin», headless), no en la línea de
 *   órdenes.
 * - `--output-format stream-json`, `--verbose`, `--include-partial-messages`:
 *   eventos JSON por línea con los trozos de texto (cli-reference, headless
 *   «Stream responses»).
 * - `--restricted`: sin herramientas que ejecuten órdenes o código ni WebFetch,
 *   herramientas de ficheros confinadas al directorio de trabajo y solo los
 *   ajustes gestionados y `--settings` (cli-reference, v2.1.248).
 * - `--tools ""`: ninguna herramienta propia de Claude Code (cli-reference;
 *   no afecta a las de MCP). Con la web, solo las dos de la web (abajo).
 * - `--strict-mcp-config` + `--mcp-config <fichero>`: solo el conector de
 *   Afterplay, ninguno de `.mcp.json`, `~/.claude.json` ni plugins (cli-reference).
 * - `--allowedTools <lista>`: las herramientas del conector, sin pedir permiso
 *   (cli-reference, sintaxis de reglas de permisos).
 * - `--permission-mode dontAsk`: cualquier otra cosa que pediría permiso se
 *   deniega (cli-reference, headless «Auto-approve tools»).
 * - `--system-prompt-file`: sustituye el system prompt por el del compañero
 *   (cli-reference «System prompt flags»).
 * - `--disable-slash-commands`: sin skills ni comandos (cli-reference).
 * - `--session-id <uuid>` / `--resume <uuid>`: la conversación sigue con la
 *   sesión del propio CLI (cli-reference; headless «Continue conversations»).
 * - `--max-turns`: tope de vueltas en modo `-p` (cli-reference).
 * - `--model <nombre completo>`: solo si el jugador eligió uno en Ajustes
 *   (cli-reference: admite un alias o «a model's full name»; model-config:
 *   con `--resume` vale para cambiar el modelo de una sesión guardada). Sin
 *   elección no se pasa y decide el propio Claude Code. Nunca `--effort`.
 * - Con el ajuste de la web encendido, `--tools "WebSearch,WebFetch"` en vez
 *   de `--tools ""`: esas dos y ninguna otra propia (`claude --help` de la
 *   v2.1.322: «specify tool names (e.g. "Bash,Edit,Read")»). `--restricted`
 *   quita WebFetch salvo que `--tools` la nombre (cli-reference y `claude
 *   --help`: «removes … WebFetch unless --tools names them»); WebSearch no la
 *   quita. Y las dos van en `--allowedTools`, porque piden permiso de serie
 *   (permissions) y con `dontAsk` lo que pediría permiso se deniega. Sin tope
 *   de búsquedas: el del turno es `--max-turns`.
 */
export function buildClaudeArgs(input: ClaudeArgsInput): string[] {
  const web = input.webSearch === true;
  return [
    '-p',
    '--output-format',
    'stream-json',
    '--verbose',
    '--include-partial-messages',
    '--restricted',
    '--tools',
    web ? CLI_WEB_TOOLS.join(',') : '',
    '--strict-mcp-config',
    '--mcp-config',
    input.mcpConfigPath,
    '--allowedTools',
    [...allowedTools(input.actions !== false), ...(web ? CLI_WEB_TOOLS : [])].join(','),
    '--permission-mode',
    'dontAsk',
    '--system-prompt-file',
    input.systemPromptPath,
    '--disable-slash-commands',
    ...(input.model ? ['--model', input.model] : []),
    input.session.mode === 'new' ? '--session-id' : '--resume',
    input.session.id,
    '--max-turns',
    String(input.maxTurns),
  ];
}

// ── La salida stream-json ───────────────────────────────────────────────────
//
// Forma documentada (headless): una línea JSON por evento con `type`. Se usan
// `system`/`init` (con `mcp_servers` y su `status`), `stream_event` con el
// `event` de la API (trozos de texto: `content_block_delta`/`text_delta`),
// `assistant` y `user` (los mensajes completos: `tool_use` y `tool_result`),
// `system`/`api_retry` (con su categoría `error`) y `result` (con `subtype`,
// `is_error`, `session_id`, `usage` y `total_cost_usd`). Lo que no se reconoce
// se ignora.

export type CliLine = Record<string, unknown>;

export function parseCliLine(line: string): CliLine | null {
  const trimmed = line.trim();
  if (trimmed === '') return null;
  try {
    const value: unknown = JSON.parse(trimmed);
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as CliLine)
      : null;
  } catch {
    return null;
  }
}
