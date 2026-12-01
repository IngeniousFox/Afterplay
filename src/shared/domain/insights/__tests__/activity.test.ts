// QUÉ BLINDA: A9 suma estados, compras y días con logro por mes, descarta
// las fechas `year`/`unknown` y los logros no fiables, y rellena la rejilla
// sin huecos de años. A2 usa las horas medidas solo si hay años de sesiones;
// si no, cae a la actividad de A9 (nunca suma las dos), y la media de un mes
// solo cuenta los años en los que ese mes tenía datos.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { at, ev, pt, session, times, unlock } from './fixtures';
import { A9_MIN_ACTIVE_MONTHS, activityMonths, describeActivityMonths } from '../activityMonths';
import { describeTypicalYear, typicalYear } from '../typicalYear';

describe('A9 activityMonths', () => {
  it('suma las tres fuentes y cuenta días con logro, no logros', () => {
    const p = pt({
      gameId: 'a',
      events: [ev('started', at(2018, 3, 2)), ev('completed', at(2018, 3, 20))],
      spend: [{ amount: 20, at: at(2018, 3, 1) }],
    });
    const unlocks = [
      ...times(30, (i) => unlock('a', at(2018, 3, 5, 10, i))),
      unlock('a', at(2018, 3, 6)),
      unlock('b', at(2018, 3, 6), false),
    ];
    const a = activityMonths([p], unlocks);
    const march = a.months.get(2018 * 12 + 2)!;
    assert.equal(march.stateEvents, 2);
    assert.equal(march.purchases, 1);
    assert.equal(march.unlocks, 31);
    assert.equal(march.unlockDays, 2);
    assert.equal(march.score, 5);
    assert.deepEqual(march.gameIds, ['a']);
  });

  it('las fechas year y unknown no dicen el mes y se descartan', () => {
    const p = pt({
      events: [ev('started', at(2015, 1, 1), 'year'), ev('dropped', at(2026, 1, 1), 'unknown')],
    });
    const a = activityMonths([p], []);
    assert.equal(a.months.size, 0);
    assert.equal(a.skippedImprecise, 2);
  });

  it('la rejilla va del primer al último año sin huecos, y elige el año más intenso', () => {
    const early = pt({ events: [ev('started', at(2014, 5, 1), 'month')] });
    const late = pt({
      events: times(12, (m) => ev('started', at(2018, m + 1, 3))),
    });
    const a = activityMonths([early, late], []);
    assert.deepEqual(a.years, [2014, 2015, 2016, 2017, 2018]);
    assert.equal(a.grid[1]![0]!.score, 0);
    assert.equal(a.busiestYear!.year, 2018);
    assert.ok(a.sample.enough);
    assert.match(describeActivityMonths(a), /^2018 was your busiest year/);
  });

  it('sin meses suficientes, una línea', () => {
    const a = activityMonths([pt({ events: [ev('started', at(2018, 1, 1))] })], []);
    assert.equal(
      describeActivityMonths(a),
      `${A9_MIN_ACTIVE_MONTHS - 1} more months with activity to see this.`,
    );
  });
});

describe('A2 typicalYear', () => {
  it('con pocos años de sesiones usa la actividad reconstruida, sin sumarle horas', () => {
    const p = pt({
      events: [2016, 2017, 2018].flatMap((y) => [
        ev('started', at(y, 8, 1)),
        ev('dropped', at(y, 8, 9)),
      ]),
    });
    const sessions = [session('s', 'g', at(2026, 8, 1, 20), 600)];
    const t = typicalYear(sessions, activityMonths([p], []), 2026);
    assert.equal(t.basis, 'activity');
    assert.equal(t.unit, 'activity');
    assert.deepEqual(t.averageYears, [2016, 2017, 2018]);
    assert.equal(t.peak!.month, 7);
    assert.equal(t.average[7], 2);
    assert.match(describeTypicalYear(t), /^August is your month: \+\d+% activity/);
  });

  it('con años de sesiones usa horas medidas y parte la sesión de fin de mes a las 06:00', () => {
    // Del 1 de febrero a las 05:00 a las 07:00: la primera hora es aún la
    // noche del 31 de enero (día de juego), la segunda ya es febrero.
    const sessions = [
      session('a', 'g', at(2024, 2, 1, 5), 120),
      session('b', 'g', at(2025, 1, 10, 20), 60),
      session('c', 'g', at(2026, 1, 10, 20), 30),
    ];
    const t = typicalYear(sessions, null, 2026);
    assert.equal(t.basis, 'measured');
    assert.deepEqual(t.averageYears, [2024, 2025]);
    assert.equal(t.average[0], 1); // (1 h de 2024 + 1 h de 2025) / 2
    assert.equal(t.selected[0], 0.5);
    assert.equal(t.selected[5], null); // fuera del tramo con datos
  });

  it('un año a medias no hunde la media de los meses que aún no tenía', () => {
    const p = pt({
      events: [
        ev('started', at(2016, 11, 1)),
        ev('started', at(2017, 3, 1)),
        ev('started', at(2018, 3, 1)),
      ],
    });
    const t = typicalYear([], activityMonths([p], []), 2019);
    // Marzo: 2017 y 2018 (2016 aún no tenía datos en marzo).
    assert.equal(t.average[2], 1);
  });

  it('sin años suficientes, una línea', () => {
    const t = typicalYear([], activityMonths([], []), 2026);
    assert.equal(t.sample.enough, false);
    assert.equal(describeTypicalYear(t), '2 more years of history to see this.');
  });
});
