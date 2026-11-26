import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { pendingShown, userMessageCount } from '../pending';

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
