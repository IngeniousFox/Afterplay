// QUÉ BLINDA: Edit game reabierto con un borrador que cambia el estado lo dice
// en su línea («Draft kept: status Beaten, finished 2 Dec 2026»); un borrador
// que solo cambia otra cosa sigue diciendo «Draft kept» a secas.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { GameDetail, IterationDetail } from '../../../../../../shared/types';
import type { IterationId } from '../../../../../../shared/entityIds';
import { draftKeptDetail } from '../draftKept';
import type { EditGameFormValues } from '../types';

const playthrough = (id: string, currentState: IterationDetail['currentState']): IterationDetail =>
  ({
    id,
    label: null,
    startEvent: null,
    endEvent: null,
    startedBySession: false,
    currentState,
    manualTotalPlayed: null,
    sessions: [],
  }) as unknown as IterationDetail;

const game = { iterations: [playthrough('it1', 'started')] } as Pick<GameDetail, 'iterations'>;

const draft = (
  over: Partial<EditGameFormValues>,
): Pick<
  EditGameFormValues,
  'status' | 'finished' | 'endless' | 'iterationMode' | 'selectedIterationId'
> => ({
  status: 'playing',
  finished: null,
  endless: false,
  iterationMode: 'existing',
  selectedIterationId: 'it1' as IterationId,
  ...over,
});

describe('draftKeptDetail', () => {
  it('names a status change and the finished date it carries', () => {
    assert.equal(
      draftKeptDetail(
        draft({ status: 'beaten', finished: { precision: 'day', isoDate: '2026-12-02' } }),
        game,
      ),
      'status Beaten, finished 2 Dec 2026',
    );
  });

  it('names a status change without a date', () => {
    assert.equal(draftKeptDetail(draft({ status: 'dropped' }), game), 'status Dropped');
  });

  it('says nothing when the status is the saved one, or Unplayed', () => {
    assert.equal(draftKeptDetail(draft({}), game), null);
    const fresh = { iterations: [playthrough('it1', null)] } as Pick<GameDetail, 'iterations'>;
    assert.equal(draftKeptDetail(draft({ status: 'unplayed' }), fresh), null);
  });

  it('compares with the playthrough the draft selected', () => {
    const two = {
      iterations: [playthrough('it1', 'completed'), playthrough('it2', 'started')],
    } as Pick<GameDetail, 'iterations'>;
    const onFirst = draft({ status: 'beaten', selectedIterationId: 'it1' as IterationId });
    assert.equal(draftKeptDetail(onFirst, two), null);
    const onSecond = draft({ status: 'beaten', selectedIterationId: 'it2' as IterationId });
    assert.equal(draftKeptDetail(onSecond, two), 'status Beaten');
  });
});
