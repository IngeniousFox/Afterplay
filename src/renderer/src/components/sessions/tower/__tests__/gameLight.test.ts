import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  fallbackLight,
  hslToRgb,
  lightFromPixels,
  luminance,
  normaliseLight,
  rgbToHsl,
} from '../gameLight';

// La luz de un juego: de su carátula, legible sobre cristal oscuro, y del id
// cuando la carátula no da color.

const rgbOf = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

/** Una miniatura de 24×32 de un color, con una parte de otro. */
const cover = (
  main: [number, number, number],
  other?: [number, number, number],
  share = 0,
): number[] => {
  const out: number[] = [];
  for (let index = 0; index < 24 * 32; index++) {
    const color = other && index / (24 * 32) < share ? other : main;
    out.push(...color, 255);
  }
  return out;
};

const readable = (hex: string): void => {
  const rgb = rgbOf(hex);
  const { s, l } = rgbToHsl(...rgb);
  assert.ok(luminance(rgb) >= 0.25, `${hex} se lee sobre cristal oscuro`);
  assert.ok(s >= 0.5, `${hex} no es gris`);
  assert.ok(l <= 0.8, `${hex} no es casi blanco`);
};

describe('la luz de una carátula', () => {
  it('toma el tono que manda y lo deja legible', () => {
    const light = lightFromPixels(cover([30, 60, 140], [200, 200, 200], 0.3));
    assert.ok(light);
    const { h } = rgbToHsl(...rgbOf(light));
    assert.ok(h > 210 && h < 235, `azul, no ${h}`);
    readable(light);
  });

  it('un rojo oscuro sube hasta leerse; un amarillo no se quema', () => {
    readable(lightFromPixels(cover([90, 10, 10])) as string);
    readable(lightFromPixels(cover([250, 240, 40])) as string);
  });

  it('una carátula gris, negra o blanca no da luz', () => {
    assert.equal(lightFromPixels(cover([128, 128, 128])), null);
    assert.equal(lightFromPixels(cover([5, 5, 5])), null);
    assert.equal(lightFromPixels(cover([250, 250, 250])), null);
    assert.equal(lightFromPixels([]), null);
  });

  it('es la misma para la misma carátula', () => {
    const pixels = cover([20, 140, 90], [240, 100, 30], 0.2);
    assert.equal(lightFromPixels(pixels), lightFromPixels(pixels));
  });
});

describe('la luz del id', () => {
  it('es estable, distinta entre juegos y siempre legible', () => {
    assert.equal(fallbackLight('game-1'), fallbackLight('game-1'));
    const many = new Set(Array.from({ length: 40 }, (_, index) => fallbackLight(`game-${index}`)));
    assert.ok(many.size > 30);
    for (const light of many) readable(light);
  });

  it('normaliseLight respeta el tono', () => {
    const { h } = rgbToHsl(...rgbOf(normaliseLight(120, 0.9)));
    assert.ok(Math.abs(h - 120) < 3);
    assert.deepEqual(hslToRgb({ h: 0, s: 1, l: 0.5 }), [255, 0, 0]);
  });
});
