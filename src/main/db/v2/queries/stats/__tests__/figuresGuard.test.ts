import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  asOtherDevice,
  openQueryDb,
  seedEmulator,
  seedGame,
  seedPlaythrough,
  seedSession,
  seedSpendEvent,
  seedStateEvent,
  type QueryFixture,
} from '../../common/__tests__/fixtures';
import { getDeviceSessionStats } from '../sessionStats';
import { pendingSecondsIn, secondsByMonthOf } from '../../../../../../shared/domain/sessionStats';
import { handLoggedNote, monthFigures } from '../../../../../../shared/memory/monthFigures';
import { getGameById, getGames } from '../../library';
import { getAllSpendEvents, getAllStateEvents } from '../../playthroughs';
import { getMemoryFacts, getRecapContext } from '../../loop';
import { getAllSessions } from '../../sessions/read';
import { getJourneyTimeline, getSessionStats } from '..';
import { readStatsSessionRows } from '../sessionStats';
import { getSessionsSummary } from '../sessionsJournal';
import { runCompanionTool } from '../../../../../companion/tools/registry';
import { buildPlayerDnaSummary } from '../../../../../playerDna/summary';
import {
  deviceYearTotals,
  eventInPeriod,
  finishedGamesIn,
  gamesPlayedIn,
  isAfterToday,
  latestStatsYear,
  measuredHoursIn,
  notLinkedNote,
  playedIn,
  spentIn,
  statsYearsOf,
  yearTotals,
  type StatsYear,
} from '../../../../../../shared/domain/statsTotals';
import { moneyTotalsOf } from '../../../../../../shared/domain/spend';
import { handLoggedHoursOnDays } from '../../../../../../shared/domain/hours';
import { longestRunOf, playedDayKeys } from '../../../../../../shared/domain/streaks';
import { consistency } from '../../../../../../shared/domain/insights/consistency';
import { yearMetrics } from '../../../../../../shared/domain/insights/dh/yearMetrics';
import { buildChapter } from '../../../../../../shared/memory/chapters';
import { deriveMoments } from '../../../../../../shared/memory/moments';
import {
  allFacts,
  buildYearFacts,
  computeMonthMetrics,
  moneyTotalsText,
  refreshRecapFigures,
  type RecapWorld,
} from '../../../../../../shared/memory/recapFacts';
import { totalsByGroup } from '../../../../../../shared/sessionGroups';
import { formatPlayerDnaValue } from '../../../../../../shared/playerDna';
import {
  formatHours,
  formatMoneyTotals,
  formatTypedDate,
  type MoneyTotals,
} from '../../../../../../shared/format';

// LA GUARDA DE LAS CIFRAS (P2-H15, H1, H5, H6, H7, H14). Una biblioteca de tres
// años, dos monedas y dos equipos, sembrada con las mismas piezas que el
// generador de personas (`common/__tests__/fixtures`), y cada cifra de
// cabecera por año y de toda la vida pedida a TODOS los que la enseñan:
// Overview (`yearTotals`), el Journey de escritorio y de TV (`playedIn`, y sus
// meses: `getJourneyTimeline`), Compare y las frases del año (`yearMetrics` con
// las cifras oficiales), Talk (`my_numbers`) y los hechos de los recaps
// (`buildYearFacts`). Si alguien vuelve a contar por su cuenta, esto se rompe.
//
// Fechas en hora local y lejos de las 06:00 y de fin de año: el resultado no
// depende de la hora a la que corra.

let fx: QueryFixture;
beforeEach(() => {
  fx = openQueryDb();
});
afterEach(() => fx.close());

const NOW = new Date(2026, 5, 15, 12);
const at = (year: number, month: number, day: number, hour = 20): Date =>
  new Date(year, month - 1, day, hour);
const plusHours = (start: Date, hours: number): Date =>
  new Date(start.getTime() + hours * 3600 * 1000);

