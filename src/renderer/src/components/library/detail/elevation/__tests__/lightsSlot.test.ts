// QUÉ BLINDA: «When you played it» enseña la última temporada del juego, el
// día más nuevo arriba y ocho pisos como mucho; una frase que nombra un día
// lleva a su piso con la regla de 06:00 a 06:00, y solo si el juego tiene ese
// piso.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { spellsOf } from '../../../../sessions/tower/towerModel';
import { floorOfNamedDay, latestSpellFloors } from '../lightsSlot';

const key = (d: number): string => `2026-11-${String(d).padStart(2, '0')}`;
const daysFrom = (lit: readonly number[], from = 1, to = 30): { key: string; seconds: number }[] =>
  Array.from({ length: to - from + 1 }, (_, i) => ({
    key: key(from + i),
    seconds: lit.includes(from + i) ? 3600 : 0,
  }));

describe('ficha: las luces en el Overview', () => {
  it('la última temporada, del día más nuevo al más viejo, ocho pisos como mucho', () => {
    const days = daysFrom([1, 2, 20, 21, 22, 24, 25, 26, 27, 28, 29, 30]);
    const slot = latestSpellFloors(days, spellsOf(days));
    assert.ok(slot);
    assert.equal(slot.floors.length, 8);
    assert.equal(slot.floors[0]!.key, key(30));
    assert.equal(slot.floors.at(-1)!.key, key(23));
    assert.equal(slot.hidden, 3);
  });

  it('sin temporadas, nada', () => {
    assert.equal(latestSpellFloors([], []), null);
  });

  it('una hora del reloj va al piso de su día de juego; un día sin hora, a ese día', () => {
    const days = daysFrom([10, 12]);
    const lateNight = new Date(2026, 10, 12, 2, 30).getTime();
    assert.equal(floorOfNamedDay({ at: lateNight, precision: 'datetime' }, days), key(11));
    assert.equal(
      floorOfNamedDay({ at: new Date(2026, 10, 12).getTime(), precision: 'day' }, days),
      key(12),
    );
  });

  it('sin piso (fuera del juego, o con solo mes o año) no lleva a nada', () => {
    const days = daysFrom([10, 12], 10, 12);
    assert.equal(
      floorOfNamedDay({ at: new Date(2026, 10, 20).getTime(), precision: 'day' }, days),
      null,
    );
    assert.equal(
      floorOfNamedDay({ at: new Date(2026, 10, 11).getTime(), precision: 'month' }, days),
      null,
    );
    assert.equal(floorOfNamedDay(null, days), null);
  });
});
