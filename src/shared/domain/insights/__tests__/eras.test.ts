// QUÉ BLINDA: A6 reparte las horas NO medidas de cada partida entre su
// inicio y su fin fechados, decide el juego dominante de cada mes, une meses
// seguidos en eras y deja huecos y picoteo como tramos propios. Un mes con
// sesiones se decide solo con sus sesiones (nunca suma lo reconstruido). Las
// partidas sin fin, o con fechas `year`/`unknown`, no entran.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { at, ev, pt, session } from './fixtures';
import { A6_MIN_MONTHS, describeEras, eras } from '../eras';

const mk = (y: number, m: number): number => y * 12 + (m - 1);

describe('A6 eras', () => {
  it('reparte las horas entre inicio y fin, por tiempo real en cada mes', () => {
    const p = pt({
      gameId: 'moss',
      title: 'Moss',
      hours: 90,
      events: [ev('started', at(2020, 1, 1)), ev('completed', at(2020, 3, 31))],
    });
    const e = eras([p], []);
    assert.equal(e.months.length, 3);
    const jan = e.months[0]!;
    assert.equal(jan.source, 'reconstructed');
    assert.ok(Math.abs(jan.weight - 90 * (31 / 91)) < 0.05);
    assert.equal(e.eras.length, 1);
    assert.equal(e.eras[0]!.months, 3);
    assert.equal(e.used, 1);
  });

  it('un inicio y un fin de mes cubren los meses enteros', () => {
    const p = pt({
      hours: 20,
      events: [ev('started', at(2020, 1, 1), 'month'), ev('dropped', at(2020, 2, 1), 'month')],
    });
    const e = eras([p], []);
    assert.deepEqual(
      e.months.map((m) => m.monthKey),
      [mk(2020, 1), mk(2020, 2)],
    );
  });

  it('sin fin fechado, con precisión year o unknown, o endless sin fin: no entra', () => {
    const playing = pt({ hours: 10, events: [ev('started', at(2020, 1, 1))] });
    const yearly = pt({
      hours: 10,
      events: [ev('started', at(2015, 1, 1), 'year'), ev('completed', at(2015, 6, 1))],
    });
    const unknownEnd = pt({
      hours: 10,
      events: [ev('started', at(2015, 1, 1)), ev('completed', at(2015, 6, 1), 'unknown')],
    });
    const endless = pt({ hours: 300, endless: true, events: [ev('started', at(2019, 1, 1))] });
    const e = eras([playing, yearly, unknownEnd, endless], []);
    assert.equal(e.months.length, 0);
    assert.equal(e.skipped, 4);
  });

  it('un mes sin dominante es picoteo, y los meses vacíos forman su propio tramo', () => {
    const a = pt({
      gameId: 'a',
      hours: 10,
      events: [ev('started', at(2020, 1, 1)), ev('completed', at(2020, 1, 31))],
    });
    const b = pt({
      gameId: 'b',
      hours: 10,
      events: [ev('started', at(2020, 1, 1)), ev('completed', at(2020, 1, 31))],
    });
    const c = pt({
      gameId: 'c',
      hours: 10,
      events: [ev('started', at(2020, 1, 1)), ev('completed', at(2020, 1, 31))],
    });
    const later = pt({
      gameId: 'd',
      title: 'Later',
      hours: 30,
      events: [ev('started', at(2020, 4, 1)), ev('completed', at(2020, 5, 31))],
    });
    const e = eras([a, b, c, later], []);
    assert.deepEqual(
      e.segments.map((s) => [s.kind, s.months]),
      [
        ['mixed', 1],
        ['empty', 2],
        ['game', 2],
      ],
    );
    assert.equal(e.longest!.title, 'Later');
  });

  it('un mes con sesiones se decide solo con ellas; la partida reparte solo lo no medido', () => {
    const p = pt({
      gameId: 'old',
      hours: 100,
      measuredHours: 0,
      events: [ev('started', at(2026, 7, 1)), ev('completed', at(2026, 8, 31))],
    });
    const fresh = pt({ gameId: 'new', hours: 2, measuredHours: 2 });
    const e = eras([p, fresh], [session('s', 'new', at(2026, 8, 10, 20), 120)]);
    const aug = e.months.find((m) => m.monthKey === mk(2026, 8))!;
    assert.equal(aug.source, 'measured');
    assert.equal(aug.gameId, 'new');
    assert.equal(aug.weight, 2);
    const jul = e.months.find((m) => m.monthKey === mk(2026, 7))!;
    assert.equal(jul.source, 'reconstructed');
    assert.equal(jul.gameId, 'old');
  });

  it('frase con eras y sin muestra', () => {
    const long = pt({
      title: 'Cinder Vale',
      hours: 70,
      events: [ev('started', at(2019, 1, 1)), ev('completed', at(2019, 7, 31))],
    });
    const e = eras([long], []);
    assert.ok(e.sample.enough);
    assert.equal(
      describeEras(e),
      '1 era since 2019. The longest: Cinder Vale, 7 months in a row as your main game.',
    );
    const small = eras([], []);
    assert.equal(describeEras(small), `${A6_MIN_MONTHS} more months with dated games to see this.`);
  });
});
