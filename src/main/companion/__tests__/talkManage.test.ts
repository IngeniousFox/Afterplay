import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  TALK_SETTINGS_DEFAULTS,
  TALK_TITLE_MAX,
  type TalkEvent,
  type TalkSettings,
} from '../../../shared/companion';
import { addNote, getConversation, listNotes } from '../../db/v2/queries/companion';
import { openQueryDb, type QueryFixture } from '../../db/v2/queries/common/__tests__/fixtures';
import { TurnCancelled, type CompanionEngine, type TurnInput } from '../engine/types';
import { cleanTitle, createTalkService, type TalkService } from '../service';

// Buscar, renombrar y borrar desde el servicio de Talk, con un motor FALSO
// que contesta cuando el test lo dice (nada sale a la red ni a ningún
// modelo). Lo delicado: borrar con un turno en marcha, y que el final tardío
// de ese turno no vuelva a escribir en la conversación borrada. Datos inventados.

let fx: QueryFixture;
let settings: TalkSettings;
let events: TalkEvent[];
beforeEach(() => {
  fx = openQueryDb();
  settings = { ...TALK_SETTINGS_DEFAULTS, enabled: true, engine: 'api-key' };
  events = [];
});
afterEach(() => fx.close());

/** Un motor que espera a que el test lo suelte (o a que lo cancelen). */
function heldEngine(): {
  engine: CompanionEngine;
  release: (text: string) => void;
  /** Termina sin mirar la señal: como un motor que no se entera de la cancelación. */
  ignoreAbort: boolean;
  seen: TurnInput[];
} {
  let resolveTurn: ((text: string) => void) | null = null;
  const held = {
    ignoreAbort: false,
    seen: [] as TurnInput[],
    release: (text: string) => resolveTurn?.(text),
    engine: {
      kind: 'api-key',
      runTurn: (input: TurnInput) =>
        new Promise((resolve, reject) => {
          held.seen.push(input);
          input.emit({ type: 'text', delta: 'Parcial ' });
          resolveTurn = (text) =>
            resolve({
              text,
              toolsUsed: [],
              notesUsed: [],
              usage: null,
              model: 'fake',
              cliSessionId: 'session-not-real',
            });
          input.signal.addEventListener('abort', () => {
            if (!held.ignoreAbort) reject(new TurnCancelled('Parcial '));
          });
        }),
    } as CompanionEngine,
  };
  return held;
}

function service(engine: CompanionEngine, followed: string[][] = []): TalkService {
  return createTalkService({
    ctx: () => fx.ctx,
    settings: () => settings,
    emit: (event) => events.push(event),
    apiKeyPresent: () => true,
    localClaude: async () => ({ state: 'missing' }),
    engines: { 'api-key': engine, 'local-claude': engine },
    prepareTurn: () => [
      { id: 'call-1', gameTitle: 'Invented Kiln', statement: 'x', resolutionText: 'y' },
    ],
    followedUp: (callIds) => followed.push([...callIds]),
  });
}

