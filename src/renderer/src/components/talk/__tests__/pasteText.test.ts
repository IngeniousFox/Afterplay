import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { insertPasted } from '../pasteText';

// TLK-H9: al pegar una imagen con texto, el texto no se pierde: va donde
// está el cursor (o en lugar de lo seleccionado), sin pasar del tope.

describe('el texto que llega con una imagen pegada', () => {
  it('va donde está el cursor', () => {
    assert.deepEqual(insertPasted('', 0, 0, 'Pasted caption text', 100), {
      value: 'Pasted caption text',
      caret: 19,
    });
    assert.deepEqual(insertPasted('Look: !', 6, 6, 'this', 100), {
      value: 'Look: this!',
      caret: 10,
    });
  });

  it('sustituye lo seleccionado', () => {
    assert.equal(insertPasted('one two three', 4, 7, '2', 100).value, 'one 2 three');
  });

  it('no pasa del tope ni parte un emoji', () => {
    assert.equal(insertPasted('abc', 3, 3, 'defgh', 5).value, 'abcde');
    assert.equal(insertPasted('abcd', 4, 4, '😀', 5).value, 'abcd');
  });
});
