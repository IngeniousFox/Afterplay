import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { activityMonths, eras, typicalYear } from '../../../../../../shared/domain/insights';
import {
  endlessGames,
  recordLine,
  shelfOverTime,
} from '../../../../../../shared/domain/insights/dh';
import {
  EMPTY_STATS_INSIGHTS,
  type StatsGameFacts,
  type StatsInsights,
  type StatsPlaythroughFact,
} from '../../../../../../shared/domain/statsInsights';
import type { SessionWithGame } from '../../../../../../shared/types';
import {
  drilldownItemsOf,
  gameIdByPlaythrough,
  gameLookupOf,
  templateParts,
  toDhAchievements,
  toDhPlaythroughs,
  toDhSessions,
  toInsightPlaythroughs,
  toInsightSessions,
  toInsightUnlocks,
} from '../yourHistoryAdapter';

// El adaptador del capítulo «Your history» con un DTO sintético: separa lo
// medido de lo registrado, no pierde compras sueltas, deja fuera el Plan y
// las sesiones manuales, y sus salidas alimentan los seis cálculos.

const day = (y: number, m: number, d: number, h = 0): number => new Date(y, m - 1, d, h).getTime();

const playthrough = (over: Partial<StatsPlaythroughFact> = {}): StatsPlaythroughFact => ({
  id: 'p1',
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
  ...over,
});

const game = (over: Partial<StatsGameFacts> = {}): StatsGameFacts => ({
  gameId: 'g1',
  title: 'Moss Kingdom',
  coverUrl: null,
  planned: false,
  upNext: false,
  fromPlan: false,
  genres: ['Adventure'],
  steamTags: [],
  developer: null,
  publisher: null,
  collections: [],
  releaseYear: 2015,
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
  ...over,
});

const session = (over: Partial<SessionWithGame> = {}): SessionWithGame =>
  ({
    id: 's1',
    iterationId: 'p1',
    isManual: false,
    startedAt: new Date(day(2026, 8, 1, 20)),
    endedAt: new Date(day(2026, 8, 1, 22)),
    durationSec: 7200,
    lastHeartbeatAt: null,
    datePrecision: 'datetime',
    note: null,
    gameId: 'g1',
    gameTitle: 'Moss Kingdom',
    coverUrl: null,
    deviceId: 'pc',
    closedBy: null,
    startedBy: 'watcher',
    ...over,
  }) as unknown as SessionWithGame;

const insightsOf = (games: StatsGameFacts[]): StatsInsights => ({
  ...EMPTY_STATS_INSIGHTS,
  games,
  achievements: [
    {
      gameId: 'g1',
      reliableAt: [day(2019, 3, 2), day(2019, 3, 9)],
      unreliableAt: [day(2026, 1, 1)],
      inSession: 0,
      reliablePercent: [],
      unreliablePercent: [],
      catalogTotal: null,
      bySource: [],
    },
  ],
});

