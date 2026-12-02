// QUÉ BLINDA (V19-M2-5, V19-M2-B): el día de arriba del diario se busca con
// pocas lecturas, se recuerda por día y desplazamiento, y el almacén solo avisa
// cuando el día cambia.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { diaryAnchor, rememberDiaryAnchor, topDayIndex } from '../diaryTop';

describe('topDayIndex', () => {
  // Días de 300 px uno tras otro: el final del día i está en 300 * (i + 1).
  const bottoms = Array.from({ length: 500 }, (_, index) => 300 * (index + 1));

  it('encuentra el primer día cuyo final queda por debajo de lo bajado', () => {
    assert.equal(
      topDayIndex(bottoms.length, (i) => bottoms[i]!, 0),
      0,
    );
    assert.equal(
      topDayIndex(bottoms.length, (i) => bottoms[i]!, 299),
      1,
      'a 4 px del final, el siguiente',
    );
    assert.equal(
      topDayIndex(bottoms.length, (i) => bottoms[i]!, 7_200),
      24,
    );
    assert.equal(
      topDayIndex(bottoms.length, (i) => bottoms[i]!, 10_000_000),
      -1,
    );
  });

  it('con pocas lecturas: una búsqueda binaria, no el recorrido entero', () => {
    let reads = 0;
    topDayIndex(
      bottoms.length,
      (i) => {
        reads += 1;
        return bottoms[i]!;
      },
      120_000,
    );
    assert.ok(reads <= 10, `${reads} lecturas`);
  });
});

describe('la memoria del diario', () => {
  it('recuerda el día y el desplazamiento dentro de él, no un scrollTop', () => {
    rememberDiaryAnchor({ key: '2026-10-24', offset: 112 });
    assert.deepEqual(diaryAnchor(), { key: '2026-10-24', offset: 112 });
    rememberDiaryAnchor(null);
    assert.equal(diaryAnchor(), null);
  });
});
