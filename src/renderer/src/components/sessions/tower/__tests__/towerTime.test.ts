import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  bayOfHour,
  clockPosition,
  dayKeyOf,
  daysApart,
  floorDayOf,
  floorKeyOf,
  placeOnFloor,
} from '../towerTime';

// El día del edificio va de 06:00 a 06:00 hora local.

const at = (m: number, d: number, h: number, min = 0): number =>
  new Date(2026, m - 1, d, h, min).getTime();

describe('el día de las 06:00', () => {
  it('una noche que pasa de medianoche se queda en el piso del día en que empezó', () => {
    assert.equal(floorKeyOf(at(11, 14, 23, 30)), '2026-11-14');
    assert.equal(floorKeyOf(at(11, 15, 2, 10)), '2026-11-14');
    assert.equal(floorKeyOf(at(11, 15, 5, 59)), '2026-11-14');
    assert.equal(floorKeyOf(at(11, 15, 6, 0)), '2026-11-15');
  });

  it('cruza meses y años sin perder el día', () => {
    assert.equal(floorKeyOf(at(1, 1, 3)), '2025-12-31');
    assert.equal(dayKeyOf(floorDayOf(at(3, 1, 4))), '2026-02-28');
  });

  it('cuenta días de calendario aunque un cambio de hora acorte uno', () => {
    assert.equal(daysApart(new Date(2026, 2, 28), new Date(2026, 2, 30)), 2);
    assert.equal(daysApart(new Date(2026, 9, 24), new Date(2026, 9, 26)), 2);
  });
});

describe('dónde cae una luz en su piso', () => {
  const day = new Date(2026, 10, 14);

  it('06:00 a la izquierda, mediodía a un cuarto, las 06:00 siguientes a la derecha', () => {
    assert.equal(clockPosition(at(11, 14, 6), day), 0);
    assert.equal(clockPosition(at(11, 14, 12), day), 0.25);
    assert.equal(clockPosition(at(11, 15, 0), day), 0.75);
    assert.equal(clockPosition(at(11, 15, 6), day), 1);
  });

  it('una sesión pasada de medianoche ocupa lo que duró, y no se sale del piso', () => {
    const { x, w } = placeOnFloor(at(11, 14, 23), at(11, 15, 2), day);
    assert.equal(x, 17 / 24);
    assert.equal(Math.round(w * 24 * 1000) / 1000, 3);
    const late = placeOnFloor(at(11, 15, 5), at(11, 15, 8), day);
    assert.equal(late.x + late.w, 1);
  });

  it('las bahías empiezan a las 06:00', () => {
    assert.equal(bayOfHour(6), 0);
    assert.equal(bayOfHour(23), 17);
    assert.equal(bayOfHour(0), 18);
    assert.equal(bayOfHour(5), 23);
  });
});
