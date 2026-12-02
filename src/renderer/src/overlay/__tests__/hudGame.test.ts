import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hudGameOf } from '../hudGame';

// OVL-H2: con dos juegos en marcha el HUD ya no enseña siempre el primero de
// la lista: el elegido en el HUD, o el último en arrancar.

const tide = { id: 'tide', liveSince: new Date(2026, 11, 2, 20, 0, 0) };
const lantern = { id: 'lantern', liveSince: new Date(2026, 11, 2, 20, 0, 1) };

describe('qué juego enseña el HUD', () => {
  it('sin elegir, el último en arrancar, esté donde esté en la lista', () => {
    assert.equal(hudGameOf([lantern, tide], null)?.id, 'lantern');
    assert.equal(hudGameOf([tide, lantern], null)?.id, 'lantern');
  });

  it('el elegido en el HUD manda mientras siga en marcha', () => {
    assert.equal(hudGameOf([lantern, tide], 'tide')?.id, 'tide');
    assert.equal(hudGameOf([lantern], 'tide')?.id, 'lantern', 'si ya no corre, el otro');
  });

  it('sin nada en marcha, nada', () => {
    assert.equal(hudGameOf([], null), null);
  });
});
