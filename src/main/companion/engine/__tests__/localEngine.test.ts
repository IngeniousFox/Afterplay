// QUÉ BLINDA: el motor del Claude Code de este PC contra un DOBLE del
// ejecutable (`claudeStub.mjs`), que repite una salida stream-json con la forma
// documentada. Ni el `claude` real ni ningún modelo intervienen. Se comprueba
// la lista exacta de argumentos, que no hereda la clave de API de la app ni
// lleva rutas del usuario, la lectura de la salida (texto, herramientas, notas,
// resultado), la sesión que sigue con `--resume`, la cancelación (el proceso
// muere), cada error y la detección del CLI sin tocar credenciales.
import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  TALK_SETTINGS_DEFAULTS,
  type TalkEvent,
  type TalkSettings,
} from '../../../../shared/companion';
import {
  appendMessage,
  createConversation,
  getConversation,
} from '../../../db/v2/queries/companion';
import { openQueryDb, type QueryFixture } from '../../../db/v2/queries/common/__tests__/fixtures';
import type { ConnectorLaunchSpec } from '../../connector/bridge';
import { createTalkService, type TalkService } from '../../service';
import {
  ALLOWED_TOOLS,
  CLI_WEB_TOOLS,
  MIN_CLAUDE_VERSION,
  buildClaudeArgs,
  childEnv,
  detectClaude,
  findClaude,
  type ClaudeCli,
} from '../claudeCli';
import { createLocalEngine, webPages } from '../localEngine';
import { makePng } from '../../__tests__/pngFixture';
import type { CompanionEngine } from '../types';

const STUB = join(import.meta.dirname, 'claudeStub.mjs');
const CLI: ClaudeCli = { command: process.execPath, prefixArgs: [STUB], version: '2.1.300' };
const SPEC: ConnectorLaunchSpec = {
  name: 'afterplay',
  command: 'C:\\Program Files\\Afterplay\\Afterplay.exe',
  args: ['-e', 'bridge'],
  env: {
    ELECTRON_RUN_AS_NODE: '1',
    AFTERPLAY_TALK_ADDRESS: 'pipe',
    AFTERPLAY_TALK_TOKEN: 'secret-token',
  },
};

let fx: QueryFixture;
let dir: string;
let settings: TalkSettings;
let events: TalkEvent[];
let detection: Awaited<ReturnType<typeof detectClaude>>;

beforeEach(() => {
  fx = openQueryDb();
  dir = mkdtempSync(join(tmpdir(), 'afterplay-local-engine-test-'));
  settings = { ...TALK_SETTINGS_DEFAULTS, enabled: true, engine: 'local-claude' };
  events = [];
  detection = { state: { state: 'found', version: CLI.version }, cli: CLI };
});
afterEach(() => {
  fx.close();
  rmSync(dir, { recursive: true, force: true });
});

interface Recorded {
  args: string[];
  stdin: string;
  cwd: string;
  pid: number;
  inheritedApiKey: boolean;
  mcpConfig: {
    mcpServers: Record<string, { command: string; args: string[]; env: Record<string, string> }>;
  };
  systemPrompt: string;
}

let scenarioCount = 0;

function service(
  lines: unknown[],
  { model = null, ...options }: { exitCode?: number; hang?: boolean; model?: string | null } = {},
): {
  talk: TalkService;
  recorded: () => Recorded;
  tempRoot: string;
} {
  const record = join(dir, `record-${scenarioCount}.json`);
  const scenario = join(dir, `scenario-${scenarioCount++}.json`);
  writeFileSync(scenario, JSON.stringify({ record, lines, ...options }));
  // Dentro de la carpeta del test (que se borra entera en afterEach).
  const tempRoot = join(dir, `temp-${scenarioCount}`);
  mkdirSync(tempRoot);
  const unused: CompanionEngine = {
    kind: 'api-key',
    runTurn: () => Promise.reject(new Error('no')),
  };
  const talk = createTalkService({
    ctx: () => fx.ctx,
    settings: () => settings,
    emit: (event) => events.push(event),
    apiKeyPresent: () => false,
    localClaude: async () => detection.state,
    images: { dir: () => join(dir, 'images'), src: (path) => path },
    engines: {
      'api-key': unused,
      'local-claude': createLocalEngine({
        detect: async () => detection,
        launchSpec: async () => SPEC,
        tempRoot: () => tempRoot,
        model: () => model,
        // El entorno de la app, con la clave de API que guarda Afterplay: no
        // debe llegar al proceso hijo.
        env: () =>
          childEnv({
            ...process.env,
            ANTHROPIC_API_KEY: 'app-key-must-not-leak',
            STUB_SCENARIO: scenario,
          }),
      }),
    },
  });
  return { talk, recorded: () => JSON.parse(readFileSync(record, 'utf8')) as Recorded, tempRoot };
}

