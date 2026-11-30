// QUE BLINDA: el intérprete de «Ask your library» sin salir a la red. Una
// frase sin clave no llama a nadie; la petición lleva solo la frase, los
// géneros y el año (nunca la biblioteca), con Haiku, salidas estructuradas,
// 8 s de tope y sin reintentos; la misma frase dos veces se responde de la
// caché; y cada fallo (JSON roto, esquema incumplido, rechazo, red, timeout)
// vuelve como un error con nombre, nunca como excepción.
//
// QUE ES REAL Y QUE ES DOBLE: el cliente de Anthropic es un doble
// (`createFor`) que devuelve mensajes fabricados a mano; el resto es real.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import Anthropic from '@anthropic-ai/sdk';
import {
  EMPTY_LIBRARY_QUERY,
  EMPTY_LIBRARY_QUERY_WIRE,
  LIBRARY_QUERY_JSON_SCHEMA,
} from '../../../shared/askLibrary';
import { ASK_TIMEOUT_MS, SYSTEM_PROMPT, createInterpreter, type CreateMessage } from '../interpret';

const message = (
  text: string,
  stopReason: Anthropic.Message['stop_reason'] = 'end_turn',
): Anthropic.Message =>
  ({
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: 'claude-haiku-5-5',
    content: [
      { type: 'thinking', thinking: '', signature: 'x' },
      { type: 'text', text, citations: null },
    ],
    stop_reason: stopReason,
    stop_sequence: null,
    usage: { input_tokens: 1, output_tokens: 1 },
  }) as unknown as Anthropic.Message;

type Call = { params: Anthropic.MessageCreateParamsNonStreaming; options: unknown };

const fakeClient = (
  respond: () => Promise<Anthropic.Message>,
): { calls: Call[]; createFor: (apiKey: string) => CreateMessage } => {
  const calls: Call[] = [];
  return {
    calls,
    createFor: () => (params, options) => {
      calls.push({ params, options });
      return respond();
    },
  };
};

const REQUEST = { text: 'cosy games under 5 hours', genres: ['Simulator', 'Puzzle'] };
// Lo que contesta el modelo con salidas estructuradas: la forma del cable.
const GOOD = JSON.stringify({
  ...EMPTY_LIBRARY_QUERY_WIRE,
  genres: ['Simulator'],
  hltbMain: { atLeast: null, under: 5 },
});
// La misma respuesta en la forma interna (con null), que el modo de JSON a
// secas también puede devolver.
const GOOD_INTERNAL = JSON.stringify({
  ...EMPTY_LIBRARY_QUERY,
  genres: ['Simulator'],
  hltbMain: { atLeast: null, under: 5 },
});

