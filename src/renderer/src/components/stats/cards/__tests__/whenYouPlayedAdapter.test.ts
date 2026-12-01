// QUÉ BLINDA: el adaptador de «When you played» deja fuera lo que no tiene
// reloj (manuales, abiertas), aplica Device solo a las sesiones, pasa solo
// los logros fiables, corta por año al sumar por juego, y arma la tira de A3,
// la serie de A5 y los días de H5 sin perder juegos. Y los titulares del
// capítulo solo existen con otro año con el que comparar.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { consistency } from '../../../../../../shared/domain/insights/consistency';
import { focus } from '../../../../../../shared/domain/insights/focus';
import { biggestDays } from '../../../../../../shared/domain/insights/dh/records';
import { allSessionsRange } from '../useAllSessions';
import {
  activeDaysByGame,
  closedMeasuredSessions,
  consistencyPoints,
  dayKeyToMs,
  dominatedWeeksByGame,
  focusStrip,
  gamesPhrase,
  memorableDays,
  monthTicks,
  secondsByGame,
  toDhSessions,
  toInsightSessions,
  toInsightUnlocks,
  unlocksByGame,
  yearOrNull,
  type ChapterSessionRow,
} from '../whenYouPlayedAdapter';
import { biggestDayHeadline, consistencyHeadline, focusHeadline } from '../whenYouPlayedHeadlines';

const row = (
  id: string,
  gameId: string,
  start: Date,
  hours: number,
  extra: Partial<ChapterSessionRow> = {},
): ChapterSessionRow => ({
  id,
  gameId,
  gameTitle: `Game ${gameId}`,
  coverUrl: null,
  startedAt: start,
  endedAt: new Date(start.getTime() + hours * 3_600_000),
  durationSec: hours * 3600,
  isManual: false,
  deviceId: 'pc-a',
  ...extra,
});

describe('whenYouPlayedAdapter', () => {
  it('solo sesiones medidas y cerradas, y Device filtra', () => {
    const rows = [
      row('a', 'g1', new Date(2026, 6, 1, 20), 1),
      row('manual', 'g1', new Date(2026, 6, 2, 20), 1, { isManual: true }),
      row('open', 'g1', new Date(2026, 6, 3, 20), 1, { endedAt: null, durationSec: null }),
      row('b', 'g2', new Date(2026, 6, 4, 20), 2, { deviceId: 'laptop' }),
    ];
    assert.deepEqual(
      closedMeasuredSessions(rows, null).map((s) => s.id),
      ['a', 'b'],
    );
    assert.deepEqual(
      closedMeasuredSessions(rows, 'laptop').map((s) => s.id),
      ['b'],
    );
    const [insight] = toInsightSessions([rows[0]!]);
    assert.equal(insight!.sessionId, 'a');
    assert.equal(insight!.durationSec, 3600);
    assert.equal(insight!.startedAt, rows[0]!.startedAt.getTime());
    const [dh] = toDhSessions([rows[0]!]);
    assert.equal(dh!.measured, true);
    assert.equal(dh!.gameTitle, 'Game g1');
  });

  it('el rango de sesiones no recorta por hoy (STA-H5) y no depende de la hora', () => {
    const a = allSessionsRange();
    const b = allSessionsRange();
    // Una sesión de mañana (un reloj adelantado) entra, como en el resumen del main.
    assert.ok(a.to.getTime() > new Date(2026, 10, 25).getTime());
    assert.equal(a.to.getTime(), b.to.getTime());
    assert.equal(a.from.getFullYear(), 1990);
    assert.equal(yearOrNull('all'), null);
    assert.equal(yearOrNull(2026), 2026);
  });

  it('solo pasa logros fiables y los cuenta por año', () => {
    const achievements = [
      {
        gameId: 'g1',
        reliableAt: [new Date(2019, 3, 1).getTime(), new Date(2026, 3, 1).getTime()],
        unreliableAt: [new Date(2026, 4, 1).getTime()],
        inSession: 0,
        reliablePercent: [],
        unreliablePercent: [],
        catalogTotal: null,
        bySource: [],
      },
      {
        gameId: 'g2',
        reliableAt: [new Date(2026, 5, 1).getTime()],
        unreliableAt: [],
        inSession: 0,
        reliablePercent: [],
        unreliablePercent: [],
        catalogTotal: null,
        bySource: [],
      },
    ];
    const unlocks = toInsightUnlocks(achievements);
    assert.equal(unlocks.length, 3);
    assert.ok(unlocks.every((u) => u.dateReliable));
    assert.deepEqual(unlocksByGame(achievements, 2026), [
      { gameId: 'g1', count: 1 },
      { gameId: 'g2', count: 1 },
    ]);
    assert.deepEqual(unlocksByGame(achievements, 2019), [{ gameId: 'g1', count: 1 }]);
    assert.deepEqual(unlocksByGame(achievements, null)[0], { gameId: 'g1', count: 2 });
  });

  it('suma por juego por años de juego: la noche de Nochevieja es del año viejo', () => {
    const rows = [row('nye', 'g1', new Date(2025, 11, 31, 23), 2)];
    assert.equal(secondsByGame(rows, 2025).get('g1'), 7200);
    assert.equal(secondsByGame(rows, 2026).get('g1'), undefined);
    assert.equal(secondsByGame(rows, null).get('g1'), 7200);
  });

  it('una sesión que cruza las 06:00 del 1 de enero se reparte entre los dos años', () => {
    const rows = [row('dawn', 'g1', new Date(2026, 0, 1, 5), 2)];
    assert.equal(secondsByGame(rows, 2025).get('g1'), 3600);
    assert.equal(secondsByGame(rows, 2026).get('g1'), 3600);
  });

  it('la tira de A3: últimas semanas, etiquetas de mes sin amontonarse', () => {
    const rows: ChapterSessionRow[] = [];
    for (let week = 0; week < 12; week++) {
      const day = new Date(2026, 6, 6 + week * 7, 20);
      rows.push(row(`s${week}`, week % 3 === 0 ? 'g2' : 'g1', day, 2));
      if (week % 4 === 0) rows.push(row(`t${week}`, 'g3', new Date(day.getTime() + 86_400_000), 1));
    }
    const result = focus(toInsightSessions(rows));
    const strip = focusStrip(result.weeks, 8);
    assert.equal(strip.weeks.length, 8);
    assert.equal(strip.truncated, true);
    assert.ok(strip.months.length >= 2);
    for (let i = 1; i < strip.months.length; i++)
      assert.ok(strip.months[i]!.at - strip.months[i - 1]!.at >= 0.09);
    const dominated = dominatedWeeksByGame(result.weeks);
    assert.equal(
      [...dominated.values()].reduce((a, b) => a + b, 0),
      result.weeks.length,
    );
  });

  it('la serie de A5 y los días activos por juego', () => {
    const rows = Array.from({ length: 14 }, (_, n) =>
      row(`d${n}`, n % 2 ? 'g1' : 'g2', new Date(2026, 6, 1 + n * 2, 20), 1),
    );
    const result = consistency(toInsightSessions(rows), new Date(2026, 7, 10).getTime(), 2026);
    const points = consistencyPoints(result.weeks);
    assert.equal(points.length, result.weeks.length);
    assert.equal(points[0]!.x, 0);
    assert.equal(points[points.length - 1]!.x, 1);
    assert.ok(points.every((p) => p.y >= 0 && p.y <= 1));
    const days = activeDaysByGame(result, rows);
    assert.equal((days.get('g1') ?? 0) + (days.get('g2') ?? 0), result.activeDays);
    const ticks = monthTicks(result.weeks.map((w) => w.weekStart));
    assert.deepEqual(
      ticks.map((t) => t.label),
      ['Jun', 'Jul', 'Aug'].filter((label) => ticks.some((t) => t.label === label)),
    );
  });

  it('los días de H5 llevan sus juegos de más a menos', () => {
    const rows = [
      row('a', 'g1', new Date(2026, 7, 14, 10), 3),
      row('b', 'g2', new Date(2026, 7, 14, 15), 5),
      row('c', 'g1', new Date(2026, 7, 20, 10), 2),
      row('d', 'g3', new Date(2026, 7, 21, 10), 1),
    ];
    const result = biggestDays(toDhSessions(rows), { year: 2026 });
    const days = memorableDays(result, rows);
    assert.equal(days[0]!.dayKey, '2026-08-14');
    assert.equal(days[0]!.dayMs, new Date(2026, 7, 14).getTime());
    assert.deepEqual(
      days[0]!.games.map((g) => [g.gameId, g.seconds]),
      [
        ['g2', 18000],
        ['g1', 10800],
      ],
    );
    assert.equal(dayKeyToMs('2026-01-05'), new Date(2026, 0, 5).getTime());
    assert.equal(gamesPhrase(['A']), 'A');
    assert.equal(gamesPhrase(['A', 'B']), 'A and B');
    assert.equal(gamesPhrase(['A', 'B', 'C', 'D']), 'A, B and 2 more');
  });
});