async function turn(
  talk: TalkService,
  text: string,
  conversationId: string | null = null,
): Promise<string> {
  const started = talk.startTurn({ conversationId, text });
  assert.ok(started.ok, JSON.stringify(started));
  await talk.idle(started.conversationId);
  return started.conversationId;
}

const last = (): TalkEvent => events[events.length - 1]!;
const reason = (): string | null => {
  const end = last();
  return end.type === 'error' ? end.reason : null;
};

const SESSION = '0194c2f0-0000-7000-8000-00000000c1a0';
const init = {
  type: 'system',
  subtype: 'init',
  session_id: SESSION,
  mcp_servers: [{ name: 'afterplay', status: 'connected' }],
  tools: ALLOWED_TOOLS,
};
const delta = (text: string): unknown => ({
  type: 'stream_event',
  event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
});
const assistant = (content: unknown[]): unknown => ({
  type: 'assistant',
  message: { role: 'assistant', content },
});
const toolResult = (id: string, payload: unknown, isError = false): unknown => ({
  type: 'user',
  message: {
    role: 'user',
    content: [
      {
        type: 'tool_result',
        tool_use_id: id,
        content: [{ type: 'text', text: JSON.stringify(payload) }],
        is_error: isError,
      },
    ],
  },
});
const success = {
  type: 'result',
  subtype: 'success',
  is_error: false,
  session_id: SESSION,
  result: 'done',
  // De toda la sesión del CLI; el del turno va en model_usage_since_last_result.
  total_cost_usd: 0.5,
  model_usage_since_last_result: { 'claude-opus-5-5': { costUSD: 0.0123 } },
  usage: {
    input_tokens: 100,
    output_tokens: 20,
    cache_read_input_tokens: 50,
    cache_creation_input_tokens: 10,
  },
};

const FULL_TURN = [
  init,
  delta('Let me '),
  delta('check.'),
  assistant([
    { type: 'text', text: 'Let me check.' },
    {
      type: 'tool_use',
      id: 'u1',
      name: 'mcp__afterplay__search_library',
      input: { query: 'lantern' },
    },
    {
      type: 'tool_use',
      id: 'u2',
      name: 'mcp__afterplay__add_note',
      input: { section: 'pulls_you_in', text: 'x', origin: 'talk' },
    },
  ]),
  toolResult('u1', { total: 1, games: [{ id: 'g1', title: 'Invented Lantern' }] }),
  toolResult('u2', { id: 'note-1', section: 'pulls_you_in', text: 'x' }),
  delta('Noted.'),
  assistant([{ type: 'text', text: 'Noted.' }]),
  success,
];