describe('createInterpreter', () => {
  it('sin clave no llama a la API', async () => {
    const client = fakeClient(async () => message(GOOD));
    const interpreter = createInterpreter({
      getApiKey: () => undefined,
      createFor: client.createFor,
    });
    assert.deepEqual(await interpreter.interpret(REQUEST), { ok: false, error: 'no-key' });
    assert.equal(client.calls.length, 0);
  });

  it('manda solo la frase, los géneros y el año, con Haiku, 8 s y sin reintentos', async () => {
    const client = fakeClient(async () => message(GOOD));
    const interpreter = createInterpreter({
      getApiKey: () => 'test-key',
      createFor: client.createFor,
      now: () => new Date(2026, 10, 22),
    });
    const result = await interpreter.interpret(REQUEST);
    assert.ok(result.ok);
    assert.deepEqual(result.query, {
      ...EMPTY_LIBRARY_QUERY,
      genres: ['Simulator'],
      hltbMain: { atLeast: null, under: 5 },
    });

    assert.equal(client.calls.length, 1);
    const [{ params, options }] = client.calls;
    assert.equal(params.model, 'claude-haiku-5-5');
    assert.equal(params.output_config?.effort, 'low');
    assert.equal(params.output_config?.format?.type, 'json_schema');
    assert.equal(params.output_config?.format?.schema, LIBRARY_QUERY_JSON_SCHEMA);
    assert.deepEqual(options, { timeout: ASK_TIMEOUT_MS, maxRetries: 0 });
    assert.equal(ASK_TIMEOUT_MS, 8_000);
    assert.equal(params.messages.length, 1);
    const content = params.messages[0].content as string;
    assert.match(content, /Current year: 2026/);
    assert.match(content, /Genres in the collection: Simulator, Puzzle/);
    assert.match(content, /<request>cosy games under 5 hours<\/request>/);
  });

  it('responde de la caché la misma frase (sin importar mayúsculas ni espacios)', async () => {
    const client = fakeClient(async () => message(GOOD));
    const interpreter = createInterpreter({ getApiKey: () => 'k', createFor: client.createFor });
    const first = await interpreter.interpret(REQUEST);
    const second = await interpreter.interpret({
      ...REQUEST,
      text: '  Cosy games   UNDER 5 hours ',
    });
    assert.ok(first.ok && second.ok);
    assert.equal(first.cached, false);
    assert.equal(second.cached, true);
    assert.equal(client.calls.length, 1);
  });

  it('dos preguntas iguales a la vez comparten una sola llamada', async () => {
    const client = fakeClient(async () => message(GOOD));
    const interpreter = createInterpreter({ getApiKey: () => 'k', createFor: client.createFor });
    await Promise.all([interpreter.interpret(REQUEST), interpreter.interpret(REQUEST)]);
    assert.equal(client.calls.length, 1);
  });

  it('no guarda en caché los fallos', async () => {
    let reply = 'not json';
    const client = fakeClient(async () => message(reply));
    const interpreter = createInterpreter({ getApiKey: () => 'k', createFor: client.createFor });
    assert.deepEqual(await interpreter.interpret(REQUEST), { ok: false, error: 'invalid' });
    reply = GOOD;
    assert.equal((await interpreter.interpret(REQUEST)).ok, true);
    assert.equal(client.calls.length, 2);
  });

  it('si la API rechaza el formato estructurado, repite una vez pidiendo JSON a secas', async () => {
    // El JSON a secas no lo ata el esquema: vale en la forma del cable y en la
    // interna, y las dos dan el mismo filtro.
    for (const reply of [GOOD, GOOD_INTERNAL]) {
      let first = true;
      const client = fakeClient(async () => {
        if (first) {
          first = false;
          throw new Anthropic.BadRequestError(
            400,
            undefined,
            'output_config.format not supported',
            new Headers(),
          );
        }
        return message('```json\n' + reply + '\n```');
      });
      const interpreter = createInterpreter({ getApiKey: () => 'k', createFor: client.createFor });
      const result = await interpreter.interpret(REQUEST);
      assert.ok(result.ok);
      assert.deepEqual(result.query, {
        ...EMPTY_LIBRARY_QUERY,
        genres: ['Simulator'],
        hltbMain: { atLeast: null, under: 5 },
      });
      assert.equal(client.calls.length, 2);
      assert.ok(client.calls[0].params.output_config?.format);
      assert.equal(client.calls[1].params.output_config?.format, undefined);
    }
  });

  it('el prompt describe la forma del cable, no la interna', () => {
    assert.doesNotMatch(SYSTEM_PROMPT, /use null or an empty list/);
    assert.match(SYSTEM_PROMPT, /"none" for sort/);
    assert.match(SYSTEM_PROMPT, /an empty string for titleContains and unsupported/);
    assert.match(SYSTEM_PROMPT, /0 for minRating and limit/);
  });

  it('cada fallo vuelve con su nombre', async () => {
    const cases: [() => Promise<Anthropic.Message>, string][] = [
      [async () => message('cosy games under five hours'), 'invalid'],
      [async () => message('[1, 2]'), 'invalid'],
      [async () => message('', 'refusal'), 'refused'],
      [async () => message('{"scope":', 'max_tokens'), 'invalid'],
      [
        async () => {
          throw new Anthropic.APIConnectionTimeoutError();
        },
        'timeout',
      ],
      [
        async () => {
          throw new Anthropic.APIConnectionError({ message: 'offline' });
        },
        'network',
      ],
    ];
    for (const [respond, error] of cases) {
      const client = fakeClient(respond);
      const interpreter = createInterpreter({ getApiKey: () => 'k', createFor: client.createFor });
      assert.deepEqual(await interpreter.interpret(REQUEST), { ok: false, error });
    }
  });
});
