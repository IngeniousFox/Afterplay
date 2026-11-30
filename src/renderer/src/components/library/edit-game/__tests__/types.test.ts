import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { IterationDetail } from '../../../../../../shared/types';
import { ENDLESS_STATUS_OPTIONS, NORMAL_STATUS_OPTIONS } from '../../../../lib/gameStatus';
import {
  editStatusOptions,
  iterationFormValues,
  statusAfterEndlessToggle,
  statusLeavesEndDate,
  statusToWrite,
} from '../types';

// Bug real: un juego añadido sin jugar (playthrough sin ningún evento de
// estado) acababa Beaten al guardar Edit sin tocar el estado — el formulario
// caía a 'beaten' y el guardado lo leía como una corrección elegida.

const iteration = (currentState: IterationDetail['currentState']): IterationDetail =>
  ({
    id: 'it-1',
    label: 'Playthrough 1',
    playedPlatform: 'Steam',
    format: 'digital',
    origin: 'Purchased',
    extraContent: false,
    manualTotalPlayed: null,
    startEvent: null,
    endEvent: null,
    startedBySession: false,
    currentState,
  }) as unknown as IterationDetail;

describe('iterationFormValues', () => {
  it('loads a playthrough with no status as Unplayed', () => {
    assert.equal(iterationFormValues(iteration(null)).status, 'unplayed');
  });

  it('loads Unplayed when there is no playthrough at all', () => {
    assert.equal(iterationFormValues(null).status, 'unplayed');
  });

  it('keeps a real status as it is', () => {
    assert.equal(iterationFormValues(iteration('completed')).status, 'beaten');
    assert.equal(iterationFormValues(iteration('resting')).status, 'resting');
    assert.equal(iterationFormValues(iteration('started')).status, 'playing');
  });
});

describe('statusToWrite', () => {
  it('writes nothing for a playthrough left without status', () => {
    assert.equal(statusToWrite('unplayed', null), null);
  });

  it('writes nothing for Unplayed even when converting to endless', () => {
    assert.equal(statusToWrite('unplayed', null, true), null);
  });

  it('writes the status the user picked on a playthrough with no status', () => {
    assert.equal(statusToWrite('beaten', null), 'beaten');
    assert.equal(statusToWrite('resting', null), 'resting');
  });

  it('writes nothing when the status did not change', () => {
    assert.equal(statusToWrite('beaten', 'beaten'), null);
  });

  it('writes a corrected status', () => {
    assert.equal(statusToWrite('dropped', 'beaten'), 'dropped');
  });

  it('writes an unchanged status when forced (history just cleared)', () => {
    assert.equal(statusToWrite('playing', 'playing', true), 'playing');
  });
});

describe('editStatusOptions', () => {
  it('offers Unplayed first only while the playthrough has no status', () => {
    assert.deepEqual(editStatusOptions(false, false), ['unplayed', ...NORMAL_STATUS_OPTIONS]);
    assert.deepEqual(editStatusOptions(true, false), ['unplayed', ...ENDLESS_STATUS_OPTIONS]);
  });

  it('never offers Unplayed as a way to wipe an existing status', () => {
    assert.deepEqual(editStatusOptions(false, true), NORMAL_STATUS_OPTIONS);
    assert.deepEqual(editStatusOptions(true, true), ENDLESS_STATUS_OPTIONS);
  });
});

describe('statusAfterEndlessToggle', () => {
  it('keeps Unplayed when ticking or unticking Endless on a playthrough with no status', () => {
    assert.equal(statusAfterEndlessToggle('unplayed', true, false), 'unplayed');
    assert.equal(statusAfterEndlessToggle('unplayed', false, false), 'unplayed');
  });

  it('falls back to Unplayed, not a made-up status, when there is no status', () => {
    assert.equal(statusAfterEndlessToggle('beaten', true, false), 'unplayed');
    assert.equal(statusAfterEndlessToggle('resting', false, false), 'unplayed');
  });

  it('keeps the old defaults for a playthrough that has a status', () => {
    assert.equal(statusAfterEndlessToggle('beaten', true, true), 'resting');
    assert.equal(statusAfterEndlessToggle('resting', false, true), 'beaten');
    assert.equal(statusAfterEndlessToggle('playing', true, true), 'playing');
    assert.equal(statusAfterEndlessToggle('dropped', false, true), 'dropped');
  });
});

describe('statusLeavesEndDate', () => {
  it('has no Finished / left date for Unplayed', () => {
    assert.equal(statusLeavesEndDate('unplayed'), false);
  });

  it('matches the statuses that leave an end date', () => {
    assert.equal(statusLeavesEndDate('beaten'), true);
    assert.equal(statusLeavesEndDate('dropped'), true);
    assert.equal(statusLeavesEndDate('on_hold'), true);
    assert.equal(statusLeavesEndDate('playing'), false);
  });
});
