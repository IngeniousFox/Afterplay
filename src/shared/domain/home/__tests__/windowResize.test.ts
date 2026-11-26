// QUÉ BLINDA: la ventana de Home al cambiar de tamaño. Dónde empieza la
// ciudad (a la derecha de la caja de delante, con tope; un poco desde el borde
// sin caja); cuándo se coloca (en seguida la primera vez, nunca si nada
// cambia, tras un momento quieto si no) y cuánto se corre la ciudad retenida
// para seguir a la caja de delante.
//
// QUÉ ES REAL Y QUÉ ES DOBLE: todo es real; las funciones son puras.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CITY_LOOSE_START,
  CITY_MAX_START,
  cityStartPx,
  EMPTY_WINDOW_BOX,
  heldCityShift,
  settleDelay,
  WINDOW_SETTLE_MS,
  windowBoxOf,
} from '../windowResize';

describe('the window box', () => {
  it('starts the city right of the front box, capped, or near the edge without one', () => {
    assert.deepEqual(windowBoxOf(1600.4, 392.2, 300), {
      width: 1600,
      height: 392,
      start: 0.188,
      edge: 300,
    });
    assert.equal(windowBoxOf(1000, 392, 900).start, CITY_MAX_START);
    assert.deepEqual(windowBoxOf(1000, 392, 0), {
      width: 1000,
      height: 392,
      start: CITY_LOOSE_START,
      edge: null,
    });
    assert.equal(cityStartPx(windowBoxOf(1600, 392, 300)), 301);
  });
});

describe('settling', () => {
  const a = windowBoxOf(1600, 392, 300);
  const b = windowBoxOf(1400, 392, 280);

  it('lays out at once the first time, never when nothing changed, after a pause otherwise', () => {
    assert.equal(settleDelay(EMPTY_WINDOW_BOX, a), 0);
    assert.equal(settleDelay(a, { ...a }), null);
    assert.equal(settleDelay(a, b), WINDOW_SETTLE_MS);
    assert.equal(settleDelay(a, { ...a, height: 500 }), WINDOW_SETTLE_MS);
  });

  it('shifts the held city to keep starting right of the front box', () => {
    assert.equal(heldCityShift(EMPTY_WINDOW_BOX, b), 0);
    assert.equal(heldCityShift(a, a), 0);
    assert.equal(heldCityShift(a, b), cityStartPx(b) - cityStartPx(a));
    // Sin caja delante, lo poco que se mueve su comienzo.
    const loose = windowBoxOf(1600, 392, 0);
    assert.equal(heldCityShift(loose, windowBoxOf(1000, 392, 0)), 20 - 32);
  });
});
