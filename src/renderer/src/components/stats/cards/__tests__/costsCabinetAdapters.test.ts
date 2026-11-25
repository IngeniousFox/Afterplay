import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  achievementTiming,
  rarestPerYear,
} from '../../../../../../shared/domain/insights/dh/achievements';
import {
  moneyInBarelyPlayed,
  purchaseCalendar,
  purchaseValue,
} from '../../../../../../shared/domain/insights/dh/money';
import { purchaseToPlay } from '../../../../../../shared/domain/insights/purchaseToPlay';
import {
  EMPTY_STATS_INSIGHTS,
  type StatsFeatCandidate,
  type StatsGameFacts,
  type StatsInsights,
  type StatsPlaythroughFact,
} from '../../../../../../shared/domain/statsInsights';
import {
  achievementIdOf,
  type CabinetSessionInput,
  firstMeasuredAtOf,
  gameIdOfAchievement,
  toDhAchievements,
  toDhCatalogs,
  toDhSessions,
  toFeatCandidates,
} from '../cabinetAdapter';
import {
  gameIdOfPurchase,
  hasSpend,
  spendCurrencyOf,
  toDhPlaythroughs,
  toDhPurchases,
  toFirstPlaySessions,
  toPurchasePlaythroughs,
} from '../whatItCostsAdapter';

// Los adaptadores de «What it costs» y «The cabinet»: el DTO de Stats en la
// forma de las entradas de los cálculos D1, D2, D4, B7, E1 y E3.

const day = (year: number, month: number, date: number, hour = 0): number =>
  new Date(year, month - 1, date, hour).getTime();

const playthrough = (overrides: Partial<StatsPlaythroughFact> = {}): StatsPlaythroughFact => ({
  id: 'pt',
  origin: 'Purchased',
  platform: 'Steam',
  format: 'digital',
  rating: null,
  measuredSeconds: 0,
  measuredSecondsByDevice: {},
  measuredSessions: 0,
  importedSeconds: 0,
  manualHours: 0,
  firstMeasuredAt: null,
  lastMeasuredAt: null,
  controllerSeconds: 0,
  controllerMeasuredSeconds: 0,
  events: [],
  ...overrides,
});

const game = (overrides: Partial<StatsGameFacts> = {}): StatsGameFacts => ({
  gameId: 'g',
  title: 'Game',
  coverUrl: null,
  planned: false,
  upNext: false,
  fromPlan: false,
  genres: [],
  steamTags: [],
  developer: null,
  publisher: null,
  collections: [],
  releaseYear: 2020,
  releaseDate: null,
  releaseDatePrecision: null,
  hltb: { main: 20, mainExtras: null, completionist: null },
  ratings: {
    critics: null,
    criticsCount: null,
    users: null,
    usersCount: null,
    steamPositive: null,
    steamNegative: null,
  },
  endless: false,
  isEmulated: false,
  currentState: null,
  totalHours: 0,
  playthroughs: [],
  spend: [],
  ...overrides,
});

const insightsOf = (
  games: StatsGameFacts[],
  extra: Partial<StatsInsights> = {},
): StatsInsights => ({
  ...EMPTY_STATS_INSIGHTS,
  generatedAt: day(2026, 11, 20),
  games,
  ...extra,
});

