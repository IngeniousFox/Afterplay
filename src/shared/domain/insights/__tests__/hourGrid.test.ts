// QUÉ BLINDA: A1 reparte los segundos de las sesiones medidas por minuto real
// (cruce de medianoche, Nochevieja con filtro de año), descarta las manuales
// y no da franja sin muestra. A8 solo usa logros con fecha fiable, cuenta una
// ráfaga como una «hora con logro», separa por año y agrupa en hora local
// (la misma hora UTC cae en otra celda en otra zona).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { at, session, times, unlock } from './fixtures';
import {
  A1_MIN_SESSIONS,
  A8_MIN_UNLOCKS,
  describeSessionHourGrid,
  describeUnlockHourGrid,
  sessionHourGrid,
  unlockHourGrid,
} from '../hourGrid';

describe('A1 sessionHourGrid', () => {
  it('una sesión de domingo 23:30 a lunes 02:00 pinta tres celdas, todas del domingo (día de juego)', () => {
    const g = sessionHourGrid([session('s1', 'g', at(2026, 8, 9, 23, 30), 150)]);
    assert.equal(g.values[6]![23], 1800);
    assert.equal(g.values[6]![0], 3600);
    assert.equal(g.values[6]![1], 3600);
    assert.equal(g.values[0]![0], 0);
    assert.equal(g.totalSeconds, 9000);
    assert.deepEqual(g.ids[6]![1], ['s1']);
  });

  it('descarta las sesiones manuales y las de duración cero (regla 1)', () => {
    const g = sessionHourGrid([
      session('m', 'g', at(2026, 8, 10, 20), 60, { manual: true }),
      session('z', 'g', at(2026, 8, 10, 20), 0),
    ]);
    assert.equal(g.total, 0);
    assert.equal(g.sample.n, 0);
    assert.equal(g.peak, null);
  });

  it('con año, una noche de Nochevieja es entera del año en que empezó (día de juego)', () => {
    const s = session('s', 'g', at(2025, 12, 31, 23), 120);
    assert.equal(sessionHourGrid([s], 2025).totalSeconds, 7200);
    assert.equal(sessionHourGrid([s], 2026).totalSeconds, 0);
  });

  it('con año, lo que pasa de las 06:00 del 1 de enero ya es del año nuevo', () => {
    const s = session('s', 'g', at(2026, 1, 1, 5), 120);
    assert.equal(sessionHourGrid([s], 2025).totalSeconds, 3600);
    assert.equal(sessionHourGrid([s], 2026).totalSeconds, 3600);
  });

  it('sin muestra suficiente, una sola línea con lo que falta', () => {
    const g = sessionHourGrid(times(3, (i) => session(`s${i}`, 'g', at(2026, 8, 3 + i, 20), 60)));
    assert.equal(g.sample.enough, false);
    assert.equal(
      describeSessionHourGrid(g),
      `${A1_MIN_SESSIONS - 3} more measured sessions to see this.`,
    );
  });

  it('con muestra, la franja de 3 horas con más peso', () => {
    const sessions = [
      ...times(20, (i) => session(`sun${i}`, 'g', at(2026, 1, 4 + 7 * (i % 8), 21), 180)),
      ...times(5, (i) => session(`mon${i}`, 'g', at(2026, 1, 5 + 7 * i, 10), 60)),
    ];
    const g = sessionHourGrid(sessions);
    assert.ok(g.sample.enough);
    assert.deepEqual([g.peak!.day, g.peak!.startHour, g.peak!.endHour], [6, 21, 24]);
    assert.equal(
      describeSessionHourGrid(g),
      'Your slot: Sunday, 21–24 h (92% of your measured time).',
    );
  });
});

describe('A8 unlockHourGrid', () => {
  it('solo cuentan los logros con fecha fiable', () => {
    const g = unlockHourGrid([
      unlock('g', at(2018, 3, 3, 17)),
      unlock('g', at(2018, 3, 3, 18), false),
    ]);
    assert.equal(g.unlocks, 1);
    assert.equal(g.all.total, 1);
  });

  it('una ráfaga de logros del mismo juego en la misma hora cuenta una vez', () => {
    const burst = times(40, (i) => unlock('g', at(2018, 3, 3, 17, i)));
    const g = unlockHourGrid([...burst, unlock('h', at(2018, 3, 3, 17, 5))]);
    assert.equal(g.unlocks, 41);
    assert.equal(g.all.values[5]![17], 2); // sábado 17 h: dos juegos
    assert.deepEqual(g.all.ids[5]![17]!.sort(), ['g', 'h']);
  });

  it('separa por año y cada año tiene su muestra', () => {
    const old = times(A8_MIN_UNLOCKS, (i) => unlock(`g${i}`, at(2014, 6, 7, 16)));
    const recent = times(10, (i) => unlock(`r${i}`, at(2024, 6, 1, 22)));
    const g = unlockHourGrid([...old, ...recent]);
    assert.deepEqual(g.years, [2014, 2024]);
    assert.ok(g.byYear.get(2014)!.sample.enough);
    assert.equal(g.byYear.get(2024)!.sample.enough, false);
    assert.match(describeUnlockHourGrid(g, 2024), /more dated achievements to see this/);
    assert.match(describeUnlockHourGrid(g), /since 2014: you unlock most on Saturday, 14–17 h/);
  });

  it('agrupa en hora local: el mismo instante cae en otra celda en otra zona', () => {
    const instant = Date.UTC(2018, 2, 3, 23, 30); // sábado 23:30 UTC
    const madrid = unlockHourGrid([unlock('g', instant)]);
    assert.equal(madrid.all.values[6]![0], 1); // domingo 00:30 en Madrid
    const previous = process.env.TZ;
    try {
      process.env.TZ = 'America/New_York';
      const ny = unlockHourGrid([unlock('g', instant)]);
      assert.equal(ny.all.values[5]![18], 1); // sábado 18:30 en Nueva York
    } finally {
      process.env.TZ = previous;
    }
  });
});
