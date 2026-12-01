// QUÉ BLINDA: Tab da la vuelta dentro de un modal en el mismo keydown (ARM-H3:
// la vuelta de Base UI esperaba a un fotograma y el foco podía salir a la
// barra de título). Desde el último control, al primero; con Mayúsculas desde
// el primero, al último; desde una guarda, al primero (o al último); en medio,
// nada que hacer. Puro.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { wrapTarget } from '../focusWrap';

describe('wrapTarget', () => {
  const controls = ['close', 'search', 'cancel'];

  it('del último al primero y del primero al último', () => {
    assert.equal(wrapTarget(controls, 2, false, false), 'close');
    assert.equal(wrapTarget(controls, 0, true, false), 'cancel');
  });

  it('en medio, el navegador sabe solo', () => {
    assert.equal(wrapTarget(controls, 1, false, false), null);
    assert.equal(wrapTarget(controls, 1, true, false), null);
    assert.equal(wrapTarget(controls, 0, false, false), null);
  });

  it('desde una guarda, dentro otra vez', () => {
    assert.equal(wrapTarget(controls, -1, false, true), 'close');
    assert.equal(wrapTarget(controls, -1, true, true), 'cancel');
  });

  it('fuera del modal y sin guarda, no es suyo; sin controles, nada', () => {
    assert.equal(wrapTarget(controls, -1, false, false), null);
    assert.equal(wrapTarget([], -1, false, true), null);
  });
});
