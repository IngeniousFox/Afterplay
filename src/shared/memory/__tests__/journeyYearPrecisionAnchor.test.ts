import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildJourneyTimeline } from '../journeyMonths';
import { computeMonthMetrics, type RecapWorld } from '../recapFacts';
import { listClosedPeriodsWithActivity } from '../chapters';
import { manualHoursAnchorEvent } from '../../playthroughState';

// V14-2 bis: de dónde salía un mes de julio en el Journey sin nada en julio.
//
// El selector de fecha conservaba el día elegido antes al cambiar la precisión
// a Year, así que un «Beaten · 2026» quedaba guardado el 14 de julio, y sus
// horas a mano y su evento caían en julio. Decisión del 2026-12-02: el
// selector guarda el 1 de enero (precisionDate.withPrecision) y, SIN reescribir
// lo guardado, los lectores no colocan una fecha de solo año en ningún mes: el
// Journey la enseña a nivel de año.

describe('V14-2 bis: a year-precision finish stored on a July day', () => {
  const yearOnlyEnd = {
    gameId: 'witch',
    type: 'completed' as const,
    // Picked on 14 July with Day precision, then switched to Year (old picker).
    occurredAt: new Date(2026, 6, 14),
    datePrecision: 'year' as const,
  };
  const anchorEvent = manualHoursAnchorEvent([yearOnlyEnd], undefined, undefined, 'datePrecision');
  const world: RecapWorld = {
    sessions: [],
    events: [yearOnlyEnd],
    titlesByGame: new Map([['witch', 'Celeste Witch']]),
    manualBlocks: [
      {
        gameId: 'witch',
        hours: 5,
        anchor: anchorEvent?.occurredAt ?? null,
        anchorPrecision: anchorEvent?.datePrecision,
      },
    ],
    unlocks: [],
    games: new Map(),
    purchases: [
      {
        gameId: 'witch',
        amount: 20,
        currency: 'EUR',
        occurredAt: new Date(2026, 6, 14),
        datePrecision: 'year',
      },
    ],
  };

  it('puts its hours, its event and its purchase at year level, in no month', () => {
    const timeline = buildJourneyTimeline(world, new Date(2026, 11, 2, 12));
    assert.equal(
      timeline.months.find((month) => month.key === '2026-07'),
      undefined,
      'no phantom July',
    );
    const year = timeline.yearOnly.find((entry) => entry.year === 2026);
    assert.ok(year);
    assert.equal(year.hours, 5);
    assert.deepEqual(
      year.events.map((event) => [event.kind, event.precision]),
      [
        ['finished', 'year'],
        ['bought', 'year'],
      ],
    );
  });

  it('opens no month chapter, but the year still has one when closed', () => {
    assert.equal(computeMonthMetrics(world).size, 0);
    const periods = listClosedPeriodsWithActivity(
      [],
      world.events,
      new Date(2027, 1, 1, 12),
      world.manualBlocks,
    );
    assert.deepEqual(periods.months, []);
    assert.deepEqual(periods.years, [{ type: 'year', year: 2026 }]);
  });

  it('a month-precision date still counts in its month', () => {
    const monthOnly = { ...yearOnlyEnd, datePrecision: 'month' as const };
    const timeline = buildJourneyTimeline(
      { ...world, events: [monthOnly], manualBlocks: [], purchases: [] },
      new Date(2026, 11, 2, 12),
    );
    assert.ok(timeline.months.find((month) => month.key === '2026-07'));
    assert.deepEqual(timeline.yearOnly, []);
  });
});
