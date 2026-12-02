// QUE BLINDA: volver a una pantalla la deja donde estaba aunque su contenido
// llegue en varias pasadas (TRA-H3, Library y Stats). El aviso de scroll que
// provoca el recorte del navegador no se guarda encima de la posición buena.
//
// QUE ES REAL Y QUE ES DOBLE: la lógica es real; el contenedor es un doble que
// recorta el scrollTop al alto que tiene, como el navegador.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createScrollRestore } from '../scrollRestore';

// Un contenedor de 800 px de alto visible cuyo contenido mide `height`.
type FakeScroller = { height: number; top: number; scrollTop: number };

const scroller = (height: number): FakeScroller => {
  const box: FakeScroller = {
    height,
    top: 0,
    get scrollTop() {
      return box.top;
    },
    set scrollTop(value: number) {
      box.top = Math.max(0, Math.min(value, box.height - 800));
    },
  };
  return box;
};

describe('createScrollRestore', () => {
  it('lands on the saved position when the content is already there', () => {
    const box = scroller(3000);
    const restore = createScrollRestore(box, 300);
    assert.equal(box.scrollTop, 300);
    assert.equal(restore.active, false);
    assert.equal(restore.scrolled(300), 300);
  });

  it('keeps trying while the content grows, and the clamped scroll is not remembered', () => {
    const box = scroller(1000);
    const restore = createScrollRestore(box, 600);
    // The browser clamps to what fits: 200.
    assert.equal(box.scrollTop, 200);
    assert.equal(restore.active, true);
    // The scroll event of that clamp must not overwrite the 600.
    assert.equal(restore.scrolled(200), null);
    box.height = 1200;
    restore.grew();
    assert.equal(box.scrollTop, 400);
    assert.equal(restore.scrolled(400), null);
    box.height = 4000;
    restore.grew();
    assert.equal(box.scrollTop, 600);
    assert.equal(restore.active, false);
  });

  it('gives up as soon as someone else scrolls', () => {
    const box = scroller(1000);
    const restore = createScrollRestore(box, 600);
    box.scrollTop = 50;
    assert.equal(restore.scrolled(50), 50);
    assert.equal(restore.active, false);
    box.height = 4000;
    restore.grew();
    assert.equal(box.scrollTop, 50);
  });

  it('stops when told (a gesture or the time limit)', () => {
    const box = scroller(1000);
    const restore = createScrollRestore(box, 600);
    restore.stop();
    box.height = 4000;
    restore.grew();
    assert.equal(box.scrollTop, 200);
  });

  it('asks for an instant jump, not a smooth glide', () => {
    const calls: ScrollToOptions[] = [];
    const box = {
      scrollTop: 0,
      scrollTo(options: ScrollToOptions) {
        calls.push(options);
        box.scrollTop = options.top ?? 0;
      },
    };
    createScrollRestore(box, 600);
    assert.deepEqual(calls, [{ top: 600, behavior: 'instant' }]);
  });

  it('does nothing without a saved position', () => {
    const box = scroller(3000);
    const restore = createScrollRestore(box, 0);
    assert.equal(restore.active, false);
    assert.equal(box.scrollTop, 0);
  });
});
