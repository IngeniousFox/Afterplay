import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { openQueryDb, seedGame, type QueryFixture } from '../../common/__tests__/fixtures';
import {
  addNote,
  appendMessage,
  confirmNote,
  createConversation,
  deleteConversation,
  getCall,
  getConversation,
  getNote,
  listCalls,
  listConversations,
  listNotes,
  mergeRepeatedOpenCalls,
  recordCall,
  removeNote,
  resolveCall,
  rewriteNote,
} from '..';

// El cuaderno, los pronósticos y las conversaciones locales del compañero.
// Todo con datos inventados.

let fx: QueryFixture;
beforeEach(() => {
  fx = openQueryDb();
});
afterEach(() => fx.close());

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const rawNote = (id: string): Record<string, unknown> =>
  ({
    ...fx.local.db.$client.prepare('SELECT * FROM notebook_notes WHERE id = ?').get(id),
  }) as Record<string, unknown>;

describe('cuaderno', () => {
  it('añade notas con su origen y las lista por sección y por creación', () => {
    const later = addNote(fx.ctx, {
      text: 'Drops games that hide the map.',
      section: 'wears_you_out',
      originKind: 'sessions',
      originDetail: 'last 30 days',
    });
    fx.wall.advance(MINUTE);
    const first = addNote(fx.ctx, {
      text: 'Comes back to short puzzle runs.',
      section: 'pulls_you_in',
      originKind: 'talk',
    });
    fx.wall.advance(MINUTE);
    const second = addNote(fx.ctx, {
      text: 'Likes a clear ending.',
      section: 'pulls_you_in',
      originKind: 'user',
    });

    assert.deepEqual(
      listNotes(fx.ctx).map((note) => note.id),
      [first.id, second.id, later.id],
    );
    assert.equal(later.originDetail, 'last 30 days');
    assert.equal(first.originDetail, null);
    assert.equal(first.createdAt.getTime(), first.updatedAt.getTime());
    assert.equal(first.previousText, null);
    // Por la puerta: pendiente de subir.
    assert.equal(rawNote(first.id).syncDirty, 1);
  });

  it('reescribir conserva lo que decía antes y cuándo dejó de decirlo', () => {
    const note = addNote(fx.ctx, {
      text: 'Prefers long stories.',
      section: 'pulls_you_in',
      originKind: 'talk',
    });
    fx.wall.advance(DAY);
    const rewritten = rewriteNote(fx.ctx, note.id, {
      text: 'Prefers stories that end within a few evenings.',
      originKind: 'sessions',
      originDetail: 'finished three short ones',
    });
    assert.ok(rewritten);
    assert.equal(rewritten.text, 'Prefers stories that end within a few evenings.');
    assert.equal(rewritten.previousText, 'Prefers long stories.');
    assert.equal(rewritten.replacedAt?.getTime(), fx.ctx.now().getTime());
    assert.equal(rewritten.updatedAt.getTime(), fx.ctx.now().getTime());
    assert.equal(rewritten.createdAt.getTime(), note.createdAt.getTime());
    assert.equal(rewritten.originKind, 'sessions');

    // Los cuatro campos de la reescritura comparten reloj (§8.3).
    const clocks = JSON.parse(String(rawNote(note.id).syncFields)) as Record<string, string>;
    assert.equal(clocks.text, clocks.previousText);
    assert.equal(clocks.text, clocks.replacedAt);
    assert.equal(clocks.text, clocks.updatedAt);

    // Un nivel: la segunda reescritura guarda solo la anterior.
    fx.wall.advance(DAY);
    const again = rewriteNote(fx.ctx, note.id, { text: 'Third version.' });
    assert.equal(again?.previousText, 'Prefers stories that end within a few evenings.');

    // El mismo texto no reescribe ni pisa la historia.
    fx.wall.advance(DAY);
    const same = rewriteNote(fx.ctx, note.id, { text: 'Third version.' });
    assert.equal(same?.replacedAt?.getTime(), again?.replacedAt?.getTime());
  });

  it('confirmar sella la fecha; quitar pone lápida y la nota desaparece', () => {
    const note = addNote(fx.ctx, { text: 'x', section: 'where_you_are', originKind: 'user' });
    fx.wall.advance(DAY);
    assert.equal(confirmNote(fx.ctx, note.id)?.confirmedAt?.getTime(), fx.ctx.now().getTime());
    assert.equal(removeNote(fx.ctx, note.id), true);
    assert.equal(removeNote(fx.ctx, note.id), false);
    assert.equal(getNote(fx.ctx, note.id), null);
    assert.equal(rewriteNote(fx.ctx, note.id, { text: 'y' }), null);
    assert.equal(confirmNote(fx.ctx, note.id), null);
    assert.ok(rawNote(note.id).syncDeleted, 'lápida, no borrado físico');
  });
});