describe('whenYouPlayedHeadlines', () => {
  const twoYears = (): ChapterSessionRow[] => {
    const rows: ChapterSessionRow[] = [];
    // 2025: 12 días activos sueltos y un día grande de 3 h.
    for (let n = 0; n < 12; n++) rows.push(row(`p${n}`, 'g1', new Date(2025, 2, 1 + n * 5, 20), 1));
    rows.push(row('p-big', 'g2', new Date(2025, 4, 10, 12), 3));
    // 2026: 30 días seguidos y un día enorme de 9 h.
    for (let n = 0; n < 30; n++) rows.push(row(`c${n}`, 'g1', new Date(2026, 6, 1 + n, 20), 1));
    rows.push(row('c-big', 'g3', new Date(2026, 7, 14, 10), 9));
    return rows;
  };

  it('sin otro año no hay titular, y con «All time» tampoco', () => {
    const only2026 = twoYears().filter((r) => r.startedAt.getFullYear() === 2026);
    const now = new Date(2026, 11, 31).getTime();
    assert.equal(consistencyHeadline(toInsightSessions(only2026), now, 2026), null);
    assert.equal(biggestDayHeadline(toDhSessions(only2026), 2026), null);
    assert.equal(focusHeadline(toInsightSessions(only2026), 2026), null);
    assert.equal(consistencyHeadline(toInsightSessions(twoYears()), now, 'all'), null);
  });

  it('el día más grande frente a tus otros años', () => {
    const headline = biggestDayHeadline(toDhSessions(twoYears()), 2026);
    assert.ok(headline);
    assert.equal(headline.text.emphasis, '9h');
    assert.match(headline.text.after, /14 Aug 2026, your biggest in any year\.$/);
    // Con un solo año de historia no es «raro» todavía (rarityVsHistory pide dos).
    assert.equal(headline.rarity, 0);
  });

  it('la constancia del año frente a la de otro año con muestra', () => {
    const now = new Date(2026, 7, 31).getTime();
    const headline = consistencyHeadline(toInsightSessions(twoYears()), now, 2026);
    assert.ok(headline);
    assert.match(headline.text.emphasis, /% of your days$/);
    assert.match(headline.text.after, /your highest in any year/);
  });
});
