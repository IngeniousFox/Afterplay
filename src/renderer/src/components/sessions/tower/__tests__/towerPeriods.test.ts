import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { periodRange } from '../../journalFilters';
import { lightsFromManualHours, lightsFromSessions } from '../towerLights';
import {
  buildTower,
  floorKeyOfLight,
  inPeriod,
  legendGames,
  scopedCoarse,
  scopedDays,
  towerFacts,
  type Scope,
  type TowerFacts,
  type TowerLight,
} from '../towerModel';
import {
  coarseFits,
  dateOfKey,
  dayKeyOf,
  floorDayOf,
  floorKeyOf,
  floorsFilter,
  nextFloorEdge,
  placeOnFloor,
} from '../towerTime';
import { clockSpan } from '../towerWords';

// UNA SOLA REGLA PARA EL DÍA Y EL PERIODO DE UNA SESIÓN (SES-H16, H17, H18,
// H19, H12): el piso de 06:00 a 06:00 en que empezó. El marcador (los pisos
// del alcance), el edificio y el diario (floorsFilter) cuentan igual.

const at = (y: number, m: number, d: number, h: number, min = 0): number =>
  new Date(y, m - 1, d, h, min).getTime();

let counter = 0;
const light = (
  gameId: string,
  start: number,
  minutes: number,
  extra: Partial<TowerLight> = {},
): TowerLight => ({
  id: `p${(counter += 1)}`,
  gameId,
  start,
  end: start + minutes * 60_000,
  seconds: minutes * 60,
  precision: 'datetime',
  live: false,
  remote: false,
  pending: false,
  note: false,
  unlocks: [],
  manual: false,
  deviceId: 'pc',
  ...extra,
});

/** El alcance de un periodo tal como lo arma la pantalla: los pisos del periodo de hoy. */
const scopeOf = (period: 'week' | 'month' | 'year' | 'all', now: number): Scope => {
  const range = periodRange(period, floorDayOf(now));
  return {
    from: range.from ? dayKeyOf(range.from) : null,
    to: range.to ? dayKeyOf(range.to) : null,
    gameId: null,
  };
};

/** Lo que entra en la ventana del diario con la regla de los pisos (lo que hace el SQL). */
const inDiary = (
  filter: ReturnType<typeof floorsFilter>,
  start: number,
  precision: TowerLight['precision'],
): boolean => {
  const within = (from: Date | null, to: Date | null): boolean =>
    (from === null || start >= from.getTime()) && (to === null || start < to.getTime());
  if (precision === 'datetime') return within(filter.floors.timedFrom, filter.floors.timedTo);
  if (precision === 'day') return within(filter.from, filter.to);
  return filter.floors.coarse.includes(precision) && within(filter.from, filter.to);
};

const marker = (
  lights: TowerLight[],
  now: number,
  period: 'week' | 'month' | 'year' | 'all',
): TowerFacts => {
  const tower = buildTower(lights, [], now);
  const scope = scopeOf(period, now);
  return towerFacts(scopedDays(tower, scope), tower.today, scopedCoarse(lights, scope));
};