describe('pronósticos', () => {
  it('ciclo completo: apuntar, resolver mal con nota reescrita, reabrir', () => {
    const gameId = seedGame(fx.ctx, { title: 'Invented Lantern' });
    const recorded = recordCall(fx.ctx, {
      gameId,
      stance: 'will_like',
      statement: 'You will finish it in a week.',
    });
    assert.ok(recorded.ok);
    const call = recorded.call;
    assert.equal(call.gameTitle, 'Invented Lantern');
    assert.equal(call.resolution, 'open');
    assert.equal(call.resolvedAt, null);

    const note = addNote(fx.ctx, {
      text: 'Finishes short games.',
      section: 'pulls_you_in',
      originKind: 'talk',
    });
    fx.wall.advance(7 * DAY);
    const wrong = resolveCall(fx.ctx, call.id, {
      resolution: 'wrong',
      text: 'Dropped it after two evenings.',
      rewrittenNoteId: note.id,
    });
    assert.ok(wrong.ok);
    assert.equal(wrong.call.resolution, 'wrong');
    assert.equal(wrong.call.resolvedAt?.getTime(), fx.ctx.now().getTime());
    assert.equal(wrong.call.rewrittenNoteId, note.id);

    const reopened = resolveCall(fx.ctx, call.id, { resolution: 'open' });
    assert.ok(reopened.ok);
    assert.equal(reopened.call.resolvedAt, null);
    assert.equal(reopened.call.resolutionText, null);

    assert.deepEqual(resolveCall(fx.ctx, 'nope', { resolution: 'right' }), {
      ok: false,
      reason: 'call_not_found',
    });
    assert.deepEqual(
      resolveCall(fx.ctx, call.id, { resolution: 'right', rewrittenNoteId: 'nope' }),
      {
        ok: false,
        reason: 'note_not_found',
      },
    );
  });

  it('título libre sin juego; un juego que no existe se rechaza', () => {
    const free = recordCall(fx.ctx, {
      title: 'Some Unreleased Thing',
      externalId: 'igdb:4242',
      stance: 'unsure',
      statement: 'Could go either way.',
    });
    assert.ok(free.ok);
    assert.equal(free.call.gameId, null);
    assert.equal(free.call.externalId, 'igdb:4242');
    assert.deepEqual(recordCall(fx.ctx, { gameId: 'missing', stance: 'unsure', statement: 'x' }), {
      ok: false,
      reason: 'game_not_found',
    });
  });

  it('borrar el juego o la nota no borra el pronóstico: se leen como ausentes', () => {
    const gameId = seedGame(fx.ctx, { title: 'Invented Kiln' });
    const note = addNote(fx.ctx, { text: 'n', section: 'pulls_you_in', originKind: 'talk' });
    const made = recordCall(fx.ctx, {
      gameId,
      stance: 'wont_like',
      statement: 'Too slow for you.',
    });
    assert.ok(made.ok);
    resolveCall(fx.ctx, made.call.id, { resolution: 'wrong', rewrittenNoteId: note.id });
    fx.ctx.store.remove('games', gameId);
    removeNote(fx.ctx, note.id);
    const [call] = listCalls(fx.ctx).calls;
    assert.equal(call?.id, made.call.id);
    assert.equal(call?.gameId, null);
    assert.equal(call?.gameTitle, 'Invented Kiln');
    assert.equal(call?.rewrittenNoteId, null);
  });

  it('lista del más reciente al más antiguo, filtra y acota sin perder el total', () => {
    for (let i = 0; i < 5; i++) {
      recordCall(fx.ctx, { title: `Invented ${i}`, stance: 'unsure', statement: `call ${i}` });
      fx.wall.advance(MINUTE);
    }
    const page = listCalls(fx.ctx, { limit: 2 });
    assert.equal(page.total, 5);
    assert.deepEqual(
      page.calls.map((c) => c.statement),
      ['call 4', 'call 3'],
    );
    assert.equal(listCalls(fx.ctx, { resolution: 'right' }).total, 0);
  });

  it('un juego, un pronóstico abierto: apuntar otro cambia el que hay', () => {
    const first = recordCall(fx.ctx, {
      title: 'Invented Lantern',
      stance: 'will_like',
      statement: 'Short and linear.',
    });
    assert.ok(first.ok);
    fx.wall.advance(DAY);
    // La misma postura, dicha de otra forma y ahora con su clave: el mismo, desde su fecha.
    const again = recordCall(fx.ctx, {
      title: 'invented lantern',
      externalId: 'igdb:7',
      stance: 'will_like',
      statement: 'Pure platforming, no filler.',
    });
    assert.ok(again.ok);
    assert.equal(again.call.id, first.call.id);
    assert.equal(again.call.statement, 'Pure platforming, no filler.');
    assert.equal(again.call.externalId, 'igdb:7');
    assert.equal(again.call.madeAt.getTime(), first.call.madeAt.getTime());
    // Cambia de postura: sigue siendo uno, y cuenta desde ahora.
    fx.wall.advance(DAY);
    const turned = recordCall(fx.ctx, {
      title: 'Other name',
      externalId: 'igdb:7',
      stance: 'wont_like',
      statement: 'Too long after all.',
    });
    assert.ok(turned.ok);
    assert.equal(turned.call.id, first.call.id);
    assert.equal(turned.call.stance, 'wont_like');
    assert.equal(turned.call.madeAt.getTime(), fx.ctx.now().getTime());
    assert.equal(listCalls(fx.ctx).total, 1);
    // Ya resuelto, el siguiente es otro pronóstico; otro juego, también.
    resolveCall(fx.ctx, first.call.id, { resolution: 'wrong', text: 'Dropped.' });
    const next = recordCall(fx.ctx, {
      title: 'Invented Lantern',
      stance: 'unsure',
      statement: 'Maybe on a second try.',
    });
    assert.ok(next.ok);
    assert.notEqual(next.call.id, first.call.id);
    recordCall(fx.ctx, { title: 'Invented Kiln', stance: 'unsure', statement: 'x' });
    assert.equal(listCalls(fx.ctx).total, 3);
  });

  it('los abiertos repetidos de antes se juntan: se queda el más reciente', () => {
    const gameId = seedGame(fx.ctx, { title: 'Invented Lantern' });
    const old = recordCall(fx.ctx, { gameId, stance: 'will_like', statement: 'old' });
    assert.ok(old.ok);
    // Resuelto, se apunta otro; al reabrir el primero quedan dos abiertos del mismo juego.
    resolveCall(fx.ctx, old.call.id, { resolution: 'wrong' });
    fx.wall.advance(DAY);
    const recent = recordCall(fx.ctx, { gameId, stance: 'unsure', statement: 'recent' });
    assert.ok(recent.ok);
    resolveCall(fx.ctx, old.call.id, { resolution: 'open' });
    recordCall(fx.ctx, { title: 'Invented Kiln', stance: 'unsure', statement: 'other' });
    assert.equal(listCalls(fx.ctx, { resolution: 'open' }).total, 3);

    assert.equal(mergeRepeatedOpenCalls(fx.ctx), 1);
    assert.equal(getCall(fx.ctx, old.call.id), null);
    assert.equal(getCall(fx.ctx, recent.call.id)?.statement, 'recent');
    assert.equal(listCalls(fx.ctx).total, 2);
    assert.equal(mergeRepeatedOpenCalls(fx.ctx), 0);
  });
});

