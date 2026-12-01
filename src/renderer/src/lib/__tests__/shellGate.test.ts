import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isSessionToastHeld } from '../sessionToastHold';
import {
  isAnyOverlayOpen,
  isModalOpen,
  mayAmbientStart,
  mayOpenPalette,
  type AmbientConditions,
} from '../shellGate';

// QUÉ PUEDE PONERSE ENCIMA DE LA APP (ARM-H7, H10, H11, H12).
//
// El modo ambiente y la paleta de Ctrl K deciden en lib/shellGate si pueden
// salir; el aviso de sesión cerrada, en lib/sessionToastHold si puede irse.
// Todo puro: el DOM se dobla con un `querySelector` que contesta a una lista
// de selectores «presentes».

const domWith = (...present: string[]): Pick<Document, 'querySelector'> => ({
  querySelector: (selectors: string) =>
    selectors
      .split(',')
      .map((selector) => selector.trim())
      .some((selector) => present.includes(selector))
      ? ({} as Element)
      : null,
});

const calm: AmbientConditions = {
  idleMinutes: 3,
  liveGamesHere: 0,
  openEmulatorSessions: 0,
  slides: 12,
  windowVisible: true,
  pageVisible: true,
};

describe('mayAmbientStart', () => {
  it('con todo en calma, sí', () => {
    assert.equal(mayAmbientStart(calm), true);
  });

  it('nunca con un juego en marcha en este PC', () => {
    assert.equal(mayAmbientStart({ ...calm, liveGamesHere: 1 }), false);
  });

  it('nunca con una sesión de emulador abierta, aunque no tenga juego (ARM-H11)', () => {
    assert.equal(mayAmbientStart({ ...calm, openEmulatorSessions: 1 }), false);
  });

  it('apagado en Ajustes, sin carátulas, o sin nadie mirando: no', () => {
    assert.equal(mayAmbientStart({ ...calm, idleMinutes: 0 }), false);
    assert.equal(mayAmbientStart({ ...calm, slides: 0 }), false);
    assert.equal(mayAmbientStart({ ...calm, windowVisible: false }), false);
    assert.equal(mayAmbientStart({ ...calm, pageVisible: false }), false);
  });
});

describe('isAnyOverlayOpen (lo que para el modo ambiente)', () => {
  it('ve los diálogos y también las confirmaciones (ARM-H10)', () => {
    assert.equal(isAnyOverlayOpen(domWith()), false);
    assert.equal(isAnyOverlayOpen(domWith('[role="dialog"]')), true);
    assert.equal(isAnyOverlayOpen(domWith('[role="alertdialog"]')), true);
    assert.equal(isAnyOverlayOpen(domWith('[data-slot="alert-dialog-portal"]')), true);
  });
});

describe('isModalOpen y mayOpenPalette (Ctrl K)', () => {
  it('una confirmación como «Delete game» bloquea la paleta (ARM-H12)', () => {
    assert.equal(isModalOpen(domWith('[role="alertdialog"]')), true);
    assert.equal(
      mayOpenPalette({
        addGameOpen: false,
        modalOpen: isModalOpen(domWith('[role="alertdialog"]')),
      }),
      false,
    );
  });

  it('un diálogo modal y Add game también; un popover no', () => {
    assert.equal(isModalOpen(domWith('[data-slot="dialog-content"]')), true);
    assert.equal(isModalOpen(domWith('[role="dialog"]')), false);
    assert.equal(mayOpenPalette({ addGameOpen: true, modalOpen: false }), false);
    assert.equal(mayOpenPalette({ addGameOpen: false, modalOpen: false }), true);
  });
});

describe('isSessionToastHeld (ARM-H7)', () => {
  it('se queda mientras tiene el foco o una nota sin guardar', () => {
    assert.equal(isSessionToastHeld({ saved: false, focusWithin: true, note: '' }), true);
    assert.equal(isSessionToastHeld({ saved: false, focusWithin: false, note: 'boss' }), true);
  });

  it('se puede ir sin foco y sin texto, o con la nota ya guardada', () => {
    assert.equal(isSessionToastHeld({ saved: false, focusWithin: false, note: '   ' }), false);
    assert.equal(isSessionToastHeld({ saved: true, focusWithin: true, note: 'boss' }), false);
  });
});