describe('motor local: argumentos', () => {
  it('son exactamente estos, sin credenciales ni rutas del usuario', () => {
    const args = buildClaudeArgs({
      mcpConfigPath: '/tmp/afterplay-talk-x/mcp.json',
      systemPromptPath: '/tmp/afterplay-talk-x/system-prompt.txt',
      session: { mode: 'new', id: SESSION },
      maxTurns: 12,
    });
    assert.deepEqual(args, [
      '-p',
      '--output-format',
      'stream-json',
      '--verbose',
      '--include-partial-messages',
      '--restricted',
      '--tools',
      '',
      '--strict-mcp-config',
      '--mcp-config',
      '/tmp/afterplay-talk-x/mcp.json',
      '--allowedTools',
      ALLOWED_TOOLS.join(','),
      '--permission-mode',
      'dontAsk',
      '--system-prompt-file',
      '/tmp/afterplay-talk-x/system-prompt.txt',
      '--disable-slash-commands',
      '--session-id',
      SESSION,
      '--max-turns',
      '12',
    ]);
    const joined = args.join(' ');
    assert.ok(!joined.includes(homedir()), 'ninguna ruta del usuario');
    assert.doesNotMatch(joined, /api[-_]?key|token|oauth|\.claude|credential|bypass|dangerously/i);
    assert.ok(ALLOWED_TOOLS.every((tool) => tool.startsWith('mcp__afterplay__')));
    assert.equal(ALLOWED_TOOLS.length, 26);
    assert.deepEqual(
      buildClaudeArgs({
        mcpConfigPath: 'm',
        systemPromptPath: 's',
        session: { mode: 'resume', id: SESSION },
        maxTurns: 3,
      }).slice(-4),
      ['--resume', SESSION, '--max-turns', '3'],
    );
    // Sin elección no hay --model; con un modelo elegido va su nombre completo
    // justo antes de la sesión (probado con 2.1.322, también con --resume).
    assert.equal(args.includes('--model'), false);
    const chosen = buildClaudeArgs({
      mcpConfigPath: 'm',
      systemPromptPath: 's',
      session: { mode: 'resume', id: SESSION },
      maxTurns: 3,
      model: 'claude-opus-5-5',
    });
    assert.deepEqual(chosen.slice(-6), [
      '--model',
      'claude-opus-5-5',
      '--resume',
      SESSION,
      '--max-turns',
      '3',
    ]);
    assert.equal(
      buildClaudeArgs({
        mcpConfigPath: 'm',
        systemPromptPath: 's',
        session: { mode: 'new', id: SESSION },
        maxTurns: 3,
        model: null,
      }).includes('--model'),
      false,
    );
  });

  it('el entorno del hijo no lleva la clave de API de la app', () => {
    const env = childEnv({ PATH: 'x', ANTHROPIC_API_KEY: 'k' });
    assert.deepEqual(env, { PATH: 'x' });
  });
});