describe('conversaciones (locales)', () => {
  it('los mensajes llevan posición 0, 1, 2… y mueven la última actividad', () => {
    const conversation = createConversation(fx.ctx, {
      title: 'About a game',
      engine: 'api-key',
      model: 'claude-opus-5-5',
    });
    fx.wall.advance(MINUTE);
    appendMessage(fx.ctx, conversation.id, { role: 'user', text: 'Hi' });
    fx.wall.advance(MINUTE);
    appendMessage(fx.ctx, conversation.id, {
      role: 'assistant',
      text: 'Hello',
      toolsUsed: [{ tool: 'search_library', summary: 'puzzle games' }],
      notesUsed: ['note-1'],
    });
    // Lo compacto solo se guarda en turnos del asistente.
    appendMessage(fx.ctx, conversation.id, {
      role: 'user',
      text: 'More',
      toolsUsed: [{ tool: 'x', summary: 'y' }],
    });

    const read = getConversation(fx.ctx, conversation.id);
    assert.ok(read);
    assert.deepEqual(
      read.messages.map((m) => [m.position, m.role, m.text]),
      [
        [0, 'user', 'Hi'],
        [1, 'assistant', 'Hello'],
        [2, 'user', 'More'],
      ],
    );
    assert.deepEqual(read.messages[1]?.toolsUsed, [
      { tool: 'search_library', summary: 'puzzle games' },
    ]);
    assert.deepEqual(read.messages[1]?.notesUsed, ['note-1']);
    assert.equal(read.messages[2]?.toolsUsed, null);
    assert.equal(read.conversation.lastActivityAt.getTime(), fx.ctx.now().getTime());
    assert.equal(appendMessage(fx.ctx, 'missing', { role: 'user', text: 'x' }), null);
  });

  it('no tocan nada sincronizado: no hay cambios para la puerta ni filas sucias', () => {
    const changes: unknown[] = [];
    const off = fx.local.store.onChange((change) => changes.push(change));
    const conversation = createConversation(fx.ctx, { title: 't', engine: 'local-claude' });
    appendMessage(fx.ctx, conversation.id, { role: 'user', text: 'x' });
    off();
    assert.deepEqual(changes, []);
    assert.equal(listConversations(fx.ctx).length, 1);
    assert.equal(deleteConversation(fx.ctx, conversation.id), true);
    assert.equal(getConversation(fx.ctx, conversation.id), null);
    assert.equal(
      fx.local.db.$client.prepare('SELECT count(*) AS n FROM local_talk_messages').get()?.n,
      0,
    );
  });
});
