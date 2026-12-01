// QUÉ BLINDA: el camino a casa de la balda de abajo. Las frases de sus
// etiquetas y cantos («out 11 days», «about 14h», «4 on their way, the next in
// 25 days», en singular cuando toca) y su geometría: farolas cada dos semanas,
// cada encargo tan lejos de la puerta como días le faltan, las etiquetas
// repartidas en el orden de la calle y los paquetes con fechas juntas
// apilados en vez de pisarse. Puro, sin React.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ROAD_LAMPS, roadAt, roadLevels, tagAt } from '../road';
import { aboutHours, atDoorSub, inDays, onOrderSub, outWord } from '../words';

describe('el camino a casa: las palabras', () => {
  it('lo que lleva fuera un paquete y lo que le falta a un encargo', () => {
    assert.equal(outWord(0), 'out today');
    assert.equal(outWord(1), 'out 1 day');
    assert.equal(outWord(11), 'out 11 days');
    assert.equal(inDays(1), 'tomorrow');
    assert.equal(inDays(25), 'in 25 days');
  });

  it('tus horas, a la hora y con la duración de la casa', () => {
    assert.equal(aboutHours(13.6), 'about 14h');
    assert.equal(aboutHours(0.3), 'about 1h');
    assert.equal(aboutHours(1204.2), 'about 1,204h');
    assert.equal(aboutHours(null), 'not timed yet');
  });

  it('los cantos cuentan, en singular cuando toca, y callan vacíos', () => {
    assert.equal(onOrderSub([25, 53, 63, 88]), '4 on their way, the next in 25 days');
    assert.equal(onOrderSub([40, 1]), '2 on their way, the next tomorrow');
    assert.equal(onOrderSub([25]), '1 on its way, in 25 days');
    assert.equal(onOrderSub([]), null);
    assert.equal(atDoorSub(5), '5 out, not on the pile yet');
    assert.equal(atDoorSub(1), '1 out, not on the pile yet');
    assert.equal(atDoorSub(0), null);
  });
});

describe('el camino a casa: la geometría', () => {
  it('una farola cada dos semanas dentro de los 90 días', () => {
    assert.deepEqual(
      ROAD_LAMPS.map((lamp) => lamp.label),
      ['2 wk', '4 wk', '6 wk', '8 wk', '10 wk', '12 wk'],
    );
    assert.deepEqual(
      ROAD_LAMPS.map((lamp) => lamp.days),
      [14, 28, 42, 56, 70, 84],
    );
  });

  it('cada encargo está tan lejos de la puerta (a la derecha) como días le faltan', () => {
    assert.equal(roadAt(0), 100);
    assert.equal(roadAt(45), 50);
    assert.equal(roadAt(90), 0);
    assert.equal(roadAt(400), 0);
    assert.ok(roadAt(1) > roadAt(25));
  });

  it('las etiquetas se reparten a partes iguales, la más cercana a la derecha', () => {
    assert.deepEqual(
      [0, 1, 2, 3].map((index) => tagAt(index, 4)),
      [87.5, 62.5, 37.5, 12.5],
    );
    assert.equal(tagAt(0, 1), 50);
  });

  it('con fechas juntas, los paquetes se apilan; separados, cada uno en la calzada', () => {
    assert.deepEqual(roadLevels([20, 21, 22, 60]), [0, 1, 2, 0]);
    assert.deepEqual(roadLevels([10, 30, 50, 70]), [0, 0, 0, 0]);
    assert.deepEqual(roadLevels([5, 5]), [0, 1]);
    assert.deepEqual(roadLevels([]), []);
  });
});
