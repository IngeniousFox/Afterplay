import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { systemWantsReducedMotion } from '../reducedMotion';

// OVL-H6: «reducir movimiento» según lo que Electron sabe del sistema, no solo
// según la consulta de medios de Chromium (que en la máquina de pruebas seguía
// diciendo que no con «Animation effects» apagado).

const settings = (
  prefersReducedMotion: boolean,
  shouldRenderRichAnimation: boolean,
): { prefersReducedMotion: boolean; shouldRenderRichAnimation: boolean } => ({
  prefersReducedMotion,
  shouldRenderRichAnimation,
});

describe('reducir movimiento, leído en el main', () => {
  it('lo que dice Electron manda', () => {
    assert.equal(systemWantsReducedMotion(settings(true, true), {}, 'win32'), true);
    assert.equal(systemWantsReducedMotion(settings(false, true), {}, 'win32'), false);
  });

  it('Windows con las animaciones apagadas, aunque Chromium no lo diga', () => {
    assert.equal(
      systemWantsReducedMotion(settings(false, false), { SESSIONNAME: 'Console' }, 'win32'),
      true,
    );
  });

  it('en escritorio remoto, sin animación rica no es una preferencia de la persona', () => {
    assert.equal(
      systemWantsReducedMotion(settings(false, false), { SESSIONNAME: 'RDP-Tcp#3' }, 'win32'),
      false,
    );
  });

  it('sin datos, no', () => {
    assert.equal(systemWantsReducedMotion(null), false);
  });
});