const seedLibrary = (): void => {
  const ctx = fx.ctx;
  const other = asOtherDevice(ctx);
  const session = (playthroughId: string, start: Date, hours: number, onOther = false): void => {
    const values = { playthroughId, startedAt: start, endedAt: plusHours(start, hours) };
    if (onOther) other.seedSession(values);
    else seedSession(ctx, values);
  };

  // Un playthrough de 2024 a 2025, la mitad en el otro PC: el Journey de TV
  // ponía sus 8 h en 2025 (el año en que acabó) y su «Most played» eran 8 h.
  const span = seedGame(ctx, { title: 'Span' });
  const spanPt = seedPlaythrough(ctx, { gameId: span });
  seedStateEvent(ctx, { playthroughId: spanPt, type: 'started', occurredAt: at(2024, 11, 10) });
  session(spanPt, at(2024, 11, 10), 3);
  session(spanPt, at(2025, 2, 10), 5, true);
  seedStateEvent(ctx, { playthroughId: spanPt, type: 'completed', occurredAt: at(2025, 3, 1) });
  seedSpendEvent(ctx, { gameId: span, amount: 30, occurredAt: at(2024, 11, 1, 12) });

  // Terminado dos veces en 2025: dos finales, UN juego terminado.
  const replay = seedGame(ctx, { title: 'Replay' });
  const first = seedPlaythrough(ctx, { gameId: replay });
  session(first, at(2025, 4, 5), 2);
  seedStateEvent(ctx, { playthroughId: first, type: 'completed', occurredAt: at(2025, 4, 10) });
  const second = seedPlaythrough(ctx, { gameId: replay });
  session(second, at(2025, 8, 5), 1, true);
  seedStateEvent(ctx, { playthroughId: second, type: 'completed', occurredAt: at(2025, 8, 20) });
  // En dólares y con gasto dentro del juego en euros.
  seedSpendEvent(ctx, {
    gameId: replay,
    amount: 20,
    currency: 'USD',
    occurredAt: at(2025, 4, 1, 12),
  });
  seedSpendEvent(ctx, {
    gameId: replay,
    type: 'ingame_spend',
    amount: 5,
    occurredAt: at(2025, 9, 10, 12),
  });

  // 40 h escritas a mano con fecha (2024) y gasto dentro del juego.
  const logged = seedGame(ctx, { title: 'Logged' });
  const loggedPt = seedPlaythrough(ctx, { gameId: logged, manualHours: 40 });
  seedStateEvent(ctx, { playthroughId: loggedPt, type: 'started', occurredAt: at(2024, 1, 5, 12) });
  seedStateEvent(ctx, {
    playthroughId: loggedPt,
    type: 'completed',
    occurredAt: at(2024, 6, 1, 12),
  });
  seedSpendEvent(ctx, { gameId: logged, amount: 15, occurredAt: at(2024, 1, 5, 12) });
  seedSpendEvent(ctx, {
    gameId: logged,
    type: 'ingame_spend',
    amount: 3.5,
    occurredAt: at(2024, 2, 1, 12),
  });

  // 10 h a mano SIN fecha: no son de ningún año ni de ningún mes.
  const undated = seedGame(ctx, { title: 'Undated' });
  seedPlaythrough(ctx, { gameId: undated, manualHours: 10 });

  // 2026, en los dos PCs.
  const fresh = seedGame(ctx, { title: 'Fresh' });
  const freshPt = seedPlaythrough(ctx, { gameId: fresh });
  session(freshPt, at(2026, 3, 3), 6);
  session(freshPt, at(2026, 4, 4), 2, true);
  seedSpendEvent(ctx, { gameId: fresh, amount: 60, occurredAt: at(2026, 3, 1, 12) });
};

// Lo que tiene que salir, contado a mano.
const EXPECTED: Record<
  string,
  { hours: number; games: number; finished: number; spent: MoneyTotals; top: number }