describe('whatItCostsAdapter', () => {
  it('detects spending and its currency', () => {
    assert.equal(hasSpend(insightsOf([game()])), false);
    const paid = insightsOf([
      game({
        spend: [
          {
            amount: 12,
            currency: 'USD',
            at: day(2020, 1, 1),
            precision: 'day',
            type: 'purchase',
            playthroughId: null,
          },
        ],
      }),
    ]);
    assert.equal(hasSpend(paid), true);
    assert.equal(spendCurrencyOf(paid), 'USD');
    assert.equal(spendCurrencyOf(insightsOf([])), 'EUR');
  });

  it('gives every spend a stable id that leads back to its game', () => {
    const insights = insightsOf([
      game({
        gameId: 'a#b',
        spend: [
          {
            amount: 5,
            currency: 'EUR',
            at: day(2019, 6, 2),
            precision: 'day',
            type: 'purchase',
            playthroughId: null,
          },
          {
            amount: 2,
            currency: 'EUR',
            at: day(2019, 7, 2),
            precision: 'month',
            type: 'ingame_spend',
            playthroughId: null,
          },
        ],
      }),
    ]);
    const purchases = toDhPurchases(insights);
    assert.deepEqual(
      purchases.map((purchase) => [purchase.id, purchase.type, purchase.precision]),
      [
        ['a#b#0', 'purchase', 'day'],
        ['a#b#1', 'ingame_spend', 'month'],
      ],
    );
    assert.equal(gameIdOfPurchase(purchases[1].id), 'a#b');
  });

  it('keeps measured hours apart from hours without a clock', () => {
    const insights = insightsOf([
      game({
        playthroughs: [
          playthrough({ measuredSeconds: 7200, importedSeconds: 3600, manualHours: 4 }),
        ],
      }),
      game({ gameId: 'planned', planned: true }),
    ]);
    const [only, ...rest] = toDhPlaythroughs(insights);
    assert.equal(rest.length, 0);
    assert.equal(only.measuredHours, 2);
    assert.equal(only.manualHours, 5);
    assert.equal(only.hltbMainHours, 20);
  });

  it('feeds D1 the cost per hour of every played purchase', () => {
    const games = Array.from({ length: 5 }, (_, index) =>
      game({
        gameId: `g${index}`,
        title: `Game ${index}`,
        playthroughs: [playthrough({ id: `p${index}`, manualHours: 10 * (index + 1) })],
        spend: [
          {
            amount: 20,
            currency: 'EUR',
            at: day(2015, 1, 1),
            precision: 'day',
            type: 'purchase',
            playthroughId: null,
          },
        ],
      }),
    );
    games.push(
      game({
        gameId: 'unplayed',
        spend: [
          {
            amount: 30,
            currency: 'EUR',
            at: day(2015, 1, 1),
            precision: 'day',
            type: 'purchase',
            playthroughId: null,
          },
        ],
      }),
    );
    const insights = insightsOf(games);
    const result = purchaseValue(toDhPurchases(insights), toDhPlaythroughs(insights));
    assert.equal(result.enough, true);
    assert.equal(result.bestValue[0].gameId, 'g4');
    assert.equal(result.bestValue[0].costPerHour, 0.4);
    assert.deepEqual(result.unplayed, { gameIds: ['unplayed'], spend: 30 });
  });

  it('feeds D2 the paid games dropped early and D4 the dated purchases', () => {
    const dropped = (id: string, hours: number): StatsGameFacts =>
      game({
        gameId: id,
        title: id,
        playthroughs: [
          playthrough({
            id: `${id}-pt`,
            manualHours: hours,
            events: [{ type: 'dropped', at: day(2018, 3, 1), precision: 'day' }],
          }),
        ],
        spend: [
          {
            amount: 10,
            currency: 'EUR',
            at: day(2017, 12, 24),
            precision: 'day',
            type: 'purchase',
            playthroughId: null,
          },
        ],
      });
    const insights = insightsOf([
      dropped('a', 1),
      dropped('b', 1.5),
      dropped('c', 30),
      dropped('d', 40),
      dropped('e', 50),
    ]);
    const d2 = moneyInBarelyPlayed(toDhPurchases(insights), toDhPlaythroughs(insights), {
      now: new Date(insights.generatedAt),
    });
    assert.equal(d2.enough, true);
    assert.deepEqual(d2.gameIds.sort(), ['a', 'b']);
    assert.equal(d2.totalSpend, 20);

    const d4 = purchaseCalendar(toDhPurchases(insights));
    assert.equal(d4.n, 5);
    assert.equal(d4.months[11].count, 5);
  });

  it('attaches purchases to playthroughs for B7, with an empty one for games never played', () => {
    const insights = insightsOf([
      game({
        gameId: 'two',
        playthroughs: [playthrough({ id: 'first' }), playthrough({ id: 'second' })],
        spend: [
          {
            amount: 10,
            currency: 'EUR',
            at: day(2020, 1, 1),
            precision: 'day',
            type: 'purchase',
            playthroughId: 'second',
          },
          {
            amount: 4,
            currency: 'EUR',
            at: day(2020, 2, 1),
            precision: 'day',
            type: 'purchase',
            playthroughId: null,
          },
          {
            amount: 3,
            currency: 'EUR',
            at: day(2020, 3, 1),
            precision: 'day',
            type: 'ingame_spend',
            playthroughId: null,
          },
        ],
      }),
      game({
        gameId: 'wish',
        planned: true,
        spend: [
          {
            amount: 8,
            currency: 'EUR',
            at: day(2021, 1, 1),
            precision: 'day',
            type: 'purchase',
            playthroughId: null,
          },
        ],
      }),
      game({ gameId: 'free', playthroughs: [playthrough({ id: 'free-pt' })] }),
    ]);
    const list = toPurchasePlaythroughs(insights);
    const byId = new Map(list.map((item) => [item.playthroughId, item]));
    assert.deepEqual(byId.get('second')?.spend, [{ amount: 10, at: day(2020, 1, 1) }]);
    assert.deepEqual(byId.get('first')?.spend, [{ amount: 4, at: day(2020, 2, 1) }]);
    assert.deepEqual(byId.get('wish:none')?.spend, [{ amount: 8, at: day(2021, 1, 1) }]);
    assert.deepEqual(byId.get('free-pt')?.spend, []);
  });

  it('feeds B7 the first measured session or the first day-dated start', () => {
    const bought = (id: string, start: StatsPlaythroughFact): StatsGameFacts =>
      game({
        gameId: id,
        title: id,
        playthroughs: [start],
        spend: [
          {
            amount: 10,
            currency: 'EUR',
            at: day(2026, 7, 1),
            precision: 'day',
            type: 'purchase',
            playthroughId: null,
          },
        ],
      });
    const insights = insightsOf([
      bought(
        'measured',
        playthrough({ id: 'm', measuredSeconds: 3600, firstMeasuredAt: day(2026, 7, 4, 20) }),
      ),
      bought(
        'dated',
        playthrough({
          id: 'd',
          events: [{ type: 'started', at: day(2026, 7, 11), precision: 'day' }],
        }),
      ),
      bought(
        'monthly',
        playthrough({
          id: 'x',
          events: [{ type: 'started', at: day(2026, 7, 1), precision: 'month' }],
        }),
      ),
    ]);
    const sessions = toFirstPlaySessions(insights);
    assert.deepEqual(
      sessions.map((session) => [session.gameId, session.durationSec]),
      [['measured', 3600]],
    );
    const result = purchaseToPlay(toPurchasePlaythroughs(insights), sessions, insights.generatedAt);
    assert.deepEqual(result.played.map((item) => [item.gameId, item.days]).sort(), [
      ['dated', 10],
      ['measured', 3],
    ]);
    assert.deepEqual(
      result.notYet.map((item) => item.gameId),
      ['monthly'],
    );
  });
});

