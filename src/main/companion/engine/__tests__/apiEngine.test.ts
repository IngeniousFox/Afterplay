// QUÉ BLINDA: el motor de la clave de API de punta a punta, contra un cliente
// de Anthropic FALSO (ninguna llamada sale a la red ni a ningún modelo): un
// turno con dos herramientas en paralelo y una nota escrita, la forma exacta
// de la petición (modelo, pensamiento, esfuerzo, herramientas estrictas, caché,
// historial), cada `stop_reason`, cada error tipado del SDK, la cancelación a
// mitad y Talk apagado. Datos inventados.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import Anthropic from '@anthropic-ai/sdk';
import {
  TALK_SETTINGS_DEFAULTS,
  type TalkEvent,
  type TalkSettings,
} from '../../../../shared/companion';
import { getConversation, listNotes } from '../../../db/v2/queries/companion';
import {
  openQueryDb,
  seedGame,
  type QueryFixture,
} from '../../../db/v2/queries/common/__tests__/fixtures';
import { createTalkService, titleFrom, type TalkService } from '../../service';
import { API_EFFORT, createApiEngine, type StreamMessage } from '../apiEngine';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makePng } from '../../__tests__/pngFixture';
import type { CompanionEngine } from '../types';

type Params = Anthropic.MessageCreateParamsNonStreaming;

const message = (
  content: unknown[],
  stopReason: Anthropic.Message['stop_reason'],
): Anthropic.Message =>
  ({
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: 'claude-opus-5-5',
    content,
    stop_reason: stopReason,
    stop_sequence: null,
    stop_details: null,
    usage: {
      input_tokens: 10,
      output_tokens: 5,
      cache_read_input_tokens: 3,
      cache_creation_input_tokens: 2,
    },
  }) as unknown as Anthropic.Message;

const text = (value: string): unknown => ({ type: 'text', text: value, citations: null });
const thinking = (): unknown => ({ type: 'thinking', thinking: '', signature: 'sig' });
const toolUse = (id: string, name: string, input: unknown): unknown => ({
  type: 'tool_use',
  id,
  name,
  input,
});

/** Un cliente falso: cada llamada contesta con lo siguiente del guion. */
type Step = Anthropic.Message | Error | ((signal: AbortSignal) => Promise<Anthropic.Message>);

function fakeStream(steps: Step[]): { calls: Params[]; streamFor: () => StreamMessage } {
  const calls: Params[] = [];
  return {
    calls,
    streamFor:
      () =>
      async (params, { signal, onText }) => {
        // Copia: el motor sigue añadiendo mensajes al mismo array.
        calls.push(structuredClone(params));
        const step = steps.shift();
        if (!step) throw new Error('el guion se acabó');
        if (step instanceof Error) throw step;
        const response = typeof step === 'function' ? await step(signal) : step;
        for (const block of response.content) {
          if (block.type === 'text') {
            for (const piece of block.text.match(/.{1,8}/g) ?? []) onText(piece);
          }
        }
        return response;
      },
  };
}

let fx: QueryFixture;
let settings: TalkSettings;
let events: TalkEvent[];
let apiKey: string | undefined;

beforeEach(() => {
  fx = openQueryDb();
  settings = { ...TALK_SETTINGS_DEFAULTS, enabled: true, engine: 'api-key' };
  events = [];
  apiKey = 'test-key-not-real';
});
afterEach(() => fx.close());

function service(steps: Step[]): { talk: TalkService; calls: Params[] } {
  const fake = fakeStream(steps);
  const unused: CompanionEngine = {
    kind: 'local-claude',
    runTurn: () => Promise.reject(new Error('no se usa')),
  };
  const talk = createTalkService({
    ctx: () => fx.ctx,
    settings: () => settings,
    emit: (event) => events.push(event),
    apiKeyPresent: () => Boolean(apiKey),
    localClaude: async () => ({ state: 'missing' }),
    engines: {
      'api-key': createApiEngine({
        ctx: () => fx.ctx,
        getApiKey: () => apiKey,
        getModel: () => settings.apiModel,
        streamFor: fake.streamFor,
      }),
      'local-claude': unused,
    },
  });
  return { talk, calls: fake.calls };
}

