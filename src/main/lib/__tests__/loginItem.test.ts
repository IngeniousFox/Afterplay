// QUÉ BLINDA (V19-1): tras «Use the backup…» en el diálogo de arranque, la
// ventana se quedaba en la bandeja (2 de 5, con «Start with Windows»). Solo un
// arranque del inicio de sesión que nadie ha tocado se queda oculto.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { startsInTray, type RevealFacts } from '../loginItem';

const loginStart: RevealFacts = {
  loginStart: true,
  bigPicture: false,
  personAsked: false,
  dialogShown: false,
  decidedBefore: false,
};

describe('startsInTray', () => {
  it('a real login-item start that nobody touched stays in the tray', () => {
    assert.equal(startsInTray(loginStart), true);
  });

  it('a start made by the person (shortcut, no --hidden) always shows the window', () => {
    assert.equal(startsInTray({ ...loginStart, loginStart: false }), false);
  });

  it('a start that showed a startup dialog shows the window, even from the login item', () => {
    assert.equal(startsInTray({ ...loginStart, dialogShown: true }), false);
  });

  it('a second instance asking for the window during startup wins over the tray', () => {
    assert.equal(startsInTray({ ...loginStart, personAsked: true }), false);
  });

  it('Big Picture wants the screen', () => {
    assert.equal(startsInTray({ ...loginStart, bigPicture: true }), false);
  });

  it('a window recreated later in a login-started process is shown (its argv still says --hidden)', () => {
    assert.equal(startsInTray({ ...loginStart, decidedBefore: true }), false);
  });
});
