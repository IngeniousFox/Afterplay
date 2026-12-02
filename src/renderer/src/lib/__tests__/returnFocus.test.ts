// QUE BLINDA: cerrar la paleta (Ctrl K) o «Add game» devuelve el foco al
// control que la abrió, no al body (TRA-H2).
//
// QUE ES REAL Y QUE ES DOBLE: la lógica es real; los elementos son dobles con
// lo que la lógica mira (si siguen en la página, su etiqueta y si están dentro
// de un diálogo).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createReturnFocus } from '../returnFocus';

type Fake = { isConnected: boolean; tagName: string; closest: (selector: string) => unknown };

const element = (tagName: string, inDialog = false): Fake => ({
  isConnected: true,
  tagName,
  closest: () => (inDialog ? {} : null),
});

describe('createReturnFocus', () => {
  it('returns to the button that opened the dialog', () => {
    const focus = createReturnFocus<Fake>();
    const button = element('BUTTON');
    focus.remember(button);
    assert.equal(focus.target(), button);
  });

  it('keeps the first opener when one dialog opens another (palette → Add game)', () => {
    const focus = createReturnFocus<Fake>();
    const search = element('BUTTON');
    focus.remember(search);
    focus.remember(element('INPUT', true));
    assert.equal(focus.target(), search);
  });

  it('falls back to the default when nothing had focus or the opener is gone', () => {
    const focus = createReturnFocus<Fake>();
    focus.remember(element('BODY'));
    assert.equal(focus.target(), true);
    const card = element('BUTTON');
    focus.remember(card);
    card.isConnected = false;
    assert.equal(focus.target(), true);
    focus.remember(null);
    assert.equal(focus.target(), true);
  });

  it('a new opening forgets the previous opener', () => {
    const focus = createReturnFocus<Fake>();
    focus.remember(element('BUTTON'));
    const field = element('INPUT');
    focus.remember(field);
    assert.equal(focus.target(), field);
  });
});
