import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { REVEAL_BOUND_MS, recordArrival, revealedLength, type Arrival } from '../reveal';
import { activityLine, modelName, presentTense } from '../words';

// El efecto de escritura solo va por detrás un tope y nunca retiene texto:
// lo llegado hace REVEAL_BOUND_MS o más ya se ve entero.

describe('el texto que se va descubriendo', () => {
  it('un trozo se descubre en línea recta durante el tope', () => {
    const arrivals: Arrival[] = [{ at: 1000, end: 100 }];
    assert.equal(revealedLength(arrivals, 1000), 0);
    assert.equal(revealedLength(arrivals, 1000 + REVEAL_BOUND_MS / 2), 50);
    assert.equal(revealedLength(arrivals, 1000 + REVEAL_BOUND_MS), 100);
    assert.equal(revealedLength(arrivals, 99_999), 100, 'nunca más del total');
  });

  it('una ráfaga (80 trozos en 20 ms, como con herramientas) acaba a los 20 ms + el tope', () => {
    let arrivals: Arrival[] = [];
    for (let i = 1; i <= 80; i++) arrivals = recordArrival(arrivals, i * 15, 5000 + i * 0.25);
    const total = 80 * 15;
    assert.ok(revealedLength(arrivals, 5020) < total, 'no aparece todo de golpe');
    assert.equal(revealedLength(arrivals, 5020 + REVEAL_BOUND_MS), total);
  });

  it('nunca va más de un tope por detrás: lo llegado antes de now - tope se ve entero', () => {
    // Trozos irregulares, como un modelo que escribe a ratos.
    let arrivals: Arrival[] = [];
    let length = 0;
    let at = 0;
    const steps = [12, 40, 3, 90, 7, 15, 300, 2, 2, 60];
    for (const [i, size] of steps.entries()) {
      length += size;
      at += [0, 5, 400, 30, 1, 200, 10, 0, 80, 50][i]!;
      arrivals = recordArrival(arrivals, length, at);
    }
    for (let now = 0; now <= at + REVEAL_BOUND_MS; now += 7) {
      const settled = arrivals.filter((a) => a.at <= now - REVEAL_BOUND_MS).at(-1)?.end ?? 0;
      const shown = revealedLength(arrivals, now);
      assert.ok(shown >= settled, `en ${now} ms se ven ${shown} de ${settled} ya debidos`);
      assert.ok(shown <= length);
    }
  });

  it('crece siempre hacia delante y empieza de cero si el texto encoge', () => {
    let arrivals = recordArrival([], 10, 0);
    arrivals = recordArrival(arrivals, 10, 5);
    assert.equal(arrivals.length, 1, 'sin texto nuevo no hay trozo nuevo');
    arrivals = recordArrival(arrivals, 4, 10);
    assert.deepEqual(arrivals, [{ at: 10, end: 4 }]);
    let previous = 0;
    for (let now = 0; now < 400; now += 3) {
      const shown = revealedLength(recordArrival(arrivals, 50, 20), now);
      assert.ok(shown >= previous);
      previous = shown;
    }
  });
});

describe('lo que hace mientras piensa', () => {
  it('en presente, construyéndose, y «Thinking…» sin nada aún', () => {
    assert.equal(activityLine([]), 'Thinking…');
    assert.equal(presentTense('Looked at Invented Kiln'), 'Looking at Invented Kiln');
    assert.equal(presentTense('Something else'), 'Something else');
    assert.equal(
      activityLine(['Searched the library (on hold)', 'Looked at Invented Kiln']),
      'Searching the library (on hold) and looking at Invented Kiln…',
    );
  });

  it('el nombre del modelo que contesta', () => {
    assert.equal(modelName('claude-opus-5-5'), 'Claude Opus 5.5');
    assert.equal(modelName('claude-other-1'), 'claude-other-1');
  });
});
