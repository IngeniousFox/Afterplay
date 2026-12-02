// QUÉ BLINDA: los hábitos que salen de sesiones MEDIDAS.
// - A3: semanas de lunes a domingo, juegos distintos y cuota del dominante;
//   una sesión que cruza la medianoche del domingo cuenta en las dos semanas.
// - A4: los huecos entre sesiones del mismo juego terminan en regreso; el
//   último parón está abierto (censurado) y baja la probabilidad de volver.
// - A5: un día activo necesita minutos de verdad, la racha se corta con un
//   hueco y en el cambio de año, y antes de la primera sesión no hay tramo.
// - A7: solo juegos con 5 sesiones y 8 semanas de observación; reparte por
//   semanas exactas y promedia por juego.
// Todas descartan las sesiones manuales.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { at, session, times } from './fixtures';
import { A3_MIN_WEEKS, describeFocus, focus } from '../focus';
import { A4_MIN_BREAKS, describeReturns, returnRateAfter, returns } from '../returns';
import { A5_MIN_ACTIVE_DAYS, consistency, describeConsistency } from '../consistency';
import { A7_MIN_GAMES, describeHookCurve, hookCurve } from '../hookCurve';

describe('A3 focus', () => {
  it('cuenta juegos distintos por semana y la cuota del dominante', () => {
    const f = focus([
      session('a', 'g1', at(2026, 8, 3, 20), 180),
      session('b', 'g2', at(2026, 8, 4, 20), 60),
      session('c', 'g1', at(2026, 8, 11, 20), 60),
    ]);
    assert.equal(f.weeks.length, 2);
    assert.equal(f.weeks[0]!.games, 2);
    assert.equal(f.weeks[0]!.dominantGameId, 'g1');
    assert.equal(f.weeks[0]!.dominantShare, 0.75);
    assert.equal(f.singleGameShare, 0.5);
  });

  it('una noche del domingo que pasa de medianoche es del domingo; la que cruza las 06:00 del lunes cuenta en las dos semanas', () => {
    assert.deepEqual(
      focus([session('n', 'g1', at(2026, 8, 9, 23), 120)]).weeks.map((w) => w.weekStart),
      [at(2026, 8, 3)],
    );
    const f = focus([session('a', 'g1', at(2026, 8, 10, 5), 120)]);
    assert.deepEqual(
      f.weeks.map((w) => w.weekStart),
      [at(2026, 8, 3), at(2026, 8, 10)],
    );
  });

  it('las manuales no cuentan; sin semanas suficientes, una línea', () => {
    const f = focus([session('m', 'g', at(2026, 8, 3), 60, { manual: true })]);
    assert.equal(f.weeks.length, 0);
    assert.equal(describeFocus(f), `${A3_MIN_WEEKS} more weeks with measured play to see this.`);
  });

  it('con muestra, la frase dice qué parte de las semanas son de un juego', () => {
    const f = focus(
      times(10, (i) => session(`s${i}`, 'g', at(2026, 1, 5 + 7 * i, 20), 60)),
      2026,
    );
    assert.equal(f.singleGameShare, 1);
    assert.equal(
      describeFocus(f),
      'You play one game at a time: 100% of your weeks are single-game weeks.',
    );
    assert.equal(f.byYear[0]!.year, 2026);
  });
});

describe('A4 returns', () => {
  it('cada hueco entre sesiones del mismo juego es un regreso; el último parón está abierto', () => {
    const r = returns(
      [
        session('a', 'g', at(2026, 1, 1, 20), 60),
        session('b', 'g', at(2026, 1, 11, 21), 60),
        session('c', 'h', at(2026, 1, 1, 20), 60),
      ],
      at(2026, 3, 2, 20),
    );
    assert.equal(r.gaps.length, 1);
    assert.equal(r.gaps[0]!.returnSessionId, 'b');
    assert.equal(Math.round(r.gaps[0]!.days), 10);
    assert.equal(r.open.length, 2);
  });

  it('la probabilidad de volver tras X días cuenta los parones abiertos como en riesgo', () => {
    // 5 juegos vuelven tras 30 días; 5 llevan 60 días sin tocarse.
    const sessions = [
      ...times(5, (i) => [
        session(`a${i}`, `back${i}`, at(2026, 1, 1, 20), 60),
        session(`b${i}`, `back${i}`, at(2026, 1, 31, 20), 60),
      ]).flat(),
      ...times(5, (i) => session(`c${i}`, `gone${i}`, at(2026, 1, 31, 20), 60)),
    ];
    const r = returns(sessions, at(2026, 4, 1, 20));
    const at21 = r.curve.find((p) => p.days === 21)!;
    assert.equal(at21.returned, 5);
    assert.equal(at21.atRisk, 15); // 5 regresos + 5 abiertos de los que volvieron + 5 perdidos
    assert.equal(at21.rate, 1 / 3);
    assert.equal(returnRateAfter(r, 25), 1 / 3);
    assert.equal(r.curve.find((p) => p.days === 365)!.rate, null);
  });

  it('separa los grandes regresos y no da frase sin muestra', () => {
    const r = returns(
      [session('a', 'g', at(2024, 1, 1), 60), session('b', 'g', at(2025, 6, 1), 60)],
      at(2026, 1, 1),
    );
    assert.equal(r.bigReturns.length, 1);
    assert.equal(r.buckets[4]!.count, 1);
    assert.equal(
      describeReturns(r),
      `${A4_MIN_BREAKS - 1} more breaks between sessions to see this.`,
    );
  });
});