describe('the day and the period of a session', () => {
  it('a 02:59 session on the first of a month belongs to the last floor of the month before', () => {
    const night = light('lantern', at(2026, 11, 1, 2, 59), 2);
    assert.equal(floorKeyOfLight(night), '2026-10-31');
    const now = at(2026, 11, 1, 12);
    assert.equal(marker([night], now, 'month').sessions, 0);
    assert.equal(
      inDiary(floorsFilter(periodRange('month', floorDayOf(now))), night.start, 'datetime'),
      false,
    );
    // Y sí en octubre: los dos lados cuentan igual.
    const october = at(2026, 10, 31, 20);
    assert.equal(marker([night], october, 'month').sessions, 1);
    assert.equal(
      inDiary(floorsFilter(periodRange('month', floorDayOf(october))), night.start, 'datetime'),
      true,
    );
  });

  it('the same on the first of a year', () => {
    const night = light('lantern', at(2026, 1, 1, 1, 59), 2);
    const now = at(2026, 1, 1, 12);
    assert.equal(marker([night], now, 'year').sessions, 0);
    assert.equal(
      inDiary(floorsFilter(periodRange('year', floorDayOf(now))), night.start, 'datetime'),
      false,
    );
    const lastYear = at(2025, 12, 31, 22);
    assert.equal(marker([night], lastYear, 'year').sessions, 1);
  });

  it('today is the floor of now: at 00:30 on Monday it is still Sunday, and the week has not turned', () => {
    const now = at(2026, 11, 30, 0, 30); // lunes
    assert.equal(dayKeyOf(floorDayOf(now)), '2026-11-29');
    const range = periodRange('week', floorDayOf(now));
    assert.equal(dayKeyOf(range.from as Date), '2026-11-23');
    // A las 06:00 sí.
    assert.equal(
      dayKeyOf(periodRange('week', floorDayOf(at(2026, 11, 30, 6))).from as Date),
      '2026-11-30',
    );
  });

  it('a live session started on Sunday 23:57 counts in that week, in the marker and in the diary', () => {
    const now = at(2026, 11, 30, 0, 1);
    const [live] = lightsFromSessions(
      [
        {
          id: 'live',
          gameId: 'lantern',
          startedAt: new Date(at(2026, 11, 29, 23, 57)),
          endedAt: null,
          durationSec: null,
          datePrecision: 'datetime',
          hasNote: false,
          isManual: false,
          deviceId: 'pc',
          lastHeartbeatAt: null,
        },
      ],
      [],
      now,
      'pc',
    );
    assert.ok(live?.live);
    const facts = marker([live as TowerLight], now, 'week');
    assert.equal(facts.sessions, 1);
    assert.equal(facts.litDays, 1);
    assert.equal(Math.round(facts.seconds), 240);
    assert.equal(
      inDiary(
        floorsFilter(periodRange('week', floorDayOf(now))),
        (live as TowerLight).start,
        'datetime',
      ),
      true,
    );
    // Pasadas las 06:00 del lunes sigue en el piso del domingo: la pantalla
    // lo dice (no desaparece en silencio), pero no cuenta en la semana nueva.
    const later = at(2026, 11, 30, 6, 30);
    assert.equal(inPeriod(floorKeyOfLight(live as TowerLight), scopeOf('week', later)), false);
  });

  it('a session dated in the future shows in the building and counts, as the diary lists it', () => {
    const now = at(2026, 12, 1, 12);
    const ahead = light('lantern', at(2026, 12, 2, 20), 30);
    const tower = buildTower([light('lantern', at(2026, 11, 20, 20), 30), ahead], [], now);
    assert.ok(tower.floors.has('2026-12-02'));
    assert.equal(tower.today, '2026-12-01');
    assert.equal(marker([ahead], now, 'month').sessions, 1);
    assert.equal(marker([ahead], now, 'all').sessions, 1);
    assert.equal(
      inDiary(floorsFilter(periodRange('month', floorDayOf(now))), ahead.start, 'datetime'),
      true,
    );
  });

  it('the screen ticks to the next floor at 06:00', () => {
    assert.equal(nextFloorEdge(at(2026, 10, 28, 5, 56)), at(2026, 10, 28, 6));
    assert.equal(nextFloorEdge(at(2026, 10, 28, 6, 1)), at(2026, 10, 29, 6));
  });

  it('the diary window: 06:00 for timed sessions, midnight for day-only, whole months and years only where they fit', () => {
    const month = floorsFilter(periodRange('month', new Date(2026, 10, 14)));
    assert.equal(month.floors.timedFrom?.getTime(), at(2026, 11, 1, 6));
    assert.equal(month.floors.timedTo?.getTime(), at(2026, 12, 1, 6));
    assert.deepEqual(month.floors.coarse, ['month']);
    assert.deepEqual(floorsFilter(periodRange('year', new Date(2026, 10, 14))).floors.coarse, [
      'month',
      'year',
    ]);
    assert.deepEqual(floorsFilter(periodRange('week', new Date(2026, 10, 14))).floors.coarse, []);
    assert.deepEqual(floorsFilter(periodRange('all', new Date(2026, 10, 14))).floors.coarse, [
      'month',
      'year',
    ]);
  });

  it('a month-only entry counts in its month, its year and all time, never in a week', () => {
    const coarse = light('meridian', at(2026, 5, 1, 0), 9 * 60, {
      precision: 'month',
      manual: true,
    });
    assert.equal(coarseFits(coarse.start, 'month', { from: '2026-05-01', to: '2026-06-01' }), true);
    assert.equal(coarseFits(coarse.start, 'month', { from: '2026-01-01', to: '2027-01-01' }), true);
    assert.equal(
      coarseFits(coarse.start, 'month', { from: '2026-04-27', to: '2026-05-04' }),
      false,
    );
    assert.equal(marker([coarse], at(2026, 5, 20, 12), 'month').seconds, 9 * 3600);
    assert.equal(marker([coarse], at(2026, 5, 20, 12), 'week').seconds, 0);
    assert.equal(marker([coarse], at(2026, 5, 20, 12), 'all').sessions, 1);
    const legend = legendGames([], [coarse]);
    assert.equal(legend[0]?.seconds, 9 * 3600);
  });
});