async function turn(
  talk: TalkService,
  textIn: string,
  conversationId: string | null = null,
  gameId?: string,
): Promise<string> {
  const started = talk.startTurn({ conversationId, text: textIn, gameId });
  assert.ok(started.ok, JSON.stringify(started));
  await talk.idle(started.conversationId);
  return started.conversationId;
}

const types = (): string[] => events.map((e) => e.type);
const last = (): TalkEvent => events[events.length - 1]!;

describe('motor de API: un turno entero', () => {
  it('dos herramientas en paralelo, una nota escrita, respuesta y todo guardado', async () => {
    const gameId = seedGame(fx.ctx, { title: 'Invented Lantern' });
    const { talk, calls } = service([
      message(
        [
          thinking(),
          text('Let me look.'),
          toolUse('t1', 'search_library', {
            query: 'lantern',
            status: null,
            genre: null,
            sort: 'hours',
            limit: 5,
          }),
          toolUse('t2', 'add_note', {
            section: 'pulls_you_in',
            text: 'Likes lantern-lit games.',
            origin: 'talk',
            originDetail: null,
          }),
        ],
        'tool_use',
      ),
      message([thinking(), text('You played it a lot. I noted that.')], 'end_turn'),
    ]);

    const conversationId = await turn(talk, 'Do I like lantern games?', null, gameId);

    assert.deepEqual(types(), [
      'started',
      'model',
      'text',
      'text',
      // «Let me look.» iba antes de las herramientas: no es la respuesta.
      'discard',
      'tool',
      'tool',
      'note',
      'text',
      'text',
      'text',
      'text',
      'text',
      'done',
    ]);
    const [note] = listNotes(fx.ctx);
    assert.equal(note?.text, 'Likes lantern-lit games.');
    assert.deepEqual(
      events.filter((e) => e.type === 'note'),
      [
        {
          type: 'note',
          kind: 'added',
          noteId: note!.id,
          conversationId,
          turnId: events[0]!.turnId,
        },
      ],
    );

    // Las dos respuestas de herramienta vuelven JUNTAS en un solo mensaje, y
    // la respuesta del modelo (con su bloque de pensamiento) se devuelve entera.
    const second = calls[1]!;
    const assistant = second.messages[second.messages.length - 2]!;
    assert.equal(assistant.role, 'assistant');
    assert.equal((assistant.content as { type: string }[])[0]!.type, 'thinking');
    const results = second.messages[second.messages.length - 1]!;
    assert.equal(results.role, 'user');
    assert.deepEqual(
      (results.content as Anthropic.ToolResultBlockParam[]).map((r) => [
        r.type,
        r.tool_use_id,
        r.is_error,
      ]),
      [
        ['tool_result', 't1', undefined],
        ['tool_result', 't2', undefined],
      ],
    );

    // Guardado: el mensaje del jugador y la respuesta con lo consultado.
    const saved = getConversation(fx.ctx, conversationId)!;
    assert.equal(saved.conversation.title, 'Do I like lantern games?');
    assert.equal(saved.conversation.gameId, gameId);
    assert.deepEqual(
      saved.messages.map((m) => [m.role, m.text]),
      [
        ['user', 'Do I like lantern games?'],
        ['assistant', 'You played it a lot. I noted that.'],
      ],
    );
    assert.deepEqual(saved.messages[1]!.toolsUsed, [
      {
        tool: 'search_library',
        summary: 'Searched the library and the Plan for "lantern"',
        games: [{ id: gameId, title: 'Invented Lantern' }],
      },
      {
        tool: 'add_note',
        summary: 'Wrote a note',
        ref: { kind: 'note', id: note!.id, action: 'added' },
      },
    ]);
    assert.deepEqual(saved.messages[1]!.notesUsed, [note!.id]);
    // Nada de la respuesta cruda de las herramientas en lo guardado (de los
    // juegos tocados solo van id y título, en `games`).
    assert.doesNotMatch(JSON.stringify(saved.messages), /"total":|"finishedAtLeastOnce":|"hours":/);

    const done = last();
    assert.equal(done.type, 'done');
    assert.deepEqual(done.type === 'done' ? done.usage : null, {
      inputTokens: 20,
      outputTokens: 10,
      cacheReadTokens: 6,
      cacheWriteTokens: 4,
      costUsd: null,
    });
  });

  it('la petición: modelo del ajuste, pensamiento adaptativo, esfuerzo, herramientas estrictas y caché', async () => {
    for (const model of ['claude-opus-5-5', 'claude-fable-5-2', 'claude-sonnet-5-5'] as const) {
      settings = { ...settings, apiModel: model };
      const { talk, calls } = service([message([text('Hi.')], 'end_turn')]);
      await turn(talk, 'hello');
      const params = calls[0]!;
      assert.equal(params.model, model);
      assert.deepEqual(params.thinking, { type: 'adaptive' });
      assert.equal(params.output_config?.effort, API_EFFORT[model]);
      assert.deepEqual(params.tool_choice, { type: 'auto' }, 'nunca forzada');
      assert.equal('temperature' in params, false, 'sin muestreo');
      // Las 26 de Afterplay (con las manos, de serie) y, con la web encendida (de serie), las dos de la web.
      const all = params.tools as Anthropic.ToolUnion[];
      assert.equal(all.length, 28);
      assert.deepEqual(
        all.slice(26).map((t) => ({ ...t, cache_control: undefined })),
        [
          { type: 'web_search_20260209', name: 'web_search', cache_control: undefined },
          { type: 'web_fetch_20260209', name: 'web_fetch', cache_control: undefined },
        ],
        'sin max_uses ni dominios: el tope es el del turno',
      );
      assert.deepEqual(all[all.length - 1]!.cache_control, { type: 'ephemeral' });
      const tools = all.slice(0, 26) as Anthropic.Tool[];
      // Las de consulta fuera de la base van sin esquema estricto: la API
      // admite 20 estrictas por petición. Las demás, estrictas.
      const loose = new Set([
        'search_catalog',
        'catalog_game',
        'saga',
        'coming_up',
        'achievements',
        'my_numbers',
        'propose_status',
      ]);
      assert.deepEqual(
        tools
          .filter((t) => !t.strict)
          .map((t) => t.name)
          .sort(),
        [...loose].sort(),
      );
      // Los topes documentados del «strict tool use», sumando todas las
      // herramientas: 20 estrictas, 24 opcionales y 16 con uniones. Una
      // petición real a Claude Opus 5.5 rechazó 22 uniones con un 400.
      let optional = 0;
      let unions = 0;
      const countUnions = (node: unknown): void => {
        if (Array.isArray(node)) return node.forEach(countUnions);
        if (typeof node !== 'object' || node === null) return;
        const record = node as Record<string, unknown>;
        if ('anyOf' in record || Array.isArray(record.type)) unions++;
        Object.values(record).forEach(countUnions);
      };
      assert.ok(tools.filter((t) => t.strict).length <= 20);
      for (const tool of tools) {
        assert.equal(tool.strict, loose.has(tool.name) ? undefined : true, tool.name);
        if (!tool.strict) continue;
        const schema = tool.input_schema as Record<string, unknown>;
        assert.equal(schema.additionalProperties, false, tool.name);
        const names = Object.keys(schema.properties as object);
        const required = schema.required as string[];
        assert.ok(
          required.every((name) => names.includes(name)),
          tool.name,
        );
        optional += names.length - required.length;
        countUnions(schema.properties);
        assert.doesNotMatch(
          JSON.stringify(schema),
          /minLength|maxLength|"minimum"|"maximum"|"pattern"/,
          tool.name,
        );
      }
      assert.ok(optional <= 24, `optional parameters: ${optional}`);
      assert.ok(unions <= 16, `union parameters: ${unions}`);
      assert.ok(
        tools.every((t) => t.cache_control === undefined),
        'la marca, solo en la última',
      );
      const system = params.system as Anthropic.TextBlockParam[];
      assert.equal(system.length, 2);
      assert.ok(system.every((block) => block.cache_control?.type === 'ephemeral'));
      assert.match(system[1]!.text, /notebook about this player is empty/);
      assert.doesNotMatch(system[0]!.text, /\d{4}-\d{2}-\d{2}/, 'la fecha va después del prefijo');
    }
  });

  it('el segundo turno manda el historial de las tablas y el cuaderno nuevo en el prefijo', async () => {
    const { talk, calls } = service([
      message(
        [
          toolUse('t1', 'add_note', {
            section: 'wears_you_out',
            text: 'Long intros.',
            origin: 'talk',
            originDetail: null,
          }),
        ],
        'tool_use',
      ),
      message([text('Noted.')], 'end_turn'),
      message([text('Sure.')], 'end_turn'),
    ]);
    const id = await turn(talk, 'I hate long intros');
    await turn(talk, 'What did I say?', id);
    const third = calls[2]!;
    assert.deepEqual(third.messages.slice(0, 2), [
      { role: 'user', content: 'I hate long intros' },
      { role: 'assistant', content: 'Noted.' },
    ]);
    const current = third.messages[2]!.content as Anthropic.TextBlockParam[];
    assert.match(current[0]!.text, /^Today is \d{4}-\d{2}-\d{2}\./);
    assert.equal(current[1]!.text, 'What did I say?');
    assert.match(
      (third.system as Anthropic.TextBlockParam[])[1]!.text,
      /\[wears_you_out\] Long intros\./,
    );
  });

  it('una respuesta real sin texto (Claude Opus 5.5) no deja dos mensajes del jugador seguidos', async () => {
    // La forma de un turno real, saneada: herramientas en paralelo, dos
    // bloques de pensamiento antes de record_call (el texto entre
    // herramientas vuelve como pensamiento vacío) y un end_turn solo con
    // pensamiento.
    const game = seedGame(fx.ctx, { title: 'Invented Ember' });
    const { talk, calls } = service([
      message(
        [thinking(), toolUse('a', 'search_library', { query: 'Invented Ember' })],
        'tool_use',
      ),
      message(
        [toolUse('b', 'get_game', { gameId: game }), toolUse('c', 'list_calls', { gameId: game })],
        'tool_use',
      ),
      message(
        [
          thinking(),
          thinking(),
          toolUse('d', 'record_call', {
            gameId: game,
            stance: 'unsure',
            statement: 'Could go either way.',
          }),
        ],
        'tool_use',
      ),
      message([thinking()], 'end_turn'),
      message([text('Because the start is slow.')], 'end_turn'),
    ]);
    const id = await turn(talk, 'Will I like Invented Ember?');
    assert.equal(last().type, 'done');
    const results = calls[2]!.messages[calls[2]!.messages.length - 1]!;
    assert.equal((results.content as unknown[]).length, 2, 'las dos respuestas en un mensaje');
    await turn(talk, 'How does Invented Lantern end?', id);
    const next = calls[4]!;
    assert.deepEqual(
      next.messages.map((m) => m.role),
      ['user', 'assistant', 'user'],
    );
    assert.match(String(next.messages[1]!.content), /No written answer/);
  });

  it('pause_turn sigue con la misma respuesta; refusal y max_tokens paran sin ejecutar herramientas', async () => {
    const paused = service([
      message([thinking(), text('Working')], 'pause_turn'),
      message([text(' done.')], 'end_turn'),
    ]);
    await turn(paused.talk, 'go');
    assert.equal(paused.calls.length, 2);
    assert.equal(
      paused.calls[1]!.messages[paused.calls[1]!.messages.length - 1]!.role,
      'assistant',
    );
    assert.equal(last().type, 'done');

    events = [];
    const refused = service([message([text('No.')], 'refusal')]);
    await turn(refused.talk, 'x');
    assert.deepEqual(
      {
        type: last().type,
        reason: last().type === 'error' ? (last() as { reason: string }).reason : null,
      },
      { type: 'error', reason: 'refused' },
    );

    events = [];
    const cut = service([
      message(
        [
          toolUse('t1', 'add_note', {
            section: 'pulls_you_in',
            text: 'cut',
            origin: 'talk',
            originDetail: null,
          }),
        ],
        'max_tokens',
      ),
    ]);
    await turn(cut.talk, 'y');
    assert.equal(last().type, 'error');
    assert.equal(listNotes(fx.ctx).length, 0, 'una herramienta cortada no se ejecuta');
  });
});

