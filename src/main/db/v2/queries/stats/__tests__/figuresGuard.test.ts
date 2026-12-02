import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  asOtherDevice,
  openQueryDb,
  seedGame,
  seedPlaythrough,
  seedSession,
  seedSpendEvent,
  seedStateEvent,
  type QueryFixture,
} from '../../common/__tests__/fixtures';
import { getGames } from '../../library';
import { getAllSpendEvents, getAllStateEvents } from '../../playthroughs';
import { getMemoryFacts, getRecapContext } from '../../loop';
import { getJourneyTimeline, getSessionStats } from '..';
import { runCompanionTool } from '../../../../../companion/tools/registry';
import {
  finishedGamesIn,
  gamesPlayedIn,
  playedIn,
  spentIn,
  yearTotals,
  type StatsYear,
} from '../../../../../../shared/domain/statsTotals';
import { moneyTotalsOf } from '../../../../../../shared/domain/spend';
import { yearMetrics } from '../../../../../../shared/domain/insights/dh/yearMetrics';
import { buildChapter } from '../../../../../../shared/memory/chapters';
import { deriveMoments } from '../../../../../../shared/memory/moments';
import {
  allFacts,
  buildYearFacts,
  computeMonthMetrics,
  moneyTotalsText,
  type RecapWorld,
} from '../../../../../../shared/memory/recapFacts';
import { formatHours, formatMoneyTotals, type MoneyTotals } from '../../../../../../shared/format';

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
