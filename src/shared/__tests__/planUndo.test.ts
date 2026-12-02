// QUE BLINDA: la cautela del Undo de un juego recién apuntado en el Plan, la
// misma para Talk y para Ctrl K. Solo se quita un planeado tal cual: si ya no
// existe, pasó a la biblioteca o tiene sesiones, estado, gasto o notas, no.
//
// QUE ES REAL Y QUE ES DOBLE: todo real (función pura); la ficha, a mano.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  planAddUndoBlocked,
  planRemoveBlocked,
  type PlanRemoveCandidate,
  type PlanUndoCandidate,
} from '../planUndo';

const untouched: PlanUndoCandidate = {
  planned: true,
  notes: null,
  iterations: [],
  stateHistory: [],
  spendHistory: [],
};

describe('planAddUndoBlocked', () => {
  it('lets an untouched Plan game go', () => {
    assert.equal(planAddUndoBlocked(untouched), null);
    assert.equal(planAddUndoBlocked({ ...untouched, notes: '   ' }), null);
  });

  it('says why it keeps the game', () => {
    assert.equal(planAddUndoBlocked(null), 'It is no longer in Afterplay.');
    assert.equal(
      planAddUndoBlocked({ ...untouched, planned: false }),
      'It has moved to your library since.',
    );
    assert.equal(
      planAddUndoBlocked({ ...untouched, iterations: [{ sessions: [{}] }] }),
      'It has sessions since.',
    );
    assert.equal(
      planAddUndoBlocked({ ...untouched, iterations: [{ sessions: [] }] }),
      'It has a status since.',
    );
    assert.equal(
      planAddUndoBlocked({ ...untouched, stateHistory: [{}] }),
      'It has a status since.',
    );
    assert.equal(
      planAddUndoBlocked({ ...untouched, spendHistory: [{}] }),
      'It has spending since.',
    );
    assert.equal(planAddUndoBlocked({ ...untouched, notes: 'Later' }), 'It has notes since.');
  });
});

describe('planRemoveBlocked (REC-H5: «Remove from Plan»)', () => {
  const bare: PlanRemoveCandidate = {
    planned: true,
    notes: null,
    totalHours: 0,
    iterations: [{ sessions: [] }],
    spendHistory: [],
  };

  it('an entry with nothing of yours in it can be removed', () => {
    assert.equal(planRemoveBlocked(bare), null);
  });

  it('anything of yours keeps it to «Delete game»', () => {
    assert.equal(planRemoveBlocked({ ...bare, planned: false }), 'It is in your library.');
    assert.equal(
      planRemoveBlocked({ ...bare, iterations: [{ sessions: [{}] }] }),
      'It has sessions.',
    );
    assert.equal(planRemoveBlocked({ ...bare, totalHours: 2 }), 'It has hours written down.');
    assert.equal(planRemoveBlocked({ ...bare, notes: 'Later' }), 'It has notes.');
    assert.equal(planRemoveBlocked({ ...bare, spendHistory: [{}] }), 'It has spending.');
  });
});
