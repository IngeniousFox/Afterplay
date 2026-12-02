import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { IterationDetail } from '../../../../shared/types';
import { activeOrLastIteration, lastIteration, startedIteration } from '../iterations';
import { isStatusTarget } from '../../components/library/detail/statusScope';

// P3-H9 («Two Fronts»): dos playthroughs en curso. La ficha llamaba «#1» al
// vigente y a él iba un cambio de estado, mientras «Started» era el del 2 y
// «Merge» juntaba en el 2. El vigente es uno solo, el creado más tarde (el
// `current` del main), y lo usan la etiqueta, las fechas y la fusión.

const it_ = (id: string, currentState: IterationDetail['currentState']): IterationDetail =>
  ({ id, currentState }) as unknown as IterationDetail;

describe('the current playthrough', () => {
  const first = it_('pt-1', 'started');
  const second = it_('pt-2', 'started');

  it('with two in progress, it is the one created later', () => {
    assert.equal(startedIteration([first, second])?.id, 'pt-2');
    assert.equal(activeOrLastIteration([first, second])?.id, 'pt-2');
    assert.equal(lastIteration([first, second])?.id, 'pt-2');
    assert.equal(isStatusTarget([first, second], second), true);
    assert.equal(isStatusTarget([first, second], first), false);
  });

  it('with one in progress it is that one, even if a later one is finished', () => {
    const done = it_('pt-3', 'completed');
    assert.equal(activeOrLastIteration([first, done])?.id, 'pt-1');
  });

  it('with none in progress it is the last one', () => {
    assert.equal(activeOrLastIteration([it_('a', 'completed'), it_('b', 'dropped')])?.id, 'b');
  });
});