describe('motor de API: la web (herramientas de servidor, respuestas inventadas)', () => {
  const serverUse = (id: string, name: 'web_search' | 'web_fetch', input: unknown): unknown => ({
    type: 'server_tool_use',
    id,
    name,
    input,
    caller: { type: 'direct' },
  });
  const searchResult = (id: string, pages: { title: string; url: string }[]): unknown => ({
    type: 'web_search_tool_result',
    tool_use_id: id,
    caller: { type: 'direct' },
    content: pages.map((page) => ({
      type: 'web_search_result',
      title: page.title,
      url: page.url,
      encrypted_content: 'opaque',
      page_age: null,
    })),
  });
  const searchError = (id: string): unknown => ({
    type: 'web_search_tool_result',
    tool_use_id: id,
    caller: { type: 'direct' },
    content: { type: 'web_search_tool_result_error', error_code: 'unavailable' },
  });
  const fetchResult = (id: string, url: string, title: string): unknown => ({
    type: 'web_fetch_tool_result',
    tool_use_id: id,
    caller: { type: 'direct' },
    content: {
      type: 'web_fetch_result',
      url,
      retrieved_at: null,
      content: {
        type: 'document',
        title,
        citations: null,
        source: { type: 'text', media_type: 'text/plain', data: 'An invented page.' },
      },
    },
  });
  const cited = (value: string, url: string, title: string): unknown => ({
    type: 'text',
    text: value,
    citations: [
      {
        type: 'web_search_result_location',
        url,
        title,
        cited_text: 'An invented sentence.',
        encrypted_index: 'opaque',
      },
    ],
  });

  it('busca y abre una página: actividad al empezar, fuentes saneadas y respuesta entera devuelta', async () => {
    const paused = message(
      [
        thinking(),
        serverUse('s1', 'web_search', { query: 'Invented Lantern length with DLC' }),
        searchResult('s1', [
          { title: 'Invented Lantern guide', url: 'https://www.example.com/lantern' },
          { title: 'Unrelated page', url: 'https://example.org/other' },
          { title: 'Bad scheme', url: 'javascript:alert(1)' },
        ]),
        serverUse('s2', 'web_search', { query: 'Invented Lantern expansion' }),
        searchError('s2'),
      ],
      'pause_turn',
    );
    const answer = message(
      [
        serverUse('f1', 'web_fetch', { url: 'https://example.net/lantern-dlc' }),
        fetchResult('f1', 'https://example.net/lantern-dlc', 'Invented Lantern DLC notes'),
        text('About twenty hours with the expansion, '),
        cited(
          'according to example.com.',
          'https://www.example.com/lantern',
          'Invented Lantern guide',
        ),
      ],
      'end_turn',
    );
    // Un cliente que también cuenta cada bloque al completarse, como el SDK.
    const calls: Params[] = [];
    const steps = [paused, answer];
    const streamFor =
      (): StreamMessage =>
      async (params, { onText, onBlock }) => {
        calls.push(structuredClone(params));
        const response = steps.shift()!;
        for (const block of response.content) {
          if (block.type === 'text') onText(block.text);
          onBlock?.(block);
        }
        return response;
      };
    const talk = createTalkService({
      ctx: () => fx.ctx,
      settings: () => settings,
      emit: (event) => events.push(event),
      apiKeyPresent: () => true,
      localClaude: async () => ({ state: 'missing' }),
      engines: {
        'api-key': createApiEngine({
          ctx: () => fx.ctx,
          getApiKey: () => apiKey,
          getModel: () => settings.apiModel,
          streamFor,
        }),
        'local-claude': { kind: 'local-claude', runTurn: () => Promise.reject(new Error('no')) },
      },
    });
    const id = await turn(talk, 'How long is Invented Lantern with its DLC?');
    assert.equal(last().type, 'done');

    // Cada llamada se cuenta UNA vez (en vivo), aunque vuelva en la respuesta entera.
    assert.deepEqual(
      events.filter((e) => e.type === 'tool').map((e) => (e.type === 'tool' ? e.summary : '')),
      [
        'Searched the web for "Invented Lantern length with DLC"',
        'Searched the web for "Invented Lantern expansion"',
        'Read example.net',
      ],
    );
    // pause_turn: la respuesta vuelve tal cual, sin un «Continue» del jugador.
    assert.equal(calls.length, 2);
    const resent = calls[1]!.messages[calls[1]!.messages.length - 1]!;
    assert.equal(resent.role, 'assistant');
    assert.deepEqual(resent.content, paused.content);

    const saved = getConversation(fx.ctx, id)!.messages[1]!;
    assert.equal(saved.text, 'About twenty hours with the expansion, according to example.com.');
    assert.deepEqual(saved.toolsUsed, [
      {
        tool: 'web_search',
        summary: 'Searched the web for "Invented Lantern length with DLC"',
        // Solo la que citó; la de otro esquema, nunca.
        sources: [{ title: 'Invented Lantern guide', url: 'https://www.example.com/lantern' }],
      },
      { tool: 'web_search', summary: 'Searched the web for "Invented Lantern expansion" (failed)' },
      {
        tool: 'web_fetch',
        summary: 'Read example.net',
        sources: [{ title: 'Invented Lantern DLC notes', url: 'https://example.net/lantern-dlc' }],
      },
    ]);
    assert.doesNotMatch(JSON.stringify(saved), /encrypted|opaque|An invented page/);
  });

  it('sin citas, la búsqueda se queda con lo que encontró (con tope)', async () => {
    const pages = Array.from({ length: 9 }, (_, i) => ({
      title: `Invented page ${i}`,
      url: `https://example.com/${i}`,
    }));
    const { talk } = service([
      message(
        [serverUse('s1', 'web_search', { query: 'x' }), searchResult('s1', pages), text('Hm.')],
        'end_turn',
      ),
    ]);
    const id = await turn(talk, 'look it up');
    const [search] = getConversation(fx.ctx, id)!.messages[1]!.toolsUsed!;
    assert.equal(search!.sources?.length, 5);
  });

  it('con la web apagada: ni herramientas de la web ni la frase que las permite', async () => {
    settings = { ...settings, webSearch: false };
    const { talk, calls } = service([message([text('I cannot look that up.')], 'end_turn')]);
    await turn(talk, 'search the web');
    const tools = calls[0]!.tools as Anthropic.ToolUnion[];
    assert.equal(tools.length, 26);
    assert.ok(tools.every((t) => !('type' in t) || !String(t.type).startsWith('web_')));
    assert.deepEqual(tools[25]!.cache_control, { type: 'ephemeral' });
    const system = calls[0]!.system as Anthropic.TextBlockParam[];
    assert.match(system[0]!.text, /You cannot browse the web/);
    assert.doesNotMatch(system[0]!.text, /you can search the web/);
  });

  it('con las manos apagadas: ni sus herramientas ni la frase que las permite', async () => {
    settings = { ...settings, actions: false };
    const { talk, calls } = service([message([text('You can do that yourself.')], 'end_turn')]);
    await turn(talk, 'add it to my plan');
    const names = (calls[0]!.tools as Anthropic.Tool[]).map((t) => t.name);
    for (const hand of [
      'add_to_plan',
      'pin_up_next',
      'order_up_next',
      'add_game_note',
      'propose_status',
    ]) {
      assert.ok(!names.includes(hand), hand);
    }
    const system = calls[0]!.system as Anthropic.TextBlockParam[];
    assert.match(system[0]!.text, /You cannot change anything in Afterplay/);
    assert.doesNotMatch(system[0]!.text, /add_to_plan/);
  });

  it('el mismo ajuste da la misma petición, byte a byte (la caché del prefijo)', async () => {
    const a = service([message([text('a')], 'end_turn')]);
    await turn(a.talk, 'one');
    const b = service([message([text('b')], 'end_turn')]);
    await turn(b.talk, 'two');
    assert.equal(JSON.stringify(a.calls[0]!.tools), JSON.stringify(b.calls[0]!.tools));
    assert.equal(JSON.stringify(a.calls[0]!.system), JSON.stringify(b.calls[0]!.system));
  });
});