describe('motor local: la web', () => {
  it('con el ajuste encendido: solo WebSearch y WebFetch de las propias, permitidas sin preguntar', () => {
    const args = buildClaudeArgs({
      mcpConfigPath: 'm',
      systemPromptPath: 's',
      session: { mode: 'new', id: SESSION },
      maxTurns: 12,
      webSearch: true,
    });
    assert.deepEqual([...CLI_WEB_TOOLS], ['WebSearch', 'WebFetch']);
    assert.equal(args[args.indexOf('--tools') + 1], 'WebSearch,WebFetch');
    assert.equal(
      args[args.indexOf('--allowedTools') + 1],
      [...ALLOWED_TOOLS, 'WebSearch', 'WebFetch'].join(','),
    );
    // Lo demás no cambia: restringido, sin preguntar, y ningún tope de búsquedas.
    assert.ok(args.includes('--restricted'));
    assert.equal(args[args.indexOf('--permission-mode') + 1], 'dontAsk');
    assert.doesNotMatch(args.join(' '), /\b(Bash|Edit|Write|Read)\b|max.uses/);
    const off = buildClaudeArgs({
      mcpConfigPath: 'm',
      systemPromptPath: 's',
      session: { mode: 'new', id: SESSION },
      maxTurns: 12,
      webSearch: false,
    });
    assert.equal(off[off.indexOf('--tools') + 1], '');
    assert.equal(off[off.indexOf('--allowedTools') + 1], ALLOWED_TOOLS.join(','));
  });

  it('con las manos apagadas, ni se permiten: el resto del conector, igual', () => {
    const args = buildClaudeArgs({
      mcpConfigPath: 'm',
      systemPromptPath: 's',
      session: { mode: 'new', id: SESSION },
      maxTurns: 12,
      actions: false,
    });
    const allowed = args[args.indexOf('--allowedTools') + 1]!.split(',');
    assert.ok(allowed.includes('mcp__afterplay__get_game'));
    for (const hand of [
      'add_to_plan',
      'pin_up_next',
      'order_up_next',
      'add_game_note',
      'propose_status',
    ]) {
      assert.ok(ALLOWED_TOOLS.includes(`mcp__afterplay__${hand}`), hand);
      assert.ok(!allowed.includes(`mcp__afterplay__${hand}`), hand);
    }
  });

  it('busca y abre una página: actividad al empezar, fuentes y nada crudo guardado', async () => {
    const { talk } = service([
      init,
      assistant([
        {
          type: 'tool_use',
          id: 'w1',
          name: 'WebSearch',
          input: { query: 'Invented Lantern DLC length' },
        },
      ]),
      {
        type: 'user',
        message: {
          role: 'user',
          content: [
            {
              type: 'tool_result',
              tool_use_id: 'w1',
              content: [
                {
                  type: 'text',
                  text: 'Web search results for query: "Invented Lantern DLC length"\n\nLinks: [{"title":"Invented Lantern guide","url":"https://www.example.com/lantern"},{"title":"Nope","url":"file:///C:/x"}]\n\nAn invented summary.',
                },
              ],
            },
          ],
        },
      },
      assistant([
        {
          type: 'tool_use',
          id: 'w2',
          name: 'WebFetch',
          input: { url: 'https://example.net/dlc', prompt: 'How long is the DLC?' },
        },
      ]),
      toolResult('w2', 'About six hours.'),
      assistant([
        {
          type: 'tool_use',
          id: 'w3',
          name: 'WebFetch',
          input: { url: 'https://example.org/broken' },
        },
      ]),
      toolResult('w3', 'Request failed', true),
      assistant([{ type: 'text', text: 'Around twenty hours with the DLC, per example.com.' }]),
      success,
    ]);
    const id = await turn(talk, 'How long with its DLC?');
    assert.equal(last().type, 'done');
    assert.deepEqual(
      events.filter((e) => e.type === 'tool').map((e) => (e.type === 'tool' ? e.summary : '')),
      [
        'Searched the web for "Invented Lantern DLC length"',
        'Read example.net',
        'Read example.org',
      ],
    );
    const saved = getConversation(fx.ctx, id)!.messages[1]!;
    assert.deepEqual(saved.toolsUsed, [
      {
        tool: 'web_search',
        summary: 'Searched the web for "Invented Lantern DLC length"',
        sources: [{ title: 'Invented Lantern guide', url: 'https://www.example.com/lantern' }],
      },
      {
        tool: 'web_fetch',
        summary: 'Read example.net',
        sources: [{ title: 'example.net', url: 'https://example.net/dlc' }],
      },
      { tool: 'web_fetch', summary: 'Read example.org (failed)' },
    ]);
    assert.doesNotMatch(JSON.stringify(saved), /An invented summary|About six hours/);
  });

  it('las páginas de WebSearch: primero lo estructurado, si no la lista tras «Links:»', () => {
    const structured = {
      tool_use_result: {
        query: 'q',
        results: [
          { tool_use_id: 'x', content: [{ title: 'A', url: 'https://a.example.com/' }] },
          'a text summary',
        ],
      },
    };
    assert.deepEqual(webPages('WebSearch', {}, structured, ''), [
      { title: 'A', url: 'https://a.example.com/' },
    ]);
    assert.deepEqual(
      webPages('WebSearch', {}, {}, 'Links: [{"title":"B","url":"https://b.example.com/"}]'),
      [{ title: 'B', url: 'https://b.example.com/' }],
    );
    assert.deepEqual(webPages('WebSearch', {}, {}, 'Links: [not json'), []);
    assert.deepEqual(webPages('WebFetch', { url: 'https://c.example.com/' }, {}, 'x'), [
      { title: null, url: 'https://c.example.com/' },
    ]);
  });
});