> = {
  '2024': {
    hours: 43,
    games: 2,
    finished: 1,
    spent: [{ currency: 'EUR', amount: 48.5 }],
    top: 40,
  },
  '2025': {
    hours: 8,
    games: 2,
    finished: 2,
    spent: [
      { currency: 'EUR', amount: 5 },
      { currency: 'USD', amount: 20 },
    ],
    top: 5,
  },
  '2026': { hours: 8, games: 1, finished: 0, spent: [{ currency: 'EUR', amount: 60 }], top: 8 },
  all: {
    hours: 69,
    games: 5,
    finished: 3,
    spent: [
      { currency: 'EUR', amount: 113.5 },
      { currency: 'USD', amount: 20 },
    ],
    top: 40,
  },
};

const close = (actual: number, expected: number, what: string): void =>
  assert.ok(Math.abs(actual - expected) < 1e-6, `${what}: ${actual} ≠ ${expected}`);

const sameMoney = (actual: MoneyTotals, expected: MoneyTotals, what: string): void => {
  assert.deepEqual(
    actual.map((total) => total.currency),
    expected.map((total) => total.currency),
    `${what}: monedas`,
  );
  actual.forEach((total, index) => close(total.amount, expected[index]!.amount, what));
};

describe('la guarda de las cifras: cada pantalla da el mismo número', () => {
  it('horas, juegos jugados, terminados y gasto por año y de toda la vida', async () => {
    seedLibrary();
    const ctx = fx.ctx;
    const games = getGames(ctx);
    const stats = getSessionStats(ctx, NOW);
    const spend = getAllSpendEvents(ctx);
    const events = getAllStateEvents(ctx);
    const timeline = getJourneyTimeline(ctx, NOW);
    const facts = getMemoryFacts(ctx);
    const context = getRecapContext(ctx);
    const world: RecapWorld = {
      sessions: facts.sessions,
      events: facts.events,
      titlesByGame: facts.titlesByGame,
      manualBlocks: facts.manualBlocks,
      unlocks: facts.unlocks,
      games: context.games,
      purchases: context.purchases,
    };
    const metrics = computeMonthMetrics(world);
    const moments = deriveMoments(facts.sessions, facts.manualHoursByGame);

    for (const key of Object.keys(EXPECTED)) {
      const period: StatsYear = key === 'all' ? 'all' : Number(key);
      const want = EXPECTED[key]!;
      const what = `[${key}]`;

      // Overview.
      const overview = yearTotals(games, stats, spend, period);
      const played = playedIn(games, stats, period);
      close(overview.totalHours, want.hours, `${what} Overview hours`);
      close(played.hours, want.hours, `${what} playedIn hours`);
      assert.equal(played.games, want.games, `${what} games played`);
      if (period !== 'all') assert.equal(overview.totalGames, want.games, `${what} Overview games`);
      assert.equal(finishedGamesIn(events, period), want.finished, `${what} games finished`);
      sameMoney(overview.spent, want.spent, `${what} Overview spent`);
      sameMoney(spentIn(spend, period), want.spent, `${what} spentIn`);
      // P2-H15: «Most played» is the period's hours, not the game's lifetime.
      close(played.mostPlayed?.hours ?? 0, want.top, `${what} most played`);

      // Talk (`my_numbers`): the same functions, written the app's way.
      const outcome = await runCompanionTool(
        ctx,
        'my_numbers',
        period === 'all' ? { allTime: true } : { year: period },
      );
      assert.ok(outcome.ok, outcome.text);
      const talk = JSON.parse(outcome.text) as Record<string, unknown>;
      assert.equal(talk.hours, formatHours(want.hours), `${what} Talk hours`);
      assert.equal(talk.gamesFinished, want.finished, `${what} Talk finished`);
      assert.equal(talk.spent, formatMoneyTotals(want.spent), `${what} Talk spent`);
      if (period !== 'all') assert.equal(talk.gamesPlayed, want.games, `${what} Talk games`);

      if (period === 'all') continue;
      const year = period;

      // The desktop Journey's months (and the TV month pages) add up to the year.
      const months = timeline.months.filter((month) => month.year === year);
      const yearOnly = timeline.yearOnly.find((entry) => entry.year === year)?.hours ?? 0;
      close(
        months.reduce((sum, month) => sum + month.hours, 0) + yearOnly,
        want.hours,
        `${what} Journey months`,
      );
      // P2-H14: the months' «spent» counts in-game spending, per currency.
      sameMoney(
        moneyTotalsOf(
          months.flatMap((month) =>
            month.spent.map((total) => ({ amount: total.amount, currency: total.currency })),
          ),
        ),
        want.spent,
        `${what} Journey months spent`,
      );

      // Compare and the year phrases, fed Overview's figures.
      const compare = yearMetrics(
        {
          playthroughs: [],
          sessions: [],
          purchases: [],
          official: (y) => ({
            hours: playedIn(games, stats, y).hours,
            games: playedIn(games, stats, y).games,
            finished: finishedGamesIn(events, y),
            spent: spentIn(spend, y),
          }),
        },
        year,
      );
      close(compare.hours.value ?? 0, want.hours, `${what} Compare hours`);
      // P2-H7: cost per hour only in one currency, and then Overview's.
      const perHour = overview.costPerHourBy;
      if (want.spent.length === 1) {
        assert.equal(compare.costPerHour.currency, want.spent[0]!.currency);
        close(compare.costPerHour.value ?? -1, perHour![0]!.amount, `${what} Compare €/h`);
      } else {
        assert.equal(compare.costPerHour.available, false, `${what} mixed currencies`);
      }

      // The recap's year facts: same hours and same spend (in-game included).
      const chapter = buildChapter(
        { type: 'year', year },
        facts.sessions,
        facts.events,
        facts.titlesByGame,
        moments,
        NOW,
        facts.manualBlocks,
        facts.unlocks,
      );
      assert.ok(chapter, `${what} chapter`);
      const sheet = allFacts(buildYearFacts(chapter, world, metrics));
      assert.equal(
        sheet.find((fact) => fact.id === 'year.hours')?.figure?.value,
        formatHours(want.hours),
        `${what} recap hours`,
      );
      assert.equal(
        sheet.find((fact) => fact.id === 'buy.total')?.figure?.value,
        moneyTotalsText(want.spent),
        `${what} recap spent`,
      );
    }

    // P2-H6: the timelines (Journey header, TV cover, Sessions) leave the
    // undated hand-logged hours out of BOTH their hours and their games.
    const timelineAll = playedIn(games, stats, 'all', { dated: true });
    close(timelineAll.hours, 59, 'dated hours');
    assert.equal(timelineAll.games, 4, 'dated games');
    close(timelineAll.undatedHours, 10, 'undated hours');
    assert.equal(gamesPlayedIn(games, stats, 'all', { dated: true }).size, 4);
    close(timelineAll.handLoggedHours, 40, 'hand-logged with a date');
  });
});

