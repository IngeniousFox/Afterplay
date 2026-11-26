import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { openQueryDb, type QueryFixture } from '../../common/__tests__/fixtures';
import {
  addNote,
  appendMessage,
  createConversation,
  deleteConversation,
  getConversation,
  listCalls,
  listConversations,
  listNotes,
  recordCall,
  renameConversation,
  searchConversations,
} from '..';

// Buscar, renombrar y borrar conversaciones locales de Talk, sobre la base.
// Todo con datos inventados.

let fx: QueryFixture;
beforeEach(() => {
  fx = openQueryDb();
});
afterEach(() => fx.close());

const MINUTE = 60_000;

/** Una conversación con sus mensajes (usuario y asistente alternos), un minuto después de la anterior. */
function talk(title: string, messages: string[] = []): string {
  fx.wall.advance(MINUTE);
  const { id } = createConversation(fx.ctx, { title, engine: 'api-key' });
  messages.forEach((text, i) => {
    appendMessage(fx.ctx, id, { role: i % 2 === 0 ? 'user' : 'assistant', text });
  });
  return id;
}

const ids = (query: string): string[] =>
  searchConversations(fx.ctx, query).map((hit) => hit.conversation.id);

describe('buscar conversaciones', () => {
  it('por título o por mensaje, sin mayúsculas ni tildes', () => {
    const byTitle = talk('La canción del Faro Inventado', ['hola']);
    const byMessage = talk('Otra cosa', ['¿Qué tal la CANCIÓN?', 'Bien.']);
    talk('Nada que ver', ['nada']);
    // La más reciente primero.
    assert.deepEqual(ids('cancion'), [byMessage, byTitle]);
    assert.deepEqual(ids('Canción'), [byMessage, byTitle]);

    const [message, title] = searchConversations(fx.ctx, 'cancion');
    assert.equal(title?.matchIn, 'title');
    assert.deepEqual(title?.titleRanges, [{ start: 3, end: 10 }]);
    assert.equal(title?.messageId, null);
    assert.equal(title?.snippet, '');
    assert.equal(title?.messageMatches, 0);

    assert.equal(message?.matchIn, 'user');
    assert.deepEqual(message?.titleRanges, []);
    assert.equal(message?.snippet, '¿Qué tal la CANCIÓN?');
    assert.deepEqual(message?.snippetRanges, [{ start: 12, end: 19 }]);
    assert.equal(message?.messageMatches, 1);
    const detail = getConversation(fx.ctx, message!.conversation.id);
    assert.equal(message?.messageId, detail?.messages[0]?.id);
  });

  it('varias palabras: todas en la misma conversación, cada una donde sea', () => {
    const both = talk('Faro de noche', ['Hablemos del Kiln Inventado', 'Claro, el **kiln**.']);
    talk('Faro', ['otra cosa']);
    talk('Kiln', ['otra cosa']);
    assert.deepEqual(ids('faro kiln'), [both]);
    const [hit] = searchConversations(fx.ctx, 'KILN faro');
    assert.equal(hit?.matchIn, 'user', 'el título no tiene las dos: manda el mensaje');
    assert.equal(hit?.messageMatches, 2);
    assert.deepEqual(hit?.titleRanges, [{ start: 0, end: 4 }]);
  });

  it('el mejor mensaje es el que tiene más palabras; su rol dice dónde', () => {
    const id = talk('Sin pistas', ['un faro', 'el faro y el kiln, juntos', 'kiln']);
    const [hit] = searchConversations(fx.ctx, 'faro kiln');
    const detail = getConversation(fx.ctx, id);
    assert.equal(hit?.matchIn, 'assistant');
    assert.equal(hit?.messageId, detail?.messages[1]?.id);
    assert.equal(hit?.messageMatches, 3);
    assert.equal(hit?.snippet, 'el faro y el kiln, juntos');
    assert.deepEqual(hit?.snippetRanges, [
      { start: 3, end: 7 },
      { start: 13, end: 17 },
    ]);
  });

  it('el trozo sale sin Markdown y los rangos lo marcan en el trozo', () => {
    talk('Algo', ['hola', '## Resumen\n\n- El **faro** te gustó por su `calma`.']);
    const [hit] = searchConversations(fx.ctx, 'faro');
    assert.equal(hit?.snippet, 'Resumen El faro te gustó por su calma.');
    const range = hit!.snippetRanges[0]!;
    assert.equal(hit!.snippet.slice(range.start, range.end), 'faro');
  });

  it('vacío o solo espacios: nada', () => {
    talk('Faro', ['faro']);
    assert.deepEqual(searchConversations(fx.ctx, ''), []);
    assert.deepEqual(searchConversations(fx.ctx, '   \n '), []);
  });

  it('tope de resultados y de conversaciones recorridas, las más recientes primero', () => {
    const made = Array.from({ length: 8 }, (_, i) => talk(`Faro ${i}`));
    assert.deepEqual(
      searchConversations(fx.ctx, 'faro', { limit: 3 }).map((h) => h.conversation.id),
      made.slice(-3).reverse(),
    );
    // Solo se recorren las 2 más recientes: las demás no aparecen.
    assert.equal(searchConversations(fx.ctx, 'faro', { scan: 2 }).length, 2);
  });
});

describe('renombrar', () => {
  it('cambia el título sin mover la conversación en la lista', () => {
    const older = talk('Primera');
    const newer = talk('Segunda');
    fx.wall.advance(MINUTE);
    const renamed = renameConversation(fx.ctx, older, 'Nuevo nombre');
    assert.equal(renamed?.title, 'Nuevo nombre');
    assert.deepEqual(
      listConversations(fx.ctx).map((c) => c.id),
      [newer, older],
    );
    assert.equal(renameConversation(fx.ctx, 'no-existe', 'x'), null);
  });
});

describe('borrar', () => {
  it('se van la conversación y sus mensajes; el cuaderno se queda', () => {
    const id = talk('Para borrar', ['uno', 'dos', 'tres']);
    const kept = talk('Se queda', ['cuatro']);
    addNote(fx.ctx, {
      text: 'Le gustan los faros.',
      section: 'pulls_you_in',
      originKind: 'talk',
      originDetail: 'talk about lighthouses',
    });
    recordCall(fx.ctx, { title: 'Invented Lantern', stance: 'will_like', statement: 'Sí.' });

    assert.equal(deleteConversation(fx.ctx, id), true);
    assert.equal(getConversation(fx.ctx, id), null);
    const orphans = fx.local.db.$client
      .prepare('SELECT COUNT(*) AS n FROM local_talk_messages WHERE conversationId = ?')
      .get(id) as { n: number };
    assert.equal(orphans.n, 0);
    assert.equal(getConversation(fx.ctx, kept)?.messages.length, 1);
    assert.equal(listNotes(fx.ctx).length, 1);
    assert.equal(listCalls(fx.ctx).calls.length, 1);
    assert.equal(deleteConversation(fx.ctx, id), false, 'otra vez: ya no está');
  });
});
