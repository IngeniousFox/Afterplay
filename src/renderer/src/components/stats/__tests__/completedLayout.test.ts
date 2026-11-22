// QUE BLINDA: que la tarjeta Completed de Stats llene el alto que le da su
// fila (la de la donut de edades) sin huecos muertos y sin desbordarse, a
// cualquier ancho de la ventana mínima a una pantalla ancha.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  COMPLETED_CAPTION_HEIGHT,
  COMPLETED_FEATURE_GAP,
  COMPLETED_MIN_COLUMN_GAP,
  COMPLETED_ROW_GAP,
  fitCompletedLayout,
  type CompletedLayout,
} from '../completedLayout';

const gridWidthOf = (width: number, layout: CompletedLayout): number =>
  width - (layout.featuredWidth > 0 ? layout.featuredWidth + COMPLETED_FEATURE_GAP : 0);

const usedHeight = (layout: CompletedLayout): number =>
  layout.rows * (layout.coverHeight + COMPLETED_CAPTION_HEIGHT) +
  (layout.rows - 1) * COMPLETED_ROW_GAP;

const assertFits = (width: number, height: number, layout: CompletedLayout): void => {
  const gridWidth = gridWidthOf(width, layout);
  const usedWidth =
    layout.columns * layout.coverWidth + (layout.columns - 1) * COMPLETED_MIN_COLUMN_GAP;
  assert.ok(usedWidth <= gridWidth, `ancho ${usedWidth} > ${gridWidth}`);
  assert.ok(usedHeight(layout) <= height, `alto ${usedHeight(layout)} > ${height}`);
};

describe('fitCompletedLayout', () => {
  it('a 1565 px de contenido llena el alto de la fila con portadas grandes', () => {
    // Cuerpo de la tarjeta junto a la donut: ~909 × 322.
    const layout = fitCompletedLayout(909, 322);
    assertFits(909, 322, layout);
    assert.ok(layout.featuredWidth >= 260);
    assert.equal(layout.rows, 1);
    assert.ok(layout.columns >= 3);
    // Antes: portadas de ~100 × 150 y ~150 px vacíos debajo.
    assert.ok(layout.coverHeight >= 240, `portada de ${layout.coverHeight} px`);
    assert.ok(322 - usedHeight(layout) < 24, 'no queda hueco muerto debajo');
  });

  it('con la ventana mínima (1000 × 700) sigue habiendo destacado y portadas legibles', () => {
    const layout = fitCompletedLayout(880, 300);
    assertFits(880, 300, layout);
    assert.ok(layout.featuredWidth > 0);
    assert.ok(layout.coverWidth >= 120);
  });

  it('con una fila más alta reparte varias filas en vez de estirar una', () => {
    const layout = fitCompletedLayout(700, 640);
    assertFits(700, 640, layout);
    assert.ok(layout.rows >= 2);
    assert.ok(640 - usedHeight(layout) < 100);
  });

  it('sin destacado (un cuerpo estrecho) la rejilla usa todo el ancho', () => {
    const layout = fitCompletedLayout(520, 320);
    assert.equal(layout.featuredWidth, 0);
    assertFits(520, 320, layout);
    assert.ok(layout.columns >= 3);
  });

  it('con pocos completados no inventa filas ni columnas vacías', () => {
    const layout = fitCompletedLayout(909, 322, 3);
    assert.ok(layout.featuredWidth > 0);
    assert.equal(layout.rows, 1);
    assert.equal(layout.columns, 2);
    assertFits(909, 322, layout);
    const solo = fitCompletedLayout(909, 322, 1);
    assert.equal(solo.featuredWidth, 909);
    assert.equal(solo.columns, 0);
  });

  it('nunca deja columnas separadas por un hueco enorme', () => {
    for (let width = 600; width <= 1500; width += 37) {
      for (const height of [300, 340, 400, 480, 560, 700]) {
        const layout = fitCompletedLayout(width, height);
        assertFits(width, height, layout);
        const gridWidth = gridWidthOf(width, layout);
        if (layout.columns > 1) {
          const gap = (gridWidth - layout.columns * layout.coverWidth) / (layout.columns - 1);
          assert.ok(gap <= 48, `hueco de ${gap} px a ${width} × ${height}`);
        }
      }
    }
  });
});