describe('motor de API: errores con motivo', () => {
  const cases: [string, Error, string][] = [
    [
      'clave rechazada',
      new Anthropic.AuthenticationError(401, undefined, 'bad', new Headers()),
      'bad_key',
    ],
    [
      'sin permiso',
      new Anthropic.PermissionDeniedError(403, undefined, 'no', new Headers()),
      'bad_key',
    ],
    ['límite', new Anthropic.RateLimitError(429, undefined, 'slow', new Headers()), 'rate_limited'],
    [
      'saturada',
      Anthropic.APIError.generate(529, undefined, 'overloaded', new Headers()),
      'overloaded',
    ],
    ['red', new Anthropic.APIConnectionError({ message: 'offline' }), 'network'],
    // TLK-H11: la red que se cae a mitad llega cruda, no como APIConnectionError.
    [
      'red cortada a mitad (undici)',
      Object.assign(new TypeError('terminated'), {
        cause: Object.assign(new Error('other side closed'), { code: 'UND_ERR_SOCKET' }),
      }),
      'network',
    ],
    [
      'red cortada a mitad (Node)',
      Object.assign(new Error('read'), { code: 'ECONNRESET' }),
      'network',
    ],
    ['rechazo', new Anthropic.BadRequestError(400, undefined, 'bad', new Headers()), 'rejected'],
    ['otra cosa', new Error('boom'), 'engine_failed'],
  ];
  for (const [name, error, reason] of cases) {
    it(name, async () => {
      const { talk } = service([error]);
      const id = await turn(talk, 'hi');
      const end = last();
      assert.equal(end.type, 'error');
      assert.equal(end.type === 'error' ? end.reason : null, reason);
      // El mensaje del jugador queda guardado aunque falle.
      assert.equal(getConversation(fx.ctx, id)!.messages.length, 1);
    });
  }

  it('TLK-H11: la red se corta a mitad: dice que fue la conexión y guarda lo que llegó', async () => {
    const { talk } = service([
      message([text('First part.'), toolUse('t1', 'plan', { limit: 5 })], 'tool_use'),
      Object.assign(new TypeError('terminated'), {
        cause: Object.assign(new Error('other side closed'), { code: 'UND_ERR_SOCKET' }),
      }),
    ]);
    const id = await turn(talk, 'go');
    const end = last();
    assert.equal(end.type === 'error' ? end.reason : null, 'network');
    const saved = getConversation(fx.ctx, id)!;
    assert.deepEqual(
      saved.messages.map((m) => [m.role, m.text, m.endedAs]),
      [
        ['user', 'go', null],
        ['assistant', 'First part.', 'failed'],
      ],
    );
    assert.deepEqual(
      saved.messages[1]!.toolsUsed?.map((tool) => tool.tool),
      ['plan'],
      'y lo que consultó',
    );
  });

  it('sin clave no llama a nadie', async () => {
    apiKey = undefined;
    const { talk, calls } = service([]);
    await turn(talk, 'hi');
    assert.equal(calls.length, 0);
    assert.equal(
      last().type === 'error' ? last().type && (last() as { reason: string }).reason : null,
      'no_key',
    );
  });
});

