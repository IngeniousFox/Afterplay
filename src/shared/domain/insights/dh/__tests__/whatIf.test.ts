import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { whatIf } from '../whatIf';
import { at, ev, plan, pt } from './fixtures';

const NOW = at('2026-11-23T12:00:00Z');

describe('H3 · ¿y si…?', () => {
  const playing = [
    pt({
      gameId: 'p1',
      title: 'Halfway',
      manualHours: 5,
      hltbMainHours: 10,
      genres: ['RPG'],
      events: [ev('started', '2026-10-01')],
    }),
    pt({ gameId: 'p2', title: 'Fresh', hltbMainHours: 2, events: [ev('started', '2026-11-01')] }),
    pt({ gameId: 'inf', endless: true, hltbMainHours: 100, events: [ev('started', '2026-01-01')] }),
    pt({
      gameId: 'done',
      hltbMainHours: 10,
      events: [ev('started', '2026-01-01'), ev('completed', '2026-02-01')],
    }),
  ];
  const planEntries = [
    plan('u2', { title: 'Second', pinned: true, sortKey: 2, hltbMainHours: 6 }),
    plan('u1', { title: 'First', pinned: true, sortKey: 1, hltbMainHours: 4, genres: ['RPG'] }),
    plan('u3', { title: 'No HLTB', pinned: true, sortKey: 3, hltbMainHours: null }),
    plan('big', { title: 'Huge', pinned: true, sortKey: 4, hltbMainHours: 80 }),
    plan('rest', { hltbMainHours: 50 }),
    plan('rest2', { hltbMainHours: null }),
  ];

  it('pone en cola lo empezado y luego Up next, con fechas a tu ritmo', () => {
    const result = whatIf(planEntries, playing, {
      hoursPerWeek: 7,
      now: NOW,
      timeZone: 'UTC',
      ratioByGenre: { RPG: 1.5 },
    });
    assert.deepEqual(
      result.queue.map((item) => [item.gameId, item.remainingHours]),
      [
        ['p2', 2],
        ['p1', 10], // 10 × 1,5 − 5 jugadas
        ['u1', 6], // 4 × 1,5
        ['u2', 6],
        ['big', 80],
      ],
    );
    assert.equal(result.queue[1].ratioSource, 'genre');
    assert.equal(result.queue[0].ratioSource, 'default');
    // 7 h/semana = 1 h/día: p2 acaba en 2 días.
    assert.equal(result.queue[0].finishDayKey, '2026-11-25');
    assert.equal(
      result.upNextDone?.toISOString(),
      new Date(NOW.getTime() + 104 * 86_400_000).toISOString(),
    );
    assert.deepEqual(
      result.skipped.map((item) => [item.gameId, item.reason]),
      [['u3', 'no-estimate']],
    );
    assert.deepEqual(result.plan, {
      estimatedHours: 50,
      withEstimate: 1,
      withoutEstimate: 1,
      weeks: (104 + 50) / 7,
    });
    assert.equal(
      result.sentence.text,
      "At 7 h a week, you'd clear Up next around Mar 7, 2027 and the whole Plan in about 22 weeks.",
    );
  });

  it('«¿y si dejara los de más de N horas?» los saca de la cola y del Plan', () => {
    const result = whatIf(planEntries, playing, {
      hoursPerWeek: 7,
      now: NOW,
      timeZone: 'UTC',
      excludeOverHours: 40,
    });
    assert.equal(
      result.queue.some((item) => item.gameId === 'big'),
      false,
    );
    assert.ok(result.skipped.some((item) => item.gameId === 'big' && item.reason === 'too-long'));
    assert.equal(result.plan.withEstimate, 0);
  });

  it('sin horas por semana no inventa fechas', () => {
    const result = whatIf(planEntries, playing, { hoursPerWeek: 0, now: NOW });
    assert.ok(result.queue.every((item) => item.finishAt === null));
    assert.equal(result.plan.weeks, null);
    assert.equal(result.sentence.text, 'Pick how many hours a week you play to see dates.');
  });

  it('algo pasado de su estimación queda con 0 h pendientes, no negativas', () => {
    const result = whatIf(
      [],
      [
        pt({
          gameId: 'over',
          manualHours: 50,
          hltbMainHours: 10,
          events: [ev('started', '2026-01-01')],
        }),
      ],
      { hoursPerWeek: 5, now: NOW, timeZone: 'UTC' },
    );
    assert.equal(result.queue[0].remainingHours, 0);
    assert.equal(
      result.sentence.text,
      "At 5 h a week, you'd finish what you're playing around Nov 23, 2026.",
    );
  });

  it('sin nada estimable dice cuántos faltan', () => {
    const result = whatIf([plan('x', { pinned: true, hltbMainHours: null })], [], {
      hoursPerWeek: 5,
      now: NOW,
    });
    assert.equal(result.enough, false);
    assert.equal(result.sentence.text, 'Needs 1 more game with an HLTB estimate to show this.');
  });

  it('ratios inválidos caen al ratio por defecto', () => {
    const result = whatIf([plan('x', { pinned: true, genres: ['RPG'] })], [], {
      hoursPerWeek: 5,
      now: NOW,
      ratioByGenre: { RPG: 0 },
      defaultRatio: -2,
    });
    assert.equal(result.queue[0].ratio, 1);
  });
});