describe('the end of daylight saving', () => {
  // Busca el cambio de otoño en la zona de la máquina; sin cambio de hora, no hay nada que probar.
  const fallBack = (() => {
    for (let t = at(2026, 1, 1, 0); t < at(2027, 1, 1, 0); t += 3600_000) {
      if (new Date(t + 3600_000).getTimezoneOffset() > new Date(t).getTimezoneOffset()) {
        return t + 3600_000;
      }
    }
    return null;
  })();

  it('a three-minute session across the change reads unambiguously and stays three minutes wide', (context) => {
    if (fallBack === null) {
      context.skip('this time zone has no daylight saving');
      return;
    }
    const start = fallBack - 81_000;
    const end = fallBack + 118_000;
    const span = clockSpan(start, end, '24h');
    assert.match(span, /\(clocks went back\)$/);
    const { w } = placeOnFloor(start, end, dateOfKey(floorKeyOf(start)));
    assert.equal(Math.round(w * 86_400), 199);
  });

  it('without a change, the span is plain', () => {
    assert.equal(clockSpan(at(2026, 6, 1, 18, 1), at(2026, 6, 1, 20, 10), '24h'), '18:01 to 20:10');
  });
});

type ManualGame = Parameters<typeof lightsFromManualHours>[0][number];
type ManualEvent = Parameters<typeof lightsFromManualHours>[1][number];

describe('hours written down by hand in Edit (manualHours)', () => {
  const game = (id: string, hours: number, extra: { endless?: boolean } = {}): ManualGame => ({
    id,
    endless: extra.endless ?? false,
    addedAt: new Date(2026, 0, 1),
    promotedAt: null,
    manualIterations: [{ iterationId: `${id}-1`, hours, year: 2026 }],
  });
  const event = (
    gameId: string,
    type: 'completed' | 'started',
    occurredAt: Date,
    datePrecision: 'datetime' | 'day' | 'month' | 'year' | 'unknown',
  ): ManualEvent => ({ iterationId: `${gameId}-1`, type, occurredAt, datePrecision });

  it('a day-dated finish puts a hatched mark on that floor, counted in the period but not in the day nor as a session', () => {
    const { lights, undated } = lightsFromManualHours(
      [game('salt', 5)],
      [event('salt', 'completed', new Date(2026, 10, 10), 'day')],
    );
    assert.equal(undated.seconds, 0);
    assert.equal(lights.length, 1);
    const hand = lights[0] as TowerLight;
    assert.equal(hand.precision, 'day');
    assert.equal(floorKeyOfLight(hand), '2026-11-10');
    const tower = buildTower(lights, [], at(2026, 11, 20, 12));
    const floor = tower.floors.get('2026-11-10');
    assert.equal(floor?.hand.length, 1);
    // P3-H3: lo apuntado a mano no es tiempo de ese día; va aparte.
    assert.equal(floor?.seconds, 0);
    assert.equal(floor?.handSeconds, 5 * 3600);
    const facts = marker(lights, at(2026, 11, 20, 12), 'month');
    assert.equal(facts.seconds, 5 * 3600);
    assert.equal(facts.handSeconds, 5 * 3600);
    assert.equal(facts.sessions, 0);
    assert.equal(facts.litDays, 0);
  });

  it('a finish with a time of day goes to the 06:00 floor of that time', () => {
    const { lights } = lightsFromManualHours(
      [game('salt', 2)],
      [event('salt', 'completed', new Date(2026, 11, 1, 3, 0), 'datetime')],
    );
    assert.equal(floorKeyOfLight(lights[0] as TowerLight), '2026-11-30');
  });

  it('a month or a year goes to the line at the foot of that month', () => {
    const { lights } = lightsFromManualHours(
      [game('a', 3), game('b', 4)],
      [
        event('a', 'completed', new Date(2026, 2, 1), 'month'),
        event('b', 'completed', new Date(2025, 0, 1), 'year'),
      ],
    );
    assert.deepEqual(
      lights.map((entry) => entry.precision),
      ['month', 'year'],
    );
    const tower = buildTower(
      [...lights, light('a', at(2026, 3, 10, 20), 60), light('b', at(2025, 6, 10, 20), 60)],
      [],
      at(2026, 3, 20, 12),
    );
    const march = tower.months.find((month) => month.key === '2026-03');
    assert.equal(march?.coarse[0]?.seconds, 3 * 3600);
  });

  it('with no date (or an endless game, or only the paperwork of adding it), it stays on the street', () => {
    const { lights, undated } = lightsFromManualHours(
      [game('a', 3), game('b', 4, { endless: true }), game('c', 1)],
      [
        event('b', 'completed', new Date(2026, 2, 1), 'day'),
        event('c', 'completed', new Date(2026, 2, 1), 'unknown'),
      ],
    );
    assert.equal(lights.length, 0);
    assert.equal(undated.seconds, 8 * 3600);
    assert.equal(undated.games, 3);
  });
});

describe('How long you sit', () => {
  it('with no sitting of five minutes, the figures are of every closed session and say so', () => {
    const now = at(2026, 11, 20, 12);
    const lights = [1, 2, 3, 4].map((minutes) =>
      light('quick', at(2026, 11, 18, 20, minutes * 10), minutes),
    );
    const facts = marker(lights, now, 'all');
    assert.equal(facts.allShort, true);
    assert.equal(facts.usual, 180);
    assert.equal(facts.average, 150);
  });
});
