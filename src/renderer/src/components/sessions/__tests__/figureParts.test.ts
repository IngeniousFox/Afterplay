// QUE BLINDA: una cifra con unidades pequeñas (Figure) se LEE igual que se ve
// (TRA-H5): «1h 27m», no «1h27m». Funciones puras.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatDuration } from '../../../../../shared/format';
import { figureParts, spokenFigure } from '../figureParts';

describe('figureParts (TRA-H5)', () => {
  it('a duration reads with its space, as the rule writes it', () => {
    assert.equal(spokenFigure(figureParts('1h 27m')), '1h 27m');
    assert.equal(spokenFigure(figureParts(formatDuration(5220))), '1h 27m');
    assert.equal(spokenFigure(figureParts('1,204h 5m')), '1,204h 5m');
  });

  it('words keep their spaces too', () => {
    assert.equal(spokenFigure(figureParts('under 1m')), 'under 1m');
    assert.equal(spokenFigure(figureParts('3 of 5')), '3 of 5');
    assert.equal(spokenFigure(figureParts('45m')), '45m');
    assert.equal(spokenFigure(figureParts('12')), '12');
  });

  it('units sit on their figure and leading words are words', () => {
    assert.deepEqual(
      figureParts('under 1m').map((part) => part.kind),
      ['word', 'digits', 'unit'],
    );
    assert.deepEqual(
      figureParts('1h 27m').map((part) => [part.text, part.spaceAfter]),
      [
        ['1', false],
        ['h', true],
        ['27', false],
        ['m', false],
      ],
    );
  });
});