describe('cabinetAdapter', () => {
  const session = (
    id: string,
    gameId: string,
    start: number,
    minutes: number,
  ): CabinetSessionInput => ({
    id,
    gameId,
    gameTitle: gameId,
    iterationId: null,
    isManual: false,
    startedAt: new Date(start),
    durationSec: minutes * 60,
  });

  it('places each reliable unlock in the measured session of its game that contains it', () => {
    const start = day(2026, 8, 1, 20);
    const sessions = toDhSessions([
      session('s1', 'g', start, 60),
      session('other', 'h', start, 600),
      { ...session('legacy', 'g', day(2026, 8, 2, 20), 600), isManual: true },
    ]);
    const insights = insightsOf([game()], {
      achievements: [
        {
          gameId: 'g',
          reliableAt: [
            start + 10 * 60_000,
            start + 63 * 60_000, // dentro del margen tras el cierre
            start + 80 * 60_000, // fuera
            day(2026, 8, 2, 21), // en una sesión manual: no cuenta
          ],
          unreliableAt: [start + 5 * 60_000],
          inSession: 2,
          reliablePercent: [],
          unreliablePercent: [],
          catalogTotal: null,
          bySource: [],
        },
      ],
    });
    const achievements = toDhAchievements(insights, sessions);
    assert.deepEqual(
      achievements.map((item) => [item.id, item.sessionId, item.dateReliable]),
      [
        ['g#r0', 's1', true],
        ['g#r1', 's1', true],
        ['g#r2', null, true],
        ['g#r3', null, true],
        ['g#u0', null, false],
      ],
    );
    assert.equal(gameIdOfAchievement(achievementIdOf('a#b', true, 3)), 'a#b');
    const timing = achievementTiming(achievements, sessions, toDhPlaythroughs(insights));
    assert.equal(timing.inSession.n, 2);
    assert.equal(timing.unreliable, 1);
  });

  it('places unlocks along a game dated from start to finish', () => {
    const insights = insightsOf(
      [
        game({
          playthroughs: [
            playthrough({
              manualHours: 30,
              events: [
                { type: 'started', at: day(2019, 1, 1), precision: 'day' },
                { type: 'completed', at: day(2019, 1, 11), precision: 'day' },
              ],
            }),
          ],
        }),
      ],
      {
        achievements: [
          {
            gameId: 'g',
            reliableAt: Array.from({ length: 20 }, (_, index) => day(2019, 1, 10, index)),
            unreliableAt: [],
            inSession: 0,
            reliablePercent: [],
            unreliablePercent: [],
            catalogTotal: null,
            bySource: [],
          },
        ],
      },
    );
    const timing = achievementTiming(
      toDhAchievements(insights, []),
      [],
      toDhPlaythroughs(insights),
    );
    assert.equal(timing.inLife.basis, 'calendar');
    assert.equal(timing.inLife.enough, true);
    assert.equal(timing.inLife.buckets[4].count, 20);
  });

  it('finds when measuring started', () => {
    assert.equal(firstMeasuredAtOf(insightsOf([game()])), null);
    const insights = insightsOf([
      game({ playthroughs: [playthrough({ firstMeasuredAt: day(2026, 9, 1) })] }),
      game({ gameId: 'h', playthroughs: [playthrough({ firstMeasuredAt: day(2026, 7, 3) })] }),
    ]);
    assert.equal(firstMeasuredAtOf(insights), day(2026, 7, 3));
  });

  it('turns the feats of the DTO into E3 candidates', () => {
    const feat = (id: string, year: number, percent: number): StatsFeatCandidate => ({
      year,
      achievementId: `g:steam:${id}`,
      gameId: 'g',
      name: `Feat ${id}`,
      globalPercent: percent,
      at: new Date(year, 5, 1).getTime(),
    });
    const insights = insightsOf([game({ title: 'Hades' })], {
      feats: [feat('a', 2019, 1.1), feat('b', 2019, 4.2), feat('c', 2021, 0.7)],
    });
    const candidates = toFeatCandidates(insights);
    assert.equal(candidates[0].gameTitle, 'Hades');
    const result = rarestPerYear(candidates);
    assert.deepEqual(
      result.years.map((year) => [year.year, year.achievementId]),
      [
        [2019, 'g:steam:a'],
        [2021, 'g:steam:c'],
      ],
    );
    assert.equal(result.rarest?.name, 'Feat c');
  });

  it('carries rarity and catalog size for achievements per hour (E2)', () => {
    const insights = insightsOf([game()], {
      achievements: [
        {
          gameId: 'g',
          reliableAt: [day(2020, 1, 1), day(2020, 1, 2)],
          unreliableAt: [day(2020, 1, 3)],
          reliablePercent: [12.5, null],
          unreliablePercent: [3],
          inSession: 0,
          catalogTotal: 40,
          bySource: [],
        },
        {
          gameId: 'h',
          reliableAt: [day(2020, 1, 1)],
          unreliableAt: [],
          reliablePercent: [],
          unreliablePercent: [],
          inSession: 0,
          catalogTotal: null,
          bySource: [],
        },
      ],
    });
    assert.deepEqual(toDhCatalogs(insights), [{ gameId: 'g', total: 40 }]);
    assert.deepEqual(
      toDhAchievements(insights, []).map((achievement) => achievement.globalPercent),
      [12.5, null, 3, null],
    );
  });
});
