// QUÉ BLINDA (V14-5): Edit › Started enseña el día de juego de un `started`
// escrito por una sesión (el 1 para las 00:27 del 2). Guardar sin tocarlo NO
// reescribe la fecha guardada (ni su hora ni su precisión); cambiarla, sí.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { GameDetail, IterationDetail } from '../../../../../../shared/types';
import type { IterationId } from '../../../../../../shared/entityIds';
import { saveExistingIteration } from '../handleSave';
import { iterationFormValues, type EditGameFormValues } from '../types';

const AT = new Date(2026, 11, 2, 0, 27);

const iteration = {
  id: 'it1',
  label: 'Playthrough 1',
  playedPlatform: 'Steam',
  format: 'digital',
  origin: 'Purchased',
  extraContent: false,
  manualTotalPlayed: null,
  startedAt: AT,
  endedAt: null,
  startEvent: { id: 'e1', occurredAt: AT, datePrecision: 'datetime' },
  endEvent: null,
  startedBySession: false,
  currentState: 'started',
  sessions: [{ id: 's1', startedAt: AT, isManual: false, endedAt: null }],
} as unknown as IterationDetail;

const game = {
  id: 'g1',
  title: 'Katamari Damacy',
  iterations: [iteration],
  stateHistory: [
    { id: 'e1', iterationId: 'it1', type: 'started', occurredAt: AT, datePrecision: 'datetime' },
  ],
} as unknown as GameDetail;

const run = async (started: EditGameFormValues['started']): Promise<unknown[]> => {
  const patches: unknown[] = [];
  const noop = { mutateAsync: async () => ({}) };
  const values = {
    ...iterationFormValues(iteration),
    started,
  } as EditGameFormValues;
  await saveExistingIteration(
    game,
    values,
    'it1' as IterationId,
    {
      updateIteration: noop,
      addStateEvent: noop,
      deleteStateEvent: noop,
      updateStateEvent: {
        mutateAsync: async (input: unknown) => {
          patches.push(input);
          return {};
        },
      },
    } as unknown as Parameters<typeof saveExistingIteration>[3],
  );
  return patches;
};

describe('saveExistingIteration: a session-written Started', () => {
  it('shown as the play day, saved untouched, it is not rewritten', async () => {
    const shown = iterationFormValues(iteration).started;
    assert.deepEqual(shown, { precision: 'day', isoDate: '2026-12-01' });
    assert.deepEqual(await run(shown), []);
  });

  it('a date the person changes is written', async () => {
    const patches = await run({ precision: 'day', isoDate: '2026-11-30' });
    assert.equal(patches.length, 1);
    const { patch } = patches[0] as { patch: { occurredAt: Date; datePrecision: string } };
    assert.equal(patch.datePrecision, 'day');
    assert.equal(patch.occurredAt.getDate(), 30);
  });
});