describe('motor local: un turno entero', () => {
  it('lanza el doble como se espera, lee el stream y guarda la conversación', async () => {
    const { talk, recorded, tempRoot } = service(FULL_TURN);
    const id = await turn(talk, 'Do I like lantern games?');
    const run = recorded();

    // Lanzado con los argumentos de buildClaudeArgs, el mensaje por stdin y en
    // una carpeta de trabajo vacía y temporal.
    assert.equal(run.args[0], '-p');
    assert.equal(run.args[run.args.indexOf('--session-id') + 1]?.length, 36);
    // El idioma, dicho otra vez junto al mensaje (con Claude Code se escapaba).
    assert.match(
      run.stdin,
      /^Today is \d{4}-\d{2}-\d{2}\.\nAnswer, and write any note or call, in the language of the player's message below, whatever the language of your notes, the library, earlier messages or web pages\.\n\nDo I like lantern games\?$/,
    );
    assert.ok(run.cwd.startsWith(tempRoot));
    assert.equal(run.inheritedApiKey, false, 'la clave de la app no llega al Claude Code');
    assert.deepEqual(run.mcpConfig, {
      mcpServers: { afterplay: { command: SPEC.command, args: SPEC.args, env: SPEC.env } },
    });
    assert.match(run.systemPrompt, /someone to talk games with/);
    // La web encendida (de serie): sus dos herramientas y la frase que las permite.
    assert.equal(run.args[run.args.indexOf('--tools') + 1], 'WebSearch,WebFetch');
    assert.match(run.systemPrompt, /you can search the web and open the pages you find/);
    // La carpeta temporal (con el secreto del conector) ya no existe.
    assert.deepEqual(readdirSync(tempRoot), []);

    assert.deepEqual(
      events.map((e) => e.type),
      ['started', 'text', 'text', 'discard', 'tool', 'tool', 'note', 'text', 'done'],
    );
    const end = last();
    assert.deepEqual(end.type === 'done' ? end.usage : null, {
      inputTokens: 100,
      outputTokens: 20,
      cacheReadTokens: 50,
      cacheWriteTokens: 10,
      costUsd: 0.0123,
    });
    const saved = getConversation(fx.ctx, id)!;
    assert.deepEqual(
      saved.messages.map((m) => [m.role, m.text]),
      [
        ['user', 'Do I like lantern games?'],
        ['assistant', 'Noted.'],
      ],
    );
    assert.deepEqual(saved.messages[1]!.toolsUsed, [
      {
        tool: 'search_library',
        summary: 'Searched the library and the Plan for "lantern"',
        games: [{ id: 'g1', title: 'Invented Lantern' }],
      },
      {
        tool: 'add_note',
        summary: 'Wrote a note',
        ref: { kind: 'note', id: 'note-1', action: 'added' },
      },
    ]);
    assert.deepEqual(saved.messages[1]!.notesUsed, ['note-1']);
    assert.equal(saved.conversation.cliSessionId, SESSION);
    assert.equal(saved.conversation.cliSessionSeen, 2);
    assert.equal(saved.conversation.engine, 'local-claude');
  });

  it('una salida real de Claude Code 2.1.322 (saneada): herramientas, texto, coste del turno y modelo', async () => {
    // Grabada de un turno real retomado (`--resume`) contra la biblioteca
    // inventada del sandbox de e2e. Saneada: sin ids de cuenta, rutas, tiempos
    // ni el texto de los bloques de pensamiento.
    const lines = JSON.parse(
      readFileSync(
        join(import.meta.dirname, 'fixtures', 'claude-cli-2.1.322-resumed-turn.json'),
        'utf8',
      ),
    ) as Record<string, unknown>[];
    const answer = lines
      .filter((line) => line.type === 'assistant')
      .flatMap((line) => (line.message as { content: { type: string; text?: string }[] }).content)
      .filter((block) => block.type === 'text')
      .map((block) => block.text!.trim())
      .filter(Boolean)
      .join('\n\n');
    const { talk } = service(lines);
    const id = await turn(talk, 'Will I like Invented Ember if I go back to it?');
    assert.deepEqual(
      events
        .filter((e) => e.type === 'tool')
        .map((e) => (e.type === 'tool' ? [e.tool, e.ok] : null)),
      [
        ['list_calls', true],
        ['taste_facts', true],
        ['record_call', true],
      ],
    );
    assert.ok(events.some((e) => e.type === 'call' && e.kind === 'recorded'));
    const streamed = events.map((e) => (e.type === 'text' ? e.delta : '')).join('');
    assert.ok(streamed.length > 100, 'el texto llega a trozos');
    const end = last();
    assert.equal(end.type, 'done');
    const usage = end.type === 'done' ? end.usage : null;
    // total_cost_usd (0.131…) es de toda la sesión; el turno costó 0.0358522.
    assert.equal(usage?.costUsd, 0.0358522);
    assert.equal(usage?.cacheReadTokens, 27_541);
    const saved = getConversation(fx.ctx, id)!;
    assert.equal(saved.messages[1]!.text, answer);
    assert.equal(saved.conversation.model, 'claude-opus-5-5');
  });

  it('el siguiente turno sigue la sesión con --resume y le repite lo que no vio', async () => {
    // Una conversación empezada con el motor de API: dos mensajes que el CLI no vio.
    const conversation = createConversation(fx.ctx, { title: 't', engine: 'api-key' });
    appendMessage(fx.ctx, conversation.id, { role: 'user', text: 'Earlier question' });
    appendMessage(fx.ctx, conversation.id, { role: 'assistant', text: 'Earlier answer' });

    const first = service([init, assistant([{ type: 'text', text: 'One.' }]), success]);
    await turn(first.talk, 'Now with Claude Code', conversation.id);
    const firstRun = first.recorded();
    assert.ok(firstRun.args.includes('--session-id'));
    assert.match(
      firstRun.stdin,
      /^Earlier in this talk:\nPlayer: Earlier question\n\nYou: Earlier answer\n\nToday is/,
    );

    const second = service([init, assistant([{ type: 'text', text: 'Two.' }]), success]);
    await turn(second.talk, 'And again', conversation.id);
    const secondRun = second.recorded();
    assert.deepEqual(
      secondRun.args.slice(
        secondRun.args.indexOf('--resume'),
        secondRun.args.indexOf('--resume') + 2,
      ),
      ['--resume', SESSION],
    );
    assert.doesNotMatch(secondRun.stdin, /Earlier in this talk/, 'ya lo vio todo');
  });
});

