import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  EMPTY_STATS_INSIGHTS,
  type StatsGameFacts,
  type StatsInsights,
  type StatsPlaythroughFact,
} from '../../../../../../shared/domain/statsInsights';
import { finishChances } from '../../../../../../shared/domain/insights/survival';
import { waitingPurchases } from '../../../../../../shared/domain/insights/dh/library';
import { whatIf } from '../../../../../../shared/domain/insights/dh/whatIf';
import type { GameListItem, RadarGame } from '../../../../../../shared/types';
import {
  activeForWhatIf,
  allHistoryRange,
  initialHoursPerWeek,
  recentHoursPerWeek,
  sentenceParts,
  toDhPlanEntries,
  toDhPlaythroughs,
  toDhPurchases,
  toInsightLibrary,
  toInsightPlaythroughs,
  toInsightSessions,
  upcomingEntries,
  waitingSummary,
} from '../whatsNextAdapter';

// El adaptador de What's next con un DTO sintético: que las horas, los
// estados, las compras y el Plan lleguen a los cálculos como ellos esperan.

const DAY = 86_400_000;
const NOW = new Date(2026, 10, 23, 12).getTime();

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
  events: [],
  ...overrides,
});

const game = (overrides: Partial<StatsGameFacts> = {}): StatsGameFacts => ({
  gameId: 'g',
  title: 'Game',
  coverUrl: null,
  planned: false,
  upNext: false,
  genres: ['RPG'],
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
  playthroughs: [playthrough()],
  spend: [],
  ...overrides,
});

const insightsOf = (games: StatsGameFacts[]): StatsInsights => ({
  ...EMPTY_STATS_INSIGHTS,
  games,
});

describe('whatsNextAdapter: partidas', () => {
  it('separa medidas de registradas y deja fuera el Plan', () => {
    const insights = insightsOf([
      game({
        gameId: 'a',
        playthroughs: [
          playthrough({ id: 'a1', measuredSeconds: 3600, importedSeconds: 1800, manualHours: 2 }),
        ],
      }),
      game({ gameId: 'p', planned: true, playthroughs: [] }),
    ]);
    const [insight] = toInsightPlaythroughs(insights);
    assert.equal(toInsightPlaythroughs(insights).length, 1);
    assert.equal(insight.hours, 3.5);
    assert.equal(insight.measuredHours, 1);
    const [dh] = toDhPlaythroughs(insights, new Map([['a1', 2019]]));
    assert.equal(dh.measuredHours, 1);
    assert.equal(dh.manualHours, 2.5);
    assert.equal(dh.manualYear, 2019);
  });

  it('las compras llevan su precisión y las sesiones solo las medidas y cerradas', () => {
    const insights = insightsOf([
      game({
        gameId: 'a',
        spend: [
          {
            amount: 10,
            currency: 'EUR',
            at: NOW,
            precision: 'month',
            type: 'purchase',
            playthroughId: null,
          },
        ],
      }),
    ]);
    const [purchase] = toDhPurchases(insights);
    assert.equal(purchase.precision, 'month');
    assert.equal(purchase.occurredAt.getTime(), NOW);
    const sessions = toInsightSessions([
      { id: 's1', gameId: 'a', startedAt: new Date(NOW), durationSec: 600, isManual: false },
      { id: 's2', gameId: 'a', startedAt: new Date(NOW), durationSec: 600, isManual: true },
      { id: 's3', gameId: 'a', startedAt: new Date(NOW), durationSec: null, isManual: false },
    ]);
    assert.deepEqual(
      sessions.map((session) => session.sessionId),
      ['s1'],
    );
  });

  it('el rango de toda la historia acaba al final de hoy', () => {
    const range = allHistoryRange(NOW);
    assert.equal(range.to.getTime(), new Date(2026, 10, 24).getTime());
    assert.ok(range.from.getTime() < new Date(2000, 0, 1).getTime());
  });
});