// LOS BORDES DE P3 (P3-H1, H6, H10, H12, H13, V18-1, candidatos C.6): una sesión
// abierta en otro PC, finales con precisión de año, sin fecha y en el futuro,
// una racha que cruza Nochevieja, un juego pagado en dos monedas con una
// devolución y horas a mano con día y con solo el mes. Cada cifra, a todos los
// que la enseñan.
describe('la guarda de las cifras: los bordes de la persona P3', () => {
  const seedEdges = (): Record<string, string> => {
    const ctx = fx.ctx;
    const other = asOtherDevice(ctx);
    const ids: Record<string, string> = {};
    const game = (title: string, extra: Partial<Parameters<typeof seedGame>[1]> = {}): string =>
      (ids[title] = seedGame(ctx, { title, addedAt: at(2024, 1, 2, 12), ...extra }));

    // Year precision (P3-H13): in 2025, written «2025».
    const yearOnly = seedPlaythrough(ctx, { gameId: game('Year Only'), manualHours: 12 });
    seedStateEvent(ctx, {
      playthroughId: yearOnly,
      type: 'completed',
      occurredAt: new Date(2025, 0, 1),
      datePrecision: 'year',
    });
    // «Beaten» with no date (the paperwork of adding it): no year, no day.
    const paperworkAdded = at(2025, 2, 14, 12);
    const paperwork = seedPlaythrough(ctx, {
      gameId: game('Paperwork', { addedAt: paperworkAdded }),
      manualHours: 8,
    });
    seedStateEvent(ctx, {
      playthroughId: paperwork,
      type: 'completed',
      occurredAt: paperworkAdded,
      datePrecision: 'unknown',
    });
    // A finish typed in 2030 (P3-H12): opens no year.
    const future = seedPlaythrough(ctx, { gameId: game('Future') });
    seedSession(ctx, {
      playthroughId: future,
      startedAt: at(2026, 3, 1),
      endedAt: at(2026, 3, 1, 21),
    });
    seedStateEvent(ctx, {
      playthroughId: future,
      type: 'completed',
      occurredAt: new Date(2030, 0, 1),
    });
    // Another PC: a closed hour and a session still open now (P3-H1, H2).
    const elsewhere = seedPlaythrough(ctx, { gameId: game('Elsewhere') });
    other.seedSession({
      playthroughId: elsewhere,
      startedAt: at(2026, 5, 20),
      endedAt: at(2026, 5, 20, 21),
    });
    const openOnly = seedPlaythrough(ctx, { gameId: game('Open only') });
    other.seedSession({ playthroughId: openOnly, startedAt: at(2026, 6, 15, 10), endedAt: null });
    // A run of 22 days across New Year (P3-H6).
    const streak = seedPlaythrough(ctx, { gameId: game('Streak') });
    for (let day = 0; day < 22; day++) {
      const start = new Date(2025, 11, 20 + day, 20);
      seedSession(ctx, { playthroughId: streak, startedAt: start, endedAt: plusHours(start, 1) });
    }
    // Two currencies and an in-game refund (P2-H5, P3-H10).
    const pixel = seedPlaythrough(ctx, { gameId: game('Pixel') });
    seedSession(ctx, {
      playthroughId: pixel,
      startedAt: at(2025, 4, 2),
      endedAt: at(2025, 4, 2, 22),
    });
    seedSpendEvent(ctx, {
      gameId: ids.Pixel!,
      amount: 15,
      currency: 'USD',
      occurredAt: at(2025, 4, 1, 12),
    });
    seedSpendEvent(ctx, { gameId: ids.Pixel!, amount: 10, occurredAt: at(2025, 4, 1, 12) });
    seedSpendEvent(ctx, {
      gameId: ids.Pixel!,
      type: 'ingame_spend',
      amount: -4,
      occurredAt: at(2025, 5, 1, 12),
    });
    // Hand-logged hours with a day (V18-1) and with only the month.
    const byDay = seedPlaythrough(ctx, { gameId: game('Logged day'), manualHours: 4.5 });
    seedStateEvent(ctx, {
      playthroughId: byDay,
      type: 'completed',
      occurredAt: new Date(2026, 5, 1),
    });
    const byMonth = seedPlaythrough(ctx, { gameId: game('Logged month'), manualHours: 2 });
    seedStateEvent(ctx, {
      playthroughId: byMonth,
      type: 'completed',
      occurredAt: new Date(2026, 4, 1),
      datePrecision: 'month',
    });
    return ids;
  };

  it('horas con una sesión abierta, finales por precisión, años, rachas, monedas y días', () => {
    const ids = seedEdges();
    const ctx = fx.ctx;
    const games = getGames(ctx);
    const stats = getSessionStats(ctx, NOW);
    const events = getAllStateEvents(ctx);
    const spend = getAllSpendEvents(ctx);
    const timeline = getJourneyTimeline(ctx, NOW);

    // P3-H1 · An open session counts as presence and adds 0 s until it closes,
    // on whichever PC: Overview, the Journey and TV (playedIn), and its months.
    const y2026 = playedIn(games, stats, 2026);
    close(y2026.hours, 1 + 1 + 10 + 4.5 + 2, '2026 hours');
    assert.equal(y2026.games, 6, '2026 games: «Open only» was played');
    close(
      y2026.hoursByGame.get(ids['Open only']!) ?? -1,
      0,
      'the open session adds nothing to its year',
    );
    const months2026 = timeline.months.filter((month) => month.year === 2026);
    close(
      months2026.reduce((sum, month) => sum + month.hours, 0) +
        (timeline.yearOnly.find((entry) => entry.year === 2026)?.hours ?? 0),
      y2026.hours,
      '2026 months add up to the year',
    );
    assert.ok(
      months2026.every((month) =>
        month.games.every((entry) => entry.gameId !== ids['Open only'] || entry.hours === 0),
      ),
      'no month gives the open session hours',
    );
    // The Journey header (dated all time) is the sum of its years.
    const years = statsYearsOf(
      { sessionYears: stats.years, spendEvents: spend, stateEvents: events, games },
      NOW,
    );
    close(
      playedIn(games, stats, 'all', { dated: true }).hours,
      years.reduce((sum, year) => sum + playedIn(games, stats, year).hours, 0),
      'header = sum of the years',
    );

    // P3-H12 · A finish typed in 2030 opens no year; Compare's history stops too.
    assert.deepEqual(years, [2026, 2025], 'years offered');
    assert.ok(!years.includes(2030));
    assert.equal(latestStatsYear(NOW), 2026);
    assert.ok(isAfterToday(new Date(2030, 0, 1), NOW));

    // C.6 / P3-H13 · Finished in 2025: the header, «Status changes» and «Finished»
    // count the same events (`eventInPeriod`): «Year Only» yes, «Paperwork» no.
    const completed = events.filter((event) => event.type === 'completed');
    assert.equal(finishedGamesIn(events, 2025), 1, 'games finished in 2025');
    assert.equal(
      completed.filter((event) => eventInPeriod(event, 2025)).length,
      1,
      'finishes in 2025 (Status changes, Finished)',
    );
    assert.equal(completed.filter((event) => eventInPeriod(event, 'all')).length, 5);
    const yearOnlyFinish = completed.find((event) => event.gameId === ids['Year Only'])!;
    assert.equal(
      formatTypedDate(yearOnlyFinish.occurredAt, yearOnlyFinish.datePrecision, true),
      '2025',
    );
    const paperworkFinish = completed.find((event) => event.gameId === ids.Paperwork)!;
    assert.equal(
      formatTypedDate(paperworkFinish.occurredAt, paperworkFinish.datePrecision, false),
      null,
    );

    // P3-H6 · One run: Sessions/Home (`sessionsSummary`) and Stats' A5 agree;
    // the all-time run crosses New Year, a year's keeps to that year.
    const summary = getSessionsSummary(
      ctx,
      { gameId: null, deviceId: null, from: null, to: null },
      NOW,
    );
    assert.equal(summary.streak.longest, 22, 'Sessions and Home');
    const insightSessions = getAllSessions(ctx).map((session) => ({
      sessionId: session.id,
      gameId: session.gameId,
      startedAt: session.startedAt.getTime(),
      durationSec: session.durationSec ?? 0,
      deviceId: session.deviceId,
      manual: session.isManual,
    }));
    assert.equal(consistency(insightSessions, NOW.getTime()).longestStreak?.days, 22, 'Stats');
    assert.equal(consistency(insightSessions, NOW.getTime(), 2026).longestStreak?.days, 10);
    assert.equal(longestRunOf(playedDayKeys(getAllSessions(ctx)))?.days, 22);

    // P2-H5 · A game's spend per currency on its page (desktop and hub).
    const pixel = getGameById(ctx, ids.Pixel!)!;
    sameMoney(
      pixel.spentBy,
      [
        { currency: 'EUR', amount: 6 },
        { currency: 'USD', amount: 15 },
      ],
      'Pixel spent',
    );
    sameMoney(
      pixel.costPerHourBy ?? [],
      [
        { currency: 'EUR', amount: 3 },
        { currency: 'USD', amount: 7.5 },
      ],
      'Pixel per hour',
    );
    sameMoney(pixel.iterations[0]!.spentBy, pixel.spentBy, 'Pixel playthrough');
    assert.equal(pixel.spendHistory.find((event) => event.amount === 15)?.currency, 'USD');
    // The year's «spent» counts the refund too, per currency.
    sameMoney(spentIn(spend, 2025), pixel.spentBy, '2025 spent');
    // Player DNA's spend facts, one per currency.
    const dna = buildPlayerDnaSummary({
      games,
      sessions: readStatsSessionRows(ctx),
      stateEvents: events,
      spend,
    });
    const money = dna.facts.filter((fact) => fact.unit === 'money');
    assert.deepEqual(
      money.map((fact) => [fact.id, fact.currency]),
      [
        ['spend.total', 'EUR'],
        ['spend.per_hour', 'EUR'],
        ['spend.total.usd', 'USD'],
        ['spend.per_hour.usd', 'USD'],
      ],
    );
    assert.deepEqual(
      money.filter((fact) => fact.id.startsWith('spend.total')).map((fact) => fact.value),
      [6, 15],
    );
    assert.equal(formatPlayerDnaValue('money', 15, 'USD'), '$15.00');

    // V18-1 · Hand-logged hours with a day belong to that day (the web's day
    // totals and the desktop diary); with only the month, to no day.
    const onDays = handLoggedHoursOnDays(games, events);
    assert.deepEqual(
      onDays.map((entry) => [entry.gameId, entry.datePrecision, entry.durationSec]),
      [[ids['Logged day'], 'day', 4.5 * 3600]],
    );
    const dayTotals = totalsByGroup(onDays, at(2026, 6, 2, 12));
    assert.equal(dayTotals.get('Yesterday'), 4.5 * 3600);
  });

  it('las cifras junto a un recap son las de hoy y uno con cifras viejas queda desactualizado', () => {
    seedLibrary();
    const ctx = fx.ctx;
    const facts = getMemoryFacts(ctx);
    const context = getRecapContext(ctx);
    const world: RecapWorld = {
      sessions: facts.sessions,
      events: facts.events,
      titlesByGame: facts.titlesByGame,
      manualBlocks: facts.manualBlocks,
      unlocks: facts.unlocks,
      games: context.games,
      purchases: context.purchases,
    };
    const chapter = buildChapter(
      { type: 'year', year: 2025 },
      facts.sessions,
      facts.events,
      facts.titlesByGame,
      deriveMoments(facts.sessions, facts.manualHoursByGame),
      NOW,
      facts.manualBlocks,
      facts.unlocks,
    )!;
    const sheet = buildYearFacts(chapter, world, computeMonthMetrics(world));
    // A recap written before 516b72f7: «spent» was the purchases in one currency.
    const stored = [
      { factId: 'year.hours', value: formatHours(8), label: 'played' },
      { factId: 'buy.total', value: '€25.00', label: 'spent' },
    ];
    const refreshed = refreshRecapFigures({ numbers: stored }, sheet);
    assert.deepEqual(refreshed.changed, ['buy.total'], 'only the moved figure');
    assert.deepEqual(refreshed.moneyChanged, ['buy.total'], 'money: the recap is out of date');
    assert.equal(
      refreshed.numbers.find((number) => number.factId === 'buy.total')?.value,
      moneyTotalsText(EXPECTED['2025']!.spent),
      'painted with today’s figure',
    );
    const current = refreshRecapFigures({ numbers: refreshed.numbers }, sheet);
    assert.deepEqual(current.changed, [], 'a current recap stays current');
  });
});