describe('cancelar y Talk apagado', () => {
  const hanging = (): Step => (signal) =>
    new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Anthropic.APIUserAbortError()));
    });

  it('cancelar a mitad corta la petición, guarda lo dicho y avisa', async () => {
    const { talk } = service([
      message([text('First part.'), toolUse('t1', 'plan', { limit: 5 })], 'tool_use'),
      hanging(),
    ]);
    const started = talk.startTurn({ conversationId: null, text: 'go' });
    assert.ok(started.ok);
    while (!events.some((e) => e.type === 'tool')) await new Promise((r) => setTimeout(r, 1));
    assert.equal(
      talk.startTurn({ conversationId: started.conversationId, text: 'more' }).ok,
      false,
      'un turno a la vez',
    );
    assert.equal(talk.cancel(started.conversationId), true);
    await talk.idle(started.conversationId);
    assert.equal(last().type, 'cancelled');
    const saved = getConversation(fx.ctx, started.conversationId)!;
    assert.deepEqual(
      saved.messages.map((m) => m.text),
      ['go', 'First part.'],
    );
  });

  it('con Talk apagado se rechaza todo, y apagarlo mata el turno en marcha', async () => {
    const { talk } = service([hanging()]);
    const started = talk.startTurn({ conversationId: null, text: 'go' });
    assert.ok(started.ok);
    settings = { ...settings, enabled: false };
    await talk.shutdown();
    assert.equal(last().type, 'cancelled');
    for (const refusal of [
      talk.startTurn({ conversationId: null, text: 'again' }),
      talk.listConversations(),
      talk.getConversation(started.conversationId),
    ]) {
      assert.deepEqual(refusal, {
        ok: false,
        reason: 'talk_off',
        message: 'Talk is turned off on this PC.',
      });
    }
    const status = await talk.status();
    assert.equal(status.enabled, false);
    assert.equal(status.localClaude, null, 'apagado no mira ni el Claude Code local');
  });
});