describe('whatsNextAdapter: H3', () => {
  it('Up next sale en el orden en que se fijó', () => {
    const entries = toDhPlanEntries([
      { id: 'b', title: 'B', hltbMain: 10, genres: null, planPinnedAt: new Date(NOW - DAY) },
      { id: 'a', title: 'A', hltbMain: 10, genres: ['RPG'], planPinnedAt: new Date(NOW - 2 * DAY) },
      { id: 'c', title: 'C', hltbMain: 10, genres: null, planPinnedAt: null },
    ]);
    const result = whatIf(entries, [], { hoursPerWeek: 10, now: new Date(NOW) });
    assert.deepEqual(
      result.queue.map((item) => item.gameId),
      ['a', 'b'],
    );
    assert.equal(result.plan.withEstimate, 1);
  });

  it('las empezadas paradas hace meses no son «lo que juegas»', () => {
    const started = (at: number): { type: 'started'; at: number; precision: 'day' }[] => [
      { type: 'started' as const, at, precision: 'day' as const },
    ];
    const insights = insightsOf([
      game({
        gameId: 'fresh',
        title: 'Fresh',
        playthroughs: [playthrough({ id: 'f', events: started(NOW - 10 * DAY) })],
      }),
      game({
        gameId: 'stale',
        title: 'Stale',
        playthroughs: [playthrough({ id: 's', events: started(NOW - 400 * DAY) })],
      }),
      game({
        gameId: 'measured',
        title: 'Measured',
        playthroughs: [
          playthrough({ id: 'm', events: started(NOW - 400 * DAY), lastMeasuredAt: NOW - DAY }),
        ],
      }),
    ]);
    const { playthroughs, parked } = activeForWhatIf(insights, toDhPlaythroughs(insights), NOW);
    assert.deepEqual(
      parked.map((item) => item.gameId),
      ['stale'],
    );
    const result = whatIf([], playthroughs, { hoursPerWeek: 10, now: new Date(NOW) });
    assert.deepEqual(result.queue.map((item) => item.gameId).sort(), ['fresh', 'measured']);
  });

  it('el ritmo reciente necesita una semana medida y arranca el deslizador', () => {
    assert.equal(recentHoursPerWeek({ firstSessionAt: null, recentSeconds: 0 }, NOW), null);
    assert.equal(
      recentHoursPerWeek({ firstSessionAt: NOW - 3 * DAY, recentSeconds: 36_000 }, NOW),
      null,
    );
    const perWeek = recentHoursPerWeek(
      { firstSessionAt: NOW - 14 * DAY, recentSeconds: 22 * 3600 },
      NOW,
    );
    assert.equal(perWeek, 11);
    assert.equal(initialHoursPerWeek(perWeek), 11);
    assert.equal(initialHoursPerWeek(null), 6);
    assert.equal(initialHoursPerWeek(80), 30);
  });

  it('lo que espera: sin tocar + Plan, sin empezados ni endless', () => {
    const item = (overrides: Partial<GameListItem>): GameListItem =>
      ({
        id: 'x',
        title: 'X',
        endless: false,
        currentState: null,
        hltbMain: 10,
        ...overrides,
      }) as GameListItem;
    const summary = waitingSummary(
      [
        item({ id: 'u' }),
        item({ id: 's', currentState: 'started' }),
        item({ id: 'e', endless: true }),
      ],
      [item({ id: 'p', hltbMain: 30 }), item({ id: 'n', hltbMain: null })],
    );
    assert.equal(summary.unplayed.length, 1);
    assert.equal(summary.planned.length, 2);
    assert.equal(summary.totalHours, 40);
    assert.equal(summary.withoutEstimate, 1);
  });
});

describe('whatsNextAdapter: C8, F4 y sagas', () => {
  it('C8 y F4 reciben las partidas y compras del DTO', () => {
    const insights = insightsOf([
      game({
        gameId: 'playing',
        title: 'Playing',
        playthroughs: [
          playthrough({
            id: 'p1',
            manualHours: 5,
            events: [{ type: 'started', at: NOW - 5 * DAY, precision: 'day' }],
          }),
        ],
      }),
      game({
        gameId: 'shelf',
        title: 'Shelf',
        spend: [
          {
            amount: 20,
            currency: 'EUR',
            at: NOW - 800 * DAY,
            precision: 'day',
            type: 'purchase',
            playthroughId: null,
          },
        ],
      }),
    ]);
    const chances = finishChances(toInsightPlaythroughs(insights), [], null, NOW);
    assert.equal(chances.items.length, 1);
    assert.equal(chances.items[0].verdict, 'unknown');
    const waiting = waitingPurchases(toDhPurchases(insights), toDhPlaythroughs(insights), {
      now: new Date(NOW),
    });
    assert.equal(waiting.games[0]?.gameId, 'shelf');
    assert.equal(waiting.buckets[3].count, 1);
  });

  it('las entregas del radar llevan su saga y van por fecha', () => {
    const insights = insightsOf([game({ gameId: 'a', collections: [{ id: 1, name: 'Saga' }] })]);
    const radar = (overrides: Partial<RadarGame>): RadarGame =>
      ({
        id: 'r',
        igdbId: 1,
        title: 'R',
        coverUrl: null,
        collectionName: 'Saga',
        releaseDate: null,
        releaseDatePrecision: null,
        releaseYear: null,
        discoveredAt: new Date(NOW),
        dismissedAt: null,
        ...overrides,
      }) as RadarGame;
    const entries = upcomingEntries(
      [
        radar({ igdbId: 1, title: 'Later', releaseDate: new Date(NOW + 300 * DAY) }),
        radar({ igdbId: 2, title: 'TBA' }),
        radar({ igdbId: 3, title: 'Soon', releaseDate: new Date(NOW + 30 * DAY) }),
        radar({ igdbId: 4, title: 'Dismissed', dismissedAt: new Date(NOW) }),
        radar({ igdbId: 5, title: 'Orphan', collectionName: null }),
      ],
      toInsightLibrary(insights),
      [],
    );
    assert.deepEqual(
      entries.map((entry) => entry.title),
      ['Soon', 'Later', 'TBA'],
    );
    assert.deepEqual(entries[0].ownedGameIds, ['a']);
  });

  it('las frases de plantilla se parten con las cifras resaltadas', () => {
    assert.deepEqual(
      sentenceParts({ template: 'At {hours} h a week, {missing}.', values: { hours: '6' } }),
      [
        { text: 'At ', strong: false },
        { text: '6', strong: true },
        { text: ' h a week, ', strong: false },
        { text: '{missing}', strong: false },
        { text: '.', strong: false },
      ],
    );
  });
});