describe('motor local: cancelar, apagar y errores', () => {
  it('cancelar mata el proceso y guarda lo dicho', async () => {
    const { talk, recorded } = service(
      [init, delta('Thinking about'), assistant([{ type: 'text', text: 'Thinking about it' }])],
      { hang: true },
    );
    const started = talk.startTurn({ conversationId: null, text: 'go' });
    assert.ok(started.ok);
    while (!events.some((e) => e.type === 'text')) await new Promise((r) => setTimeout(r, 5));
    const pid = recorded().pid;
    talk.cancel(started.conversationId);
    await talk.idle(started.conversationId);
    assert.equal(last().type, 'cancelled');
    await new Promise((r) => setTimeout(r, 200));
    assert.throws(() => process.kill(pid, 0), 'el proceso ya no existe');
    assert.deepEqual(
      getConversation(fx.ctx, started.conversationId)!.messages.map((m) => m.text),
      ['go', 'Thinking about it'],
    );
  });

  it('apagar Talk mata el turno en marcha y luego lo rechaza todo', async () => {
    const { talk, recorded } = service([init, delta('Hm')], { hang: true });
    const started = talk.startTurn({ conversationId: null, text: 'go' });
    assert.ok(started.ok);
    while (!events.some((e) => e.type === 'text')) await new Promise((r) => setTimeout(r, 5));
    settings = { ...settings, enabled: false };
    await talk.shutdown();
    assert.equal(last().type, 'cancelled');
    await new Promise((r) => setTimeout(r, 200));
    assert.throws(() => process.kill(recorded().pid, 0));
    assert.equal(talk.startTurn({ conversationId: null, text: 'again' }).ok, false);
  });

  const failures: [string, unknown[], { exitCode?: number }, string][] = [
    [
      'sesión caducada a mitad',
      [
        init,
        { type: 'system', subtype: 'api_retry', attempt: 1, error: 'authentication_failed' },
        { type: 'result', subtype: 'error_during_execution', is_error: true, session_id: SESSION },
      ],
      { exitCode: 1 },
      'claude_signed_out',
    ],
    [
      'límite',
      [init, { type: 'system', subtype: 'api_retry', attempt: 3, error: 'rate_limit' }],
      { exitCode: 1 },
      'rate_limited',
    ],
    [
      'demasiadas vueltas',
      [init, { type: 'result', subtype: 'error_max_turns', is_error: true }],
      { exitCode: 1 },
      'too_long',
    ],
    [
      'el conector no conectó',
      [{ ...init, mcp_servers: [{ name: 'afterplay', status: 'failed' }] }],
      {},
      'connector_failed',
    ],
    ['sale sin resultado', [init], { exitCode: 3 }, 'engine_failed'],
  ];
  for (const [name, lines, options, expected] of failures) {
    it(name, async () => {
      const { talk } = service(lines, options);
      await turn(talk, 'hi');
      assert.equal(reason(), expected);
    });
  }

  it('un modelo que la cuenta no tiene: lo dice claro y no enseña el texto del CLI', async () => {
    // La forma real (Claude Code 2.1.322 con un --model inventado), saneada:
    // un mensaje «sintético» con `error: model_not_found` y un result con
    // is_error y api_error_status 404.
    const { talk, recorded } = service(
      [
        { ...init, model: 'claude-invented-model-0' },
        { type: 'system', subtype: 'status' },
        {
          type: 'assistant',
          message: {
            model: '<synthetic>',
            role: 'assistant',
            stop_reason: 'stop_sequence',
            type: 'message',
            content: [
              {
                type: 'text',
                text: "There's an issue with the selected model (claude-invented-model-0). It may not exist or you may not have access to it. Run --model to pick a different model.",
              },
            ],
          },
          parent_tool_use_id: null,
          session_id: SESSION,
          error: 'model_not_found',
          is_api_error_message: true,
          api_error_status: 404,
        },
        {
          type: 'result',
          subtype: 'success',
          is_error: true,
          api_error_status: 404,
          terminal_reason: 'api_error',
          stop_reason: 'stop_sequence',
          session_id: SESSION,
          total_cost_usd: 0,
          num_turns: 1,
          result:
            "There's an issue with the selected model (claude-invented-model-0). It may not exist or you may not have access to it. Run --model to pick a different model.",
          model_usage_since_last_result: {},
        },
      ],
      { model: 'claude-invented-model-0' },
    );
    const id = await turn(talk, 'hi');
    assert.equal(reason(), 'claude_model_rejected');
    assert.ok(recorded().args.includes('--model'));
    assert.deepEqual(
      events.filter((e) => e.type === 'model').map((e) => (e.type === 'model' ? e.model : '')),
      ['claude-invented-model-0'],
    );
    const texts = getConversation(fx.ctx, id)!.messages.map((m) => m.text);
    assert.ok(
      !texts.some((t) => t.includes('Run --model')),
      'el texto del CLI no es una respuesta',
    );
  });

  for (const [state, expected] of [
    [{ state: 'missing' }, 'claude_missing'],
    [{ state: 'signed_out', version: '2.1.300' }, 'claude_signed_out'],
    [{ state: 'too_old', version: '2.0.1', minimum: MIN_CLAUDE_VERSION }, 'claude_too_old'],
  ] as const) {
    it(`sin un Claude Code usable (${state.state}) no se lanza nada`, async () => {
      detection = { state, cli: null };
      const { talk, recorded } = service(FULL_TURN);
      await turn(talk, 'hi');
      assert.equal(reason(), expected);
      assert.throws(() => recorded(), 'el doble no llegó a ejecutarse');
    });
  }
});

