import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { pickHeadlines, scoreHeadline, type HeadlineMetric } from '../headlines';

const metric = (overrides: Partial<HeadlineMetric> & { key: string }): HeadlineMetric => ({
  label: overrides.key,
  value: 10,
  history: [5, 6, 7],
  format: (value) => String(Math.round(value)),
  templates: {
    high: '{label} up to {value} (usual {mean}, +{diff})',
    low: '{label} down to {value}',
  },
  ...overrides,
});

describe('titulares: puntuación z frente a la historia propia', () => {
  it('sin historia suficiente no hay titular', () => {
    assert.equal(scoreHeadline(metric({ key: 'a', history: [1, 2] })), null);
    assert.equal(scoreHeadline(metric({ key: 'a', history: [10, 10, 10] })), null);
  });

  it('calcula z, dirección, récord y rellena la plantilla', () => {
    const headline = scoreHeadline(metric({ key: 'a' }));
    assert.ok(headline);
    assert.equal(headline.direction, 'high');
    assert.equal(headline.record, true);
    assert.equal(headline.z, 4);
    assert.equal(headline.score, 4.5);
    assert.equal(headline.sentence.text, 'a up to 10 (usual 6, +4)');
  });

  it('usa la plantilla de récord si existe', () => {
    const headline = scoreHeadline(
      metric({ key: 'a', templates: { high: 'h', low: 'l', recordHigh: 'Record {value}' } }),
    );
    assert.equal(headline?.sentence.text, 'Record 10');
  });

  it('historia plana con valor distinto: z topada, no Infinity', () => {
    const headline = scoreHeadline(metric({ key: 'a', value: 3, history: [5, 5, 5] }));
    assert.equal(headline?.z, -5);
    assert.equal(headline?.direction, 'low');
  });

  it('elige las más llamativas, ordena de forma estable y respeta el umbral', () => {
    const picked = pickHeadlines([
      metric({ key: 'small', value: 6.5 }), // z = 0.5: fuera
      metric({ key: 'b', value: 9 }),
      metric({ key: 'a', value: 9 }),
      metric({ key: 'huge', value: 50 }),
      metric({ key: 'low', value: 1, weight: 0.5 }),
    ]);
    assert.deepEqual(
      picked.map((headline) => headline.key),
      ['huge', 'a', 'b'],
    );
    assert.equal(pickHeadlines([metric({ key: 'x' })], { limit: 0 }).length, 0);
  });
});
