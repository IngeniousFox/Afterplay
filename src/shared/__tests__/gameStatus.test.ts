import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isStatusAllowed,
  quickStatusOptions,
  setDownStatus,
  stateTypeRuleError,
  statusOptionsFor,
} from '../gameStatus';

// La regla de qué estados puede tomar un juego: una sola, la que leen la ficha,
// Home, el aviso de sesión cerrada, la TV, Talk y la guarda del main.

describe('qué estados puede tomar un juego', () => {
  it('un juego con final: Playing, Beaten, Dropped u On Hold; nunca Resting', () => {
    assert.deepEqual([...statusOptionsFor(false)].sort(), [
      'beaten',
      'dropped',
      'on_hold',
      'playing',
    ]);
    assert.equal(isStatusAllowed('resting', false), false);
  });

  it('un endless: Playing, Resting o Dropped; nunca Beaten ni On Hold', () => {
    assert.deepEqual([...statusOptionsFor(true)].sort(), ['dropped', 'playing', 'resting']);
    assert.equal(isStatusAllowed('on_hold', true), false);
    assert.equal(isStatusAllowed('beaten', true), false);
  });

  it('dejarlo sin terminar: un endless descansa, cualquier otro se queda On Hold', () => {
    assert.equal(setDownStatus(true), 'resting');
    assert.equal(setDownStatus(false), 'on_hold');
    assert.ok(isStatusAllowed(setDownStatus(true), true));
    assert.ok(isStatusAllowed(setDownStatus(false), false));
  });

  it('los desenlaces del cierre de sesión están dentro de la regla', () => {
    for (const endless of [true, false]) {
      for (const key of quickStatusOptions(endless)) assert.ok(isStatusAllowed(key, endless));
    }
  });

  it('la guarda habla en tipos de evento y explica el porqué', () => {
    assert.match(stateTypeRuleError('resting', false) ?? '', /Only a game without an ending/);
    assert.match(stateTypeRuleError('on_hold', true) ?? '', /can't be On Hold/);
    assert.match(stateTypeRuleError('completed', true) ?? '', /can't be Beaten/);
    assert.equal(stateTypeRuleError('resting', true), null);
    assert.equal(stateTypeRuleError('started', false), null);
    assert.equal(stateTypeRuleError('dropped', true), null);
    // Un tipo que no es un estado (plan_to_play) no es asunto de esta regla.
    assert.equal(stateTypeRuleError('plan_to_play', false), null);
  });
});