describe('la guarda de las cifras: una sesión de emulador sin juego (P3-H4)', () => {
  // Julio de 2025: 2 h de un juego y 45 m de un emulador aún sin juego. Sessions
  // contaba 2h 45m y Stats 2 h. Lo jugado es 2h 45m en todas partes, dicho;
  // las cifras de un juego no cambian.
  const seedJuly = (): { gameId: string } => {
    const ctx = fx.ctx;
    const gameId = seedGame(ctx, { title: 'Known' });
    const playthroughId = seedPlaythrough(ctx, { gameId });
    seedSession(ctx, { playthroughId, startedAt: at(2025, 7, 5), endedAt: at(2025, 7, 5, 22) });
    const emulatorId = seedEmulator(ctx, { name: 'EmuFalso A' });
    const start = at(2025, 7, 9);
    seedSession(ctx, { emulatorId, startedAt: start, endedAt: plusHours(start, 0.75) });
    return { gameId };
  };

  it('Overview, el Journey (años y meses), Compare, el TV y los meses cuentan los 45 m', () => {
    const { gameId } = seedJuly();
    const ctx = fx.ctx;
    const games = getGames(ctx);
    const stats = getSessionStats(ctx, NOW);

    for (const period of [2025, 'all'] as const) {
      const played = playedIn(games, stats, period);
      close(played.hours, 2.75, `playedIn ${period}`);
      close(played.pendingHours, 0.75, `playedIn ${period}: lo que no es de ningún juego`);
      assert.equal(played.games, 1, `${period}: no es un juego`);
      close(played.mostPlayed?.hours ?? 0, 2, `${period}: el más jugado es el juego`);
      close(played.hoursByGame.get(gameId) ?? 0, 2, `${period}: las horas del juego`);
      const dated = playedIn(games, stats, period, { dated: true });
      close(dated.hours, 2.75, `Journey ${period}`);
      const totals = yearTotals(games, stats, [], period);
      close(totals.totalHours, 2.75, `Overview ${period}`);
      close(totals.pendingHours, 0.75, `Overview ${period}: dicho`);
    }
    // La columna de julio de «Hours per month» y lo medido del hero.
    const july = secondsByMonthOf(stats).get(2025 * 12 + 6) ?? 0;
    close(july / 3600, 2.75, 'Hours per month, julio');
    close(measuredHoursIn(stats, 2025), 2.75, 'lo medido de 2025');
    close(pendingSecondsIn(stats, 2025) / 3600, 0.75, 'los 45 m');
    assert.equal(notLinkedNote(0.75), 'incl. 45m not linked to a game yet');

    // El mes del Journey (y del TV: `monthFigures`).
    const month = getJourneyTimeline(ctx, NOW).months.find(
      (entry) => entry.year === 2025 && entry.month === 6,
    );
    close(month?.hours ?? 0, 2.75, 'el mes del Journey');
    close(month?.pendingHours ?? 0, 0.75, 'el mes del Journey: dicho');
    assert.equal(month?.sessions, 1, 'no es una sesión de un juego');
    const figures = monthFigures(month!);
    assert.equal(figures.handLoggedHours, 0, 'no es tiempo escrito a mano');
    assert.equal(handLoggedNote(figures), 'incl. 45m not linked to a game yet');

    // La ficha del juego, como siempre.
    close(getGameById(ctx, gameId)?.totalHours ?? 0, 2, 'la ficha');
  });

  it('el filtro de dispositivo lo deja en el PC que lo midió', () => {
    seedJuly();
    const ctx = fx.ctx;
    const games = getGames(ctx);
    const here = deviceYearTotals(games, getDeviceSessionStats(ctx, ctx.deviceId, NOW), 2025);
    close(here.totalHours, 2.75, 'este PC');
    close(here.pendingHours, 0.75, 'este PC: dicho');
    const elsewhere = deviceYearTotals(games, getDeviceSessionStats(ctx, 'otro-pc', NOW), 2025);
    close(elsewhere.totalHours, 0, 'otro PC');
  });
});
