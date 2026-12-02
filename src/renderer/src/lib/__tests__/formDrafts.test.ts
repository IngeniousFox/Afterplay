import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDraftStore, differsFrom, showsDraftKept } from '../formDrafts';

describe('«Draft kept» junto a «Start over» (TRA-H4)', () => {
  it('lo dice solo si el diálogo se abrió con un borrador y sigue habiendo algo que tirar', () => {
    assert.equal(showsDraftKept(true, true), true);
    // Abierto en limpio y con algo escrito ahora: no es un borrador de antes.
    assert.equal(showsDraftKept(false, true), false);
    // Lo devuelto se deshizo a mano: no hay nada que tirar ni que avisar.
    assert.equal(showsDraftKept(true, false), false);
  });
});

// Los borradores de «Add game» y «Edit game» (decisión E): cerrar sin guardar
// no pierde lo escrito, «Start over» y un guardado lo tiran.

describe('borradores de los diálogos', () => {
  it('guarda, devuelve y tira por clave', () => {
    const store = createDraftStore<{ title: string }>();
    assert.equal(store.read('a'), null);
    store.keep('a', { title: 'Celeste' });
    store.keep('b', { title: 'Tunic' });
    assert.deepEqual(store.read('a'), { title: 'Celeste' });
    store.clear('a');
    assert.equal(store.read('a'), null);
    assert.deepEqual(store.read('b'), { title: 'Tunic' });
  });

  it('guarda una copia: tocar el formulario después no cambia el borrador', () => {
    const store = createDraftStore<{ list: string[] }>();
    const values = { list: ['one'] };
    store.keep('k', values);
    values.list.push('two');
    const read = store.read('k');
    assert.deepEqual(read, { list: ['one'] });
    read?.list.push('three');
    assert.deepEqual(store.read('k'), { list: ['one'] });
  });

  it('«algo escrito» es apartarse de cómo se abrió en limpio', () => {
    const pristine = { title: '', date: { isoDate: '2026-12-01', precision: 'day' } };
    assert.equal(differsFrom({ ...pristine }, pristine), false);
    assert.equal(differsFrom({ ...pristine, title: 'x' }, pristine), true);
    assert.equal(
      differsFrom({ ...pristine, date: { isoDate: '2026-11-30', precision: 'day' } }, pristine),
      true,
    );
  });
});