describe('yourHistoryAdapter', () => {
  it('separa horas medidas de registradas y deja fuera el Plan', () => {
    const insights = insightsOf([
      game({
        playthroughs: [
          playthrough({ measuredSeconds: 3600, importedSeconds: 1800, manualHours: 10 }),
        ],
      }),
      game({ gameId: 'plan', planned: true, title: 'Planned' }),
    ]);
    const [a] = toInsightPlaythroughs(insights);
    assert.equal(toInsightPlaythroughs(insights).length, 1);
    assert.equal(a.hours, 11.5);
    assert.equal(a.measuredHours, 1);
    const [d] = toDhPlaythroughs(insights);
    assert.equal(d.measuredHours, 1);
    assert.equal(d.manualHours, 10.5);
  });

  it('ata las compras sueltas a la primera partida o a una partida vacía', () => {
    const insights = insightsOf([
      game({
        playthroughs: [playthrough({ id: 'p1' }), playthrough({ id: 'p2' })],
        spend: [
          {
            amount: 10,
            currency: 'EUR',
            at: day(2014, 2, 1),
            precision: 'day',
            type: 'purchase',
            playthroughId: 'p2',
          },
          {
            amount: 5,
            currency: 'EUR',
            at: day(2014, 3, 1),
            precision: 'day',
            type: 'purchase',
            playthroughId: null,
          },
          {
            amount: 2,
            currency: 'EUR',
            at: day(2014, 3, 1),
            precision: 'day',
            type: 'ingame_spend',
            playthroughId: null,
          },
        ],
      }),
      game({
        gameId: 'g2',
        title: 'Iron Nest',
        spend: [
          {
            amount: 7,
            currency: 'EUR',
            at: day(2015, 1, 1),
            precision: 'day',
            type: 'purchase',
            playthroughId: null,
          },
        ],
      }),
    ]);
    const pts = toInsightPlaythroughs(insights);
    assert.deepEqual(
      pts.map((p) => [p.playthroughId, p.spend.map((s) => s.amount)]),
      [
        ['p1', [5]],
        ['p2', [10]],
        ['g2:purchases', [7]],
      ],
    );
    assert.equal(gameIdByPlaythrough(insights).get('g2:purchases'), 'g2');
  });

  it('sesiones: sin manuales; las abiertas solo para lo que no suma tiempo', () => {
    const raw = [
      session(),
      session({ id: 's2', isManual: true }),
      session({ id: 's3', endedAt: null, durationSec: null }),
    ];
    assert.deepEqual(
      toInsightSessions(raw).map((s) => s.sessionId),
      ['s1'],
    );
    const dh = toDhSessions(raw);
    assert.deepEqual(
      dh.map((s) => [s.id, s.durationSec]),
      [
        ['s1', 7200],
        ['s3', null],
      ],
    );
  });

  it('logros fiables y rescatados, marcados', () => {
    const insights = insightsOf([game()]);
    assert.deepEqual(
      toInsightUnlocks(insights).map((u) => u.dateReliable),
      [true, true, false],
    );
    const dh = toDhAchievements(insights);
    assert.equal(dh[0].gameTitle, 'Moss Kingdom');
    assert.equal(new Set(dh.map((a) => a.id)).size, 3);
  });

  it('sus salidas alimentan los seis cálculos', () => {
    const games: StatsGameFacts[] = Array.from({ length: 12 }, (_, i) =>
      game({
        gameId: `g${i}`,
        title: `Game ${i}`,
        endless: i === 11,
        playthroughs: [
          playthrough({
            id: `p${i}`,
            manualHours: 20 + i,
            events: [
              {
                type: 'started',
                at: day(2015 + Math.floor(i / 2), (i % 6) * 2 + 1, 2),
                precision: 'day',
              },
              {
                type: i % 3 ? 'completed' : 'dropped',
                at: day(2015 + Math.floor(i / 2), (i % 6) * 2 + 4, 20),
                precision: 'day',
              },
            ],
          }),
        ],
      }),
    );
    const insights = insightsOf(games);
    const raw = Array.from({ length: 12 }, (_, i) =>
      session({
        id: `s${i}`,
        startedAt: new Date(day(2026, 8, 1 + i, 20)),
        endedAt: new Date(day(2026, 8, 1 + i, 21)),
        durationSec: 1800 + i * 600,
      }),
    );
    const pts = toInsightPlaythroughs(insights);
    assert.ok(eras(pts, toInsightSessions(raw)).sample.enough);
    const activity = activityMonths(pts, toInsightUnlocks(insights));
    assert.ok(activity.sample.enough);
    assert.equal(typicalYear(toInsightSessions(raw), activity, 2026).basis, 'activity');
    assert.ok(shelfOverTime(toDhPlaythroughs(insights)).enough);
    assert.equal(
      endlessGames(toDhPlaythroughs(insights), toDhSessions(raw), toDhAchievements(insights))
        .endlessCount,
      1,
    );
    assert.equal(recordLine(toDhSessions(raw)).longestSession.length, 12);
  });

  it('desglose sin repetidos y frases con los valores resaltados', () => {
    const lookup = gameLookupOf(insightsOf([game(), game({ gameId: 'g2', title: 'Iron Nest' })]));
    const items = drilldownItemsOf(lookup, [
      { gameId: 'g1', value: '3 months' },
      { gameId: 'g1' },
      { gameId: 'missing' },
      { gameId: 'g2', sessions: { day: 1 } },
    ]);
    assert.deepEqual(
      items.map((i) => [i.key, i.title, i.value, i.sessions]),
      [
        ['g1', 'Moss Kingdom', '3 months', undefined],
        ['g2', 'Iron Nest', undefined, { day: 1 }],
      ],
    );
    assert.deepEqual(templateParts('{share} of your {x} hours.', { share: '52%' }), [
      { text: '52%', emphasis: true },
      { text: ' of your ', emphasis: false },
      { text: '{x}', emphasis: false },
      { text: ' hours.', emphasis: false },
    ]);
  });
});