describe('títulos', () => {
  it('salen del primer mensaje, en una línea y cortos', () => {
    assert.equal(titleFrom('  What should\nI play   next? '), 'What should I play next?');
    const long = titleFrom('word '.repeat(40));
    assert.ok(long.length <= 60);
    assert.ok(long.endsWith('…'));
  });
});

describe('motor de API: imágenes', () => {
  let imagesDir: string;
  beforeEach(() => {
    imagesDir = mkdtempSync(join(tmpdir(), 'afterplay-talk-images-test-'));
  });
  afterEach(() => rmSync(imagesDir, { recursive: true, force: true }));

  const withImages = (steps: Step[]): { talk: TalkService; calls: Params[] } => {
    const fake = fakeStream(steps);
    const talk = createTalkService({
      ctx: () => fx.ctx,
      settings: () => settings,
      emit: (event) => events.push(event),
      apiKeyPresent: () => true,
      localClaude: async () => ({ state: 'missing' }),
      images: { dir: () => imagesDir, src: (path) => `afterplay-image://local/${path}` },
      engines: {
        'api-key': createApiEngine({
          ctx: () => fx.ctx,
          getApiKey: () => apiKey,
          getModel: () => settings.apiModel,
          streamFor: fake.streamFor,
        }),
        'local-claude': { kind: 'local-claude', runTurn: () => Promise.reject(new Error('no')) },
      },
    });
    return { talk, calls: fake.calls };
  };

  it('la imagen va delante del texto; en el turno siguiente sigue en el historial; sin texto también vale', async () => {
    const { talk, calls } = withImages([
      message([text('A blue square.')], 'end_turn'),
      message([text('It was blue.')], 'end_turn'),
    ]);
    const png = makePng(8, 8);
    const added = talk.addImage(png);
    assert.ok(added.ok);
    assert.match(added.image.src, /^afterplay-image:\/\/local\//);
    const started = talk.startTurn({ conversationId: null, text: '', imageIds: [added.image.id] });
    assert.ok(started.ok, JSON.stringify(started));
    await talk.idle(started.conversationId);
    assert.equal(last().type, 'done');

    const first = calls[0]!.messages.at(-1)!;
    const blocks = first.content as Anthropic.ContentBlockParam[];
    assert.equal(blocks[0]!.type, 'image');
    assert.deepEqual((blocks[0] as Anthropic.ImageBlockParam).source, {
      type: 'base64',
      media_type: 'image/png',
      data: Buffer.from(png).toString('base64'),
    });
    assert.equal(blocks[1]!.type, 'text', 'después, el contexto del turno');
    assert.equal(blocks.length, 2, 'sin texto del jugador, ningún bloque vacío');

    await turn(talk, 'What colour was it?', started.conversationId);
    const history = calls[1]!.messages;
    const firstUser = history[0]!.content as Anthropic.ContentBlockParam[];
    assert.equal(firstUser[0]!.type, 'image', 'la imagen del primer turno sigue en el historial');
    assert.equal(history.at(-1)!.role, 'user');

    // Guardada con su mensaje y vista con su dirección local al reabrir.
    const detail = talk.getConversation(started.conversationId);
    assert.ok(detail && 'messages' in detail);
    const sent = detail.messages[0]!;
    assert.equal(sent.text, '');
    assert.equal(sent.attachments?.[0]?.id, added.image.id);
    assert.match(sent.attachments?.[0]?.src ?? '', /\.png$/);
    assert.equal(detail.conversation.title, 'A picture');
  });

  it('una imagen que ya no está en disco se dice con una línea, sin romper el turno', async () => {
    const { talk, calls } = withImages([message([text('Ok.')], 'end_turn')]);
    const added = talk.addImage(makePng(4, 4));
    assert.ok(added.ok);
    rmSync(join(imagesDir, added.image.fileName));
    const started = talk.startTurn({
      conversationId: null,
      text: 'Look',
      imageIds: [added.image.id],
    });
    assert.ok(started.ok);
    await talk.idle(started.conversationId);
    const blocks = calls[0]!.messages.at(-1)!.content as Anthropic.ContentBlockParam[];
    assert.equal(blocks[0]!.type, 'text');
    assert.match((blocks[0] as Anthropic.TextBlockParam).text, /no longer on this PC/);
  });

  it('pendientes que no existen o de más: se rechaza sin empezar nada', () => {
    const { talk } = withImages([]);
    const missing = talk.startTurn({ conversationId: null, text: 'x', imageIds: ['nope'] });
    assert.deepEqual(missing.ok ? null : missing.reason, 'image_missing');
    assert.equal(talk.addImage(Buffer.from('not a picture')).ok, false);
  });
});