describe('detección del Claude Code', () => {
  const home = join('C:', 'Users', 'player');
  it('en Windows busca claude.exe en el PATH y en ~/.local/bin; el atajo .cmd no vale', () => {
    const exe = join('C:', 'Tools', 'claude.exe');
    assert.deepEqual(
      findClaude({
        platform: 'win32',
        pathEnv: `C:\\Other;${join('C:', 'Tools')}`,
        homeDir: home,
        exists: (p) => p === exe,
      }),
      { kind: 'found', path: exe },
    );
    const local = join(home, '.local', 'bin', 'claude.exe');
    assert.deepEqual(
      findClaude({ platform: 'win32', pathEnv: '', homeDir: home, exists: (p) => p === local }),
      { kind: 'found', path: local },
    );
    const shim = join('C:', 'npm', 'claude.cmd');
    assert.deepEqual(
      findClaude({
        platform: 'win32',
        pathEnv: join('C:', 'npm'),
        homeDir: home,
        exists: (p) => p === shim,
      }),
      { kind: 'shim', path: shim },
    );
    // El paquete de npm de hoy trae el .exe nativo detrás de su claude.cmd
    // (visto en un PC real con v2.1.322): ese se lanza sin shell.
    const npmExe = join(
      'C:',
      'npm',
      'node_modules',
      '@anthropic-ai',
      'claude-code',
      'bin',
      'claude.exe',
    );
    assert.deepEqual(
      findClaude({
        platform: 'win32',
        pathEnv: join('C:', 'npm'),
        homeDir: home,
        exists: (p) => p === shim || p === npmExe,
      }),
      { kind: 'found', path: npmExe },
    );
    assert.deepEqual(
      findClaude({
        platform: 'linux',
        pathEnv: '/usr/bin',
        homeDir: '/home/p',
        exists: () => false,
      }),
      { kind: 'missing' },
    );
  });

  it('mira la versión y el código de salida de auth status, sin leer nada más', async () => {
    const calls: string[][] = [];
    const run =
      (answers: Record<string, { code: number; stdout: string }>) =>
      async (_command: string, args: readonly string[], env: NodeJS.ProcessEnv) => {
        calls.push([...args]);
        assert.equal(env.ANTHROPIC_API_KEY, undefined, 'tampoco al detectar');
        return answers[args.join(' ')] ?? { code: 1, stdout: '' };
      };
    const find = (): { kind: 'found'; path: string } => ({
      kind: 'found',
      path: '/usr/bin/claude',
    });
    const env = { PATH: '/usr/bin', ANTHROPIC_API_KEY: 'app-key' };

    const ok = await detectClaude({
      find,
      env,
      run: run({
        '--version': { code: 0, stdout: '2.1.300 (Claude Code)\n' },
        'auth status': { code: 0, stdout: '{"loggedIn":true}' },
      }),
    });
    assert.deepEqual(ok.state, { state: 'found', version: '2.1.300' });
    assert.deepEqual(calls, [['--version'], ['auth', 'status']]);

    const out = await detectClaude({
      find,
      env,
      run: run({
        '--version': { code: 0, stdout: '2.1.300 (Claude Code)' },
        'auth status': { code: 1, stdout: '' },
      }),
    });
    assert.deepEqual(out.state, { state: 'signed_out', version: '2.1.300' });
    assert.equal(out.cli, null);

    const old = await detectClaude({
      find,
      env,
      run: run({ '--version': { code: 0, stdout: '2.1.100 (Claude Code)' } }),
    });
    assert.deepEqual(old.state, {
      state: 'too_old',
      version: '2.1.100',
      minimum: MIN_CLAUDE_VERSION,
    });

    assert.deepEqual((await detectClaude({ find: () => ({ kind: 'missing' }), env })).state, {
      state: 'missing',
    });
    assert.equal(existsSync(STUB), true);
  });
});

