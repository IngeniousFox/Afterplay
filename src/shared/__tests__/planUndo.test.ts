// QUE BLINDA: la cautela del Undo de un juego recién apuntado en el Plan, la
// misma para Talk y para Ctrl K. Solo se quita un planeado tal cual: si ya no
// existe, pasó a la biblioteca o tiene sesiones, estado, gasto o notas, no.
//
// QUE ES REAL Y QUE ES DOBLE: todo real (función pura); la ficha, a mano.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { planAddUndoBlocked, type PlanUndoCandidate } from '../planUndo';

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
