// QUÉ BLINDA: la cinta de estados del historial. Va del primer día con fecha
// hasta hoy, cortada por los cambios de estado en orden (a igual fecha, el del
// log), con lo de antes neutro; lo que no tiene fecha no se coloca; un juego
// terminado deja su último tramo abierto hasta hoy; con una sola entrada con
// fecha no hay cinta.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildRibbon, stretchDays } from '../ribbon';

const DAY = 86_400_000;
const T0 = new Date(2026, 0, 1).getTime();
const day = (n: number): number => T0 + n * DAY;

describe('ficha: la cinta del historial', () => {
  it('de la primera fecha a hoy, en orden, con lo de antes neutro', () => {
    const ribbon = buildRibbon({
      now: day(400),
      addedAt: day(0),
      statuses: [
        { id: 'b', type: 'completed', at: day(360), precision: 'day' },
        { id: 'a', type: 'started', at: day(300), precision: 'day' },
      ],
      spends: [{ id: 's', at: day(1), precision: 'day', amount: 13.56 }],
    })!;
    assert.deepEqual(
      ribbon.stretches.map((s) => [s.status, s.days, s.open]),
      [
        ['library', 300, false],
        ['started', 60, false],
        ['completed', 40, true],
      ],
    );
    assert.equal(ribbon.stretches[0]!.start, 0);
    assert.equal(ribbon.stretches.at(-1)!.end, 1);
    assert.equal(ribbon.ticks.length, 1);
    assert.ok(Math.abs(ribbon.ticks[0]!.position - 1 / 400) < 1e-9);
  });

  it('dos cambios el mismo día: un tramo de menos de un día, en el orden del log', () => {
    const ribbon = buildRibbon({
      now: day(10),
      addedAt: day(0),
      statuses: [
        { id: 'a', type: 'started', at: day(5), precision: 'day' },
        { id: 'b', type: 'dropped', at: day(5), precision: 'day' },
      ],
      spends: [],
    })!;
    assert.deepEqual(
      ribbon.stretches.map((s) => [s.key, s.days]),
      [
        ['library', 5],
        ['a', 0],
        ['b', 5],
      ],
    );
    assert.equal(stretchDays(0), 'under a day');
  });

  it('lo que no tiene fecha no se coloca', () => {
    const ribbon = buildRibbon({
      now: day(30),
      addedAt: day(0),
      statuses: [
        { id: 'x', type: 'started', at: day(-900), precision: 'unknown' },
        { id: 'a', type: 'completed', at: day(20), precision: 'day' },
      ],
      spends: [{ id: 's', at: day(-50), precision: 'unknown', amount: 5 }],
    })!;
    assert.equal(ribbon.from, day(0));
    assert.deepEqual(
      ribbon.stretches.map((s) => s.key),
      ['library', 'a'],
    );
    assert.equal(ribbon.ticks.length, 0);
  });

  it('añadido y nunca empezado: un solo tramo neutro hasta hoy', () => {
    const ribbon = buildRibbon({
      now: day(40),
      addedAt: day(0),
      statuses: [],
      spends: [{ id: 's', at: day(2), precision: 'day', amount: 9 }],
    })!;
    assert.deepEqual(
      ribbon.stretches.map((s) => [s.status, s.days, s.open]),
      [['library', 40, true]],
    );
  });

  it('con una sola entrada con fecha, no hay cinta', () => {
    assert.equal(buildRibbon({ now: day(5), addedAt: day(0), statuses: [], spends: [] }), null);
  });
});