describe('motor local: imágenes', () => {
  it('con imágenes va por stream-json: un mensaje de usuario con la imagen delante del texto', async () => {
    const cli = { ...CLI, version: '2.1.322' };
    detection = { state: { state: 'found', version: cli.version }, cli };
    const { talk, recorded } = service([
      init,
      assistant([{ type: 'text', text: 'Blue.' }]),
      success,
    ]);
    const png = makePng(6, 4);
    const added = talk.addImage(png);
    assert.ok(added.ok);
    const started = talk.startTurn({
      conversationId: null,
      text: 'What colour is it?',
      imageIds: [added.image.id],
    });
    assert.ok(started.ok, JSON.stringify(started));
    await talk.idle(started.conversationId);
    assert.equal(last().type, 'done');
    const run = recorded();
    assert.equal(run.args[run.args.indexOf('--input-format') + 1], 'stream-json');
    // Lo demás, como siempre: restringido y sin herramientas propias.
    assert.ok(run.args.includes('--restricted'));
    assert.equal(run.args[run.args.indexOf('--tools') + 1], 'WebSearch,WebFetch');
    const message = JSON.parse(run.stdin.trim()) as {
      type: string;
      message: {
        role: string;
        content: { type: string; source?: { data: string; media_type: string }; text?: string }[];
      };
    };
    assert.equal(message.type, 'user');
    assert.equal(message.message.role, 'user');
    const [image, text] = message.message.content;
    assert.equal(image?.type, 'image');
    assert.equal(image?.source?.media_type, 'image/png');
    assert.equal(image?.source?.data, Buffer.from(png).toString('base64'));
    assert.match(text?.text ?? '', /What colour is it\?$/);
  });

  it('sin imágenes, el mensaje sigue yendo como texto', async () => {
    const { talk, recorded } = service([init, assistant([{ type: 'text', text: 'Hi.' }]), success]);
    await turn(talk, 'Hello');
    assert.equal(recorded().args.includes('--input-format'), false);
  });

  it('un Claude Code sin imágenes comprobadas: lo dice y no lanza nada', async () => {
    const { talk } = service([init, success]);
    const added = talk.addImage(makePng(4, 4));
    assert.ok(added.ok);
    const started = talk.startTurn({
      conversationId: null,
      text: 'Look',
      imageIds: [added.image.id],
    });
    assert.ok(started.ok);
    await talk.idle(started.conversationId);
    assert.equal(reason(), 'claude_images_unsupported');
    const end = last();
    assert.match(end.type === 'error' ? end.message : '', /2\.1\.300/);
  });
});
