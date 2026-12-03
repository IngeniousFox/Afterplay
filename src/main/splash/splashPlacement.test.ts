import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { splashPlacement } from './splashPlacement';

const SIZE = { width: 380, height: 340 };

describe('splashPlacement', () => {
  it('Windows keeps Electron centring and never asks for the display', () => {
    const placement = splashPlacement('win32', SIZE, () => {
      throw new Error('not asked on Windows');
    });
    assert.deepEqual(placement, { center: true });
  });

  it('Linux centres it in the work area and declares a splash screen', () => {
    const placement = splashPlacement('linux', SIZE, () => ({
      x: 0,
      y: 32,
      width: 1920,
      height: 1048,
    }));
    assert.deepEqual(placement, { center: false, x: 770, y: 386, type: 'splash' });
  });

  it('Linux on a secondary-origin display stays inside it', () => {
    const placement = splashPlacement('linux', SIZE, () => ({
      x: 1920,
      y: 0,
      width: 1281,
      height: 720,
    }));
    assert.deepEqual(placement, { center: false, x: 2371, y: 190, type: 'splash' });
  });

  it('a work area smaller than the splash pins it to the corner, not off screen', () => {
    const placement = splashPlacement('linux', SIZE, () => ({
      x: 0,
      y: 0,
      width: 300,
      height: 200,
    }));
    assert.deepEqual(placement, { center: false, x: 0, y: 0, type: 'splash' });
  });
});
