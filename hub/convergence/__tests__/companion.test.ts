import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import {
  addNote,
  appendMessage,
  createConversation,
  getNote,
  listCalls,
  listNotes,
  recordCall,
  resolveCall,
  rewriteNote,
} from '../../../src/main/db/v2/queries/companion';
import { seedGame } from '../../../src/main/db/v2/queries/common/__tests__/fixtures';
import { MINUTE_MS, RawDevice, World, convergenceProblems } from '../harness';

// El cuaderno del compañero viaja por el hub real (`hub-core`) con la misma
// fusión que todo lo demás; las conversaciones, no. Datos inventados.

let world: World | null = null;
afterEach(() => {
  world?.close();
  world = null;
});

describe('cuaderno del compañero entre dos PCs', () => {
  it('una nota y un pronóstico de A llegan a B tal cual, y la resolución de B vuelve a A', async () => {
    const w = (world = new World());
    const a = await w.addClient('a');
    const b = await w.addClient('b');

    const gameId = seedGame(a.ctx, { title: 'Invented Lantern' });
    const note = addNote(a.ctx, {
      text: 'Comes back to games with a short loop.',
      section: 'pulls_you_in',
      originKind: 'talk',
      originDetail: 'talk on a quiet evening',
    });
    const made = recordCall(a.ctx, {
      gameId,
      stance: 'will_like',
      statement: 'You will finish it.',
    });
    assert.ok(made.ok);
    await a.syncOk();
    await b.syncOk();

    assert.deepEqual(listNotes(b.ctx), listNotes(a.ctx));
    const [onB] = listCalls(b.ctx).calls;
    assert.equal(onB?.gameId, gameId, 'el juego también llegó, así que el enlace se lee');
    assert.equal(onB?.statement, 'You will finish it.');

    w.advance(MINUTE_MS);
    b.wall.advance(MINUTE_MS);
    const resolved = resolveCall(b.ctx, made.call.id, {
      resolution: 'wrong',
      text: 'Stopped after two evenings.',
      rewrittenNoteId: note.id,
    });
    assert.ok(resolved.ok);
    await b.syncOk();
    await a.syncOk();
    assert.deepEqual(listCalls(a.ctx).calls, listCalls(b.ctx).calls);
    assert.equal(listCalls(a.ctx).calls[0]?.resolution, 'wrong');
    assert.deepEqual(convergenceProblems(w), []);
  });

  it('dos reescrituras offline de la misma nota: gana entera la más reciente', async () => {
    const w = (world = new World());
    const a = await w.addClient('a');
    const b = await w.addClient('b');
    const note = addNote(a.ctx, {
      text: 'Original.',
      section: 'where_you_are',
      originKind: 'user',
    });
    await a.syncOk();
    await b.syncOk();

    a.cut();
    b.cut();
    a.wall.advance(MINUTE_MS);
    rewriteNote(a.ctx, note.id, { text: 'From A.' });
    b.wall.advance(2 * MINUTE_MS);
    rewriteNote(b.ctx, note.id, { text: 'From B, later.' });
    a.restore();
    b.restore();
    w.advance(3 * MINUTE_MS);
    await w.quiesce();

    for (const client of [a, b]) {
      const read = getNote(client.ctx, note.id);
      assert.equal(read?.text, 'From B, later.');
      // La historia es la de la misma escritura: nunca una mezcla.
      assert.equal(read?.previousText, 'Original.');
    }
    assert.deepEqual(convergenceProblems(w), []);
  });

  it('las conversaciones no viajan; un PC del esquema 2 sigue sincronizando lo suyo', async () => {
    const w = (world = new World());
    const a = await w.addClient('a');
    const conversation = createConversation(a.ctx, { title: 'Private', engine: 'api-key' });
    appendMessage(a.ctx, conversation.id, { role: 'user', text: 'Only on this PC.' });
    addNote(a.ctx, { text: 'Shared.', section: 'pulls_you_in', originKind: 'talk' });
    await a.syncOk();
    assert.equal(w.hubRows('notebook_notes').size, 1);
    // Para el hub ni siquiera son tablas sincronizadas.
    assert.throws(() => w.hubRows('local_talk_conversations'), /desconocida/);
    assert.throws(() => w.hubRows('local_talk_messages'), /desconocida/);

    // Un PC con la app anterior (esquema 2) sigue hablando con el hub nuevo.
    const old = new RawDevice(w, 'viejo', 2);
    await old.enroll();
    const pulled = await old.pull();
    assert.ok(pulled.rows.some((row) => row.table === 'notebook_notes'));
    assert.ok(!pulled.rows.some((row) => row.table.startsWith('local_')));
  });
});
