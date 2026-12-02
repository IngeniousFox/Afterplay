import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { nextQuickNoteDraft, pendingQuickNote } from '../quickNoteDrafts';

// OVL-H1: lo escrito en la nota rápida sin guardar sobrevive a cerrar la capa
// con Esc, atado a su sesión; igual que lo guardado no es borrador.

describe('el borrador de la nota rápida', () => {
  it('vuelve al reabrir en la misma sesión', () => {
    const draft = nextQuickNoteDraft('s1', 'Left it at the bridge', null);
    assert.equal(pendingQuickNote(draft, 's1'), 'Left it at the bridge');
  });

  it('no pasa a otra sesión', () => {
    const draft = nextQuickNoteDraft('s1', 'Left it at the bridge', null);
    assert.equal(pendingQuickNote(draft, 's2'), null);
    assert.equal(pendingQuickNote(draft, null), null);
  });

  it('igual que lo guardado no es borrador', () => {
    assert.equal(nextQuickNoteDraft('s1', 'Saved text', 'Saved text'), null);
    assert.equal(nextQuickNoteDraft('s1', '', null), null);
    assert.deepEqual(nextQuickNoteDraft('s1', '', 'Saved text'), { sessionId: 's1', text: '' });
  });
});
