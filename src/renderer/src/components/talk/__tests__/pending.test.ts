import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { pendingShown, retriesSaved, unansweredQuestions, userMessageCount } from '../pending';

// El mensaje reciÃ©n mandado se ve hasta que la conversaciÃ³n guardada lo trae,
// y nunca dos veces: se cuenta, no se compara el texto.

describe('el mensaje reciÃ©n mandado', () => {
  it('cuenta solo los mensajes de la persona', () => {
    assert.equal(userMessageCount([]), 0);
    assert.equal(userMessageCount([{ role: 'user' }, { role: 'assistant' }, { role: 'user' }]), 2);
  });

  it('se ve mientras lo guardado no trae mÃ¡s mensajes de la persona que al mandarlo', () => {
    const pending = { text: 'ok', savedUserCount: 2, turnBefore: null };
    assert.equal(pendingShown(pending, 2), true);
    assert.equal(pendingShown(pending, 3), false, 'ya guardado: solo el guardado');
    assert.equal(pendingShown(pending, 4), false);
  });

  it('mandar el mismo texto dos veces no lo esconde: cuenta, no texto', () => {
    // El hilo ya tiene un Â«okÂ» guardado; el segundo Â«okÂ» sigue viÃ©ndose.
    const second = { text: 'ok', savedUserCount: 1, turnBefore: null };
    assert.equal(pendingShown(second, 1), true);
    assert.equal(pendingShown(second, 2), false);
  });

  it('en una charla nueva se ve hasta que se lee la conversaciÃ³n creada', () => {
    const first = { text: 'Hello?', savedUserCount: 0, turnBefore: null };
    assert.equal(pendingShown(first, 0), true, 'aÃºn sin leer: hilo vacÃ­o');
    assert.equal(pendingShown(first, 1), false);
  });

  it('sin mensaje pendiente no hay nada que pintar', () => {
    assert.equal(pendingShown(undefined, 0), false);
  });
});

describe('TLK-H6: preguntas sin respuesta y «Try again»', () => {
  it('«Try again» reintenta la última pregunta guardada solo si es esa y no tiene respuesta', () => {
    const asked = [{ role: 'user', text: 'Hello' }];
    assert.equal(retriesSaved(asked, 'Hello'), true);
    assert.equal(retriesSaved(asked, 'Hello again'), false);
    assert.equal(retriesSaved([...asked, { role: 'assistant', text: 'Hi.' }], 'Hello'), false);
    assert.equal(retriesSaved([], 'Hello'), false);
  });

  it('un reintento cuenta como mandado hasta que su turno empieza, aunque no suba la cuenta', () => {
    const retry = { text: 'Hello', savedUserCount: 0, turnBefore: 't0', retry: true };
    assert.equal(pendingShown(retry, 1), true);
  });

  it('marca las preguntas que se quedaron sin respuesta', () => {
    const messages = [
      { id: 'a', role: 'user' },
      { id: 'b', role: 'user' },
      { id: 'c', role: 'assistant' },
      { id: 'd', role: 'user' },
    ];
    assert.deepEqual([...unansweredQuestions(messages, false)], ['a', 'd']);
    assert.deepEqual(
      [...unansweredQuestions(messages, true)],
      ['a'],
      'la última, mientras contesta, no',
    );
  });
});