const rawCount = (table: string, conversationId: string, column = 'conversationId'): number =>
  (
    fx.local.db.$client
      .prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${column} = ?`)
      .get(conversationId) as { n: number }
  ).n;

describe('borrar con un turno en marcha', () => {
  it('lo cancela y el final de la cancelación no escribe nada', async () => {
    const held = heldEngine();
    const talk = service(held.engine);
    const started = talk.startTurn({ conversationId: null, text: 'Hola' });
    assert.ok(started.ok);
    addNote(fx.ctx, {
      text: 'Una nota que se queda.',
      section: 'where_you_are',
      originKind: 'talk',
    });

    assert.equal(talk.deleteConversation(started.conversationId), true);
    await talk.idle(started.conversationId);

    assert.equal(getConversation(fx.ctx, started.conversationId), null);
    assert.equal(rawCount('local_talk_messages', started.conversationId), 0, 'sin huérfanos');
    assert.equal(rawCount('local_talk_conversations', started.conversationId, 'id'), 0);
    assert.equal(listNotes(fx.ctx).length, 1, 'el cuaderno se queda');
    const last = events[events.length - 1];
    assert.deepEqual(
      { type: last?.type, messageId: last?.type === 'cancelled' ? last.messageId : undefined },
      { type: 'cancelled', messageId: null },
    );
    const again = talk.startTurn({ conversationId: started.conversationId, text: 'Sigo' });
    assert.deepEqual(again.ok ? null : again.reason, 'not_found');
  });

  it('un motor que acaba tarde (sin hacer caso a la señal) tampoco escribe', async () => {
    const held = heldEngine();
    held.ignoreAbort = true;
    const followed: string[][] = [];
    const talk = service(held.engine, followed);
    const started = talk.startTurn({ conversationId: null, text: 'Hola' });
    assert.ok(started.ok);

    assert.equal(talk.deleteConversation(started.conversationId), true);
    held.release('Respuesta tardía');
    await talk.idle(started.conversationId);

    assert.equal(rawCount('local_talk_messages', started.conversationId), 0);
    assert.equal(rawCount('local_talk_conversations', started.conversationId, 'id'), 0);
    assert.deepEqual(followed, [], 'los fallos siguen sin hablarse');
    assert.equal(events[events.length - 1]?.type, 'done');
  });

  it('sin turno: borra y devuelve false si no existía', async () => {
    const held = heldEngine();
    const talk = service(held.engine);
    const started = talk.startTurn({ conversationId: null, text: 'Hola' });
    assert.ok(started.ok);
    held.release('Hola a ti');
    await talk.idle(started.conversationId);
    assert.equal(getConversation(fx.ctx, started.conversationId)?.messages.length, 2);
    assert.equal(talk.deleteConversation(started.conversationId), true);
    assert.equal(talk.deleteConversation(started.conversationId), false);
  });
});

describe('renombrar', () => {
  it('limpia espacios, recorta al tope, rechaza vacío y no reordena', async () => {
    const held = heldEngine();
    const talk = service(held.engine);
    const first = talk.startTurn({ conversationId: null, text: 'Primera' });
    assert.ok(first.ok);
    held.release('ok');
    await talk.idle(first.conversationId);
    fx.wall.advance(60_000);
    const second = talk.startTurn({ conversationId: null, text: 'Segunda' });
    assert.ok(second.ok);
    held.release('ok');
    await talk.idle(second.conversationId);
    fx.wall.advance(60_000);

    const renamed = talk.renameConversation(first.conversationId, '  El   faro\n de  noche ');
    assert.ok(renamed && !('ok' in renamed));
    assert.equal(renamed.title, 'El faro de noche');
    const list = talk.listConversations();
    assert.ok(Array.isArray(list));
    assert.deepEqual(
      list.map((c) => c.id),
      [second.conversationId, first.conversationId],
    );

    const long = talk.renameConversation(first.conversationId, 'palabra '.repeat(30));
    assert.ok(long && !('ok' in long));
    assert.ok(long.title.length <= TALK_TITLE_MAX);
    assert.ok(long.title.endsWith('…'));

    assert.deepEqual(talk.renameConversation(first.conversationId, '  \n '), {
      ok: false,
      reason: 'empty',
      message: 'A talk needs a title.',
    });
    assert.equal(talk.renameConversation('no-existe', 'x'), null);
  });

  it('el recorte no parte un emoji', () => {
    const title = cleanTitle(`${'a'.repeat(TALK_TITLE_MAX - 2)}🎮🎮🎮`);
    assert.ok(title);
    assert.doesNotMatch(title, /[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
  });
});

describe('con Talk apagado', () => {
  it('todo se rechaza con talk_off y no se toca nada', async () => {
    const held = heldEngine();
    const talk = service(held.engine);
    const started = talk.startTurn({ conversationId: null, text: 'Hola' });
    assert.ok(started.ok);
    held.release('ok');
    await talk.idle(started.conversationId);
    settings = { ...settings, enabled: false };
    for (const answer of [
      talk.searchConversations('hola'),
      talk.renameConversation(started.conversationId, 'Otro'),
      talk.deleteConversation(started.conversationId),
      talk.starters(),
    ]) {
      assert.deepEqual(answer, {
        ok: false,
        reason: 'talk_off',
        message: 'Talk is turned off on this PC.',
      });
    }
    assert.ok(getConversation(fx.ctx, started.conversationId));
  });
});

describe('buscar desde el servicio', () => {
  it('devuelve el resumen de la lista con lo encontrado', async () => {
    const held = heldEngine();
    const talk = service(held.engine);
    const started = talk.startTurn({ conversationId: null, text: 'Me gustó la canción' });
    assert.ok(started.ok);
    held.release('¿Cuál canción?');
    await talk.idle(started.conversationId);
    const results = talk.searchConversations('CANCION');
    assert.ok(Array.isArray(results));
    assert.equal(results.length, 1);
    assert.equal(results[0]?.conversation.id, started.conversationId);
    assert.equal(results[0]?.conversation.running, false);
    assert.equal(results[0]?.matchIn, 'title');
    assert.equal(results[0]?.messageMatches, 2);
    assert.deepEqual(talk.searchConversations('   '), []);
  });
});
