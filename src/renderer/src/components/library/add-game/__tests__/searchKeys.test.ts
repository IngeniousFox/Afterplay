// QUÉ BLINDA (REC-H13): Intro en el buscador de «Add game» elige el primer
// resultado elegible cuando no se ha resaltado ninguno.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { searchEnterIndex } from '../searchKeys';

const none = (): boolean => false;

describe('searchEnterIndex', () => {
  it('sin resaltar, el primero', () => {
    assert.equal(searchEnterIndex(3, -1, none), 0);
  });

  it('salta los apagados (ya tuyos sin sitio al que llevar)', () => {
    assert.equal(
      searchEnterIndex(3, -1, (index) => index === 0),
      1,
    );
    assert.equal(
      searchEnterIndex(2, -1, () => true),
      null,
    );
  });

  it('con uno resaltado, ese', () => {
    assert.equal(searchEnterIndex(3, 2, none), 2);
    assert.equal(
      searchEnterIndex(3, 1, (index) => index === 1),
      null,
    );
  });

  it('sin resultados, nada', () => {
    assert.equal(searchEnterIndex(0, -1, none), null);
  });
});