describe('A5 consistency', () => {
  it('un rabo de dos minutos pasada la medianoche no inventa un día activo', () => {
    const c = consistency([session('a', 'g', at(2026, 8, 3, 22, 0), 122)], at(2026, 8, 4, 12));
    assert.equal(c.activeDays, 1);
    assert.equal(c.spanDays, 2);
  });

  it('la racha se corta con un hueco; la de cada año, en el cambio de año, y la de toda la vida lo cruza (P3-H6)', () => {
    const days = [
      at(2025, 12, 30, 20),
      at(2025, 12, 31, 20),
      at(2026, 1, 1, 20),
      at(2026, 1, 2, 20),
      at(2026, 1, 3, 20),
      at(2026, 1, 5, 20),
    ];
    const c = consistency(
      days.map((d, i) => session(`s${i}`, 'g', d, 60)),
      at(2026, 1, 10),
    );
    assert.deepEqual(
      c.longestStreakByYear.map((s) => [s.year, s.days]),
      [
        [2025, 2],
        [2026, 3],
      ],
    );
    // All time: 30 Dec to 3 Jan, the same run Sessions and Home count.
    assert.equal(c.longestStreak!.days, 5);
    assert.equal(c.longestStreak!.start, at(2025, 12, 30));
    const in2026 = consistency(
      days.map((d, i) => session(`s${i}`, 'g', d, 60)),
      at(2026, 1, 10),
      2026,
    );
    assert.equal(in2026.longestStreak!.days, 3);
  });

  it('con año, el tramo va del 1 de enero (o la primera sesión) al 31 de diciembre (o hoy)', () => {
    const sessions = times(12, (i) => session(`s${i}`, 'g', at(2026, 7, 1 + i * 2, 20), 60));
    const c = consistency(sessions, at(2026, 7, 31, 12), 2026);
    assert.equal(c.spanDays, 31);
    assert.equal(c.activeDays, 12);
    assert.ok(c.sample.enough);
    assert.match(describeConsistency(c), /^You play on 39% of your days, about 2\.7 a week\./);
    assert.equal(c.weeks[0]!.weekStart, at(2026, 6, 29));
  });

  it('sin sesiones no hay tramo inventado y la frase pide días', () => {
    const c = consistency([], at(2026, 7, 31));
    assert.equal(c.activeDays, 0);
    assert.equal(
      describeConsistency(c),
      `${A5_MIN_ACTIVE_DAYS} more days with measured play to see this.`,
    );
  });
});

describe('A7 hookCurve', () => {
  const now = at(2026, 12, 1);

  it('solo juegos con 5 sesiones y al menos 8 semanas desde la primera', () => {
    const early = times(5, (i) => session(`e${i}`, 'early', at(2026, 7, 1 + i), 60));
    const recent = times(5, (i) => session(`r${i}`, 'recent', at(2026, 11, 20 + i), 60));
    const few = times(4, (i) => session(`f${i}`, 'few', at(2026, 7, 1 + i), 60));
    const h = hookCurve([...early, ...recent, ...few], now);
    assert.deepEqual(h.gameIds, ['early']);
    assert.equal(h.weeks[0], 1);
  });

  it('promedia cuotas por juego: un juego largo no tapa a los demás', () => {
    const big = [
      ...times(4, (i) => session(`b${i}`, 'big', at(2026, 6, 1 + i), 600)),
      session('b9', 'big', at(2026, 6, 15), 600),
    ];
    const small = [
      ...times(3, (i) => session(`s${i}`, 'small', at(2026, 6, 1 + i), 60)),
      ...times(2, (i) => session(`t${i}`, 'small', at(2026, 8, 1 + i), 60)),
    ];
    const h = hookCurve([...big, ...small], now);
    // big: 80 % en la semana 0, 20 % en la 2; small: 60 % en la semana 0, 40 % después de la 8.
    assert.ok(Math.abs(h.weeks[0]! - 0.7) < 1e-9);
    assert.ok(Math.abs(h.weeks[2]! - 0.1) < 1e-9);
    assert.ok(Math.abs(h.later - 0.2) < 1e-9);
    assert.equal(h.retained.find((r) => r.week === 2)!.share, 1);
    assert.equal(h.retained.find((r) => r.week === 3)!.share, 0.5);
  });

  it('sin juegos suficientes, una línea', () => {
    assert.equal(
      describeHookCurve(hookCurve([], now)),
      `${A7_MIN_GAMES} more games with five measured sessions to see this.`,
    );
  });
});
