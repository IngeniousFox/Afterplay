// QUÉ BLINDA: el paso del DTO de Stats a las entradas de los cálculos del
// capítulo «What draws you» (B3, B2, B8, B4, B6, B5).
// - Horas = medidas + importadas + manuales; las medidas aparte.
// - Una sesión sintética por partida con su primer arranque (primera partida).
// - Fechas de salida conocidas solo por el año fuera.
// - Compras atadas a su partida (las sueltas, a la primera).
// - El Plan: lo que está en él y lo promocionado con sello; nunca juegos del
//   Plan como partidas.
// - Radar: sin descartadas ni entregas sin saga.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { planFunnel, releaseDelay } from '../../../../../../shared/domain/insights';
import {
  EMPTY_STATS_INSIGHTS,
  type StatsGameFacts,
  type StatsInsights,
  type StatsPlaythroughFact,
} from '../../../../../../shared/domain/statsInsights';
import {
  firstSessionsOf,
  libraryOf,
  planEntriesOf,
  playthroughsOf,
  upcomingOf,
} from '../whatDrawsYouAdapter';

const day = (y: number, m: number, d: number): number => new Date(y, m - 1, d).getTime();

const playthrough = (over: Partial<StatsPlaythroughFact> = {}): StatsPlaythroughFact => ({
  id: 'pt-1',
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
  ...over,
});

const game = (over: Partial<StatsGameFacts> = {}): StatsGameFacts => ({
  gameId: 'g-1',
  title: 'Hollow Pines',
  coverUrl: null,
  planned: false,
  upNext: false,
  genres: ['Adventure'],
  steamTags: [{ name: 'Detective', votes: 900 }],
  developer: 'Pale Lantern',
  publisher: null,
  collections: [{ id: 1, name: 'Hollow Pines' }],
  releaseYear: 2019,
  releaseDate: day(2019, 3, 1),
  releaseDatePrecision: 'day',
  hltb: { main: 10, mainExtras: 14, completionist: 20 },
  ratings: {
    critics: 88,
    criticsCount: 12,
    users: 80,
    usersCount: 300,
    steamPositive: null,
    steamNegative: null,
  },
  endless: false,
  isEmulated: false,
  currentState: null,
  totalHours: 0,
  playthroughs: [playthrough()],
  spend: [],
  ...over,
});

const insightsOf = (games: StatsGameFacts[]): StatsInsights => ({
  ...EMPTY_STATS_INSIGHTS,
  generatedAt: day(2026, 11, 20),
  games,
});

describe('whatDrawsYouAdapter', () => {
  it('suma medidas, importadas y manuales, y guarda las medidas aparte', () => {
    const [pt] = playthroughsOf(
      insightsOf([
        game({
          playthroughs: [
            playthrough({ measuredSeconds: 7200, importedSeconds: 3600, manualHours: 5 }),
          ],
        }),
      ]),
    );
    assert.equal(pt!.hours, 8);
    assert.equal(pt!.measuredHours, 2);
    assert.equal(pt!.ratingCritics, 88);
    assert.deepEqual(pt!.igdbCollections, ['Hollow Pines']);
    assert.equal(pt!.developer, 'Pale Lantern');
  });

  it('deja fuera las partidas de los juegos del Plan', () => {
    const insights = insightsOf([game(), game({ gameId: 'g-2', planned: true, playthroughs: [] })]);
    assert.equal(playthroughsOf(insights).length, 1);
    assert.deepEqual(
      libraryOf(insights).map((g) => g.gameId),
      ['g-1'],
    );
  });

  it('una fecha de salida conocida solo por el año no entra', () => {
    const [pt] = playthroughsOf(insightsOf([game({ releaseDatePrecision: 'year' })]));
    assert.equal(pt!.releaseDate, null);
  });

  it('ata cada compra a su partida y las sueltas a la primera', () => {
    const insights = insightsOf([
      game({
        playthroughs: [playthrough({ id: 'a' }), playthrough({ id: 'b' })],
        spend: [
          {
            amount: 10,
            currency: 'EUR',
            at: 1,
            precision: 'day',
            type: 'purchase',
            playthroughId: 'b',
          },
          {
            amount: 5,
            currency: 'EUR',
            at: 2,
            precision: 'day',
            type: 'purchase',
            playthroughId: null,
          },
          {
            amount: 3,
            currency: 'EUR',
            at: 3,
            precision: 'day',
            type: 'ingame_spend',
            playthroughId: 'a',
          },
        ],
      }),
    ]);
    const [a, b] = playthroughsOf(insights);
    assert.deepEqual(a!.spend, [{ amount: 5, at: 2 }]);
    assert.deepEqual(b!.spend, [{ amount: 10, at: 1 }]);
    assert.equal(libraryOf(insights)[0]!.purchased, true);
  });

  it('da una sesión sintética por partida medida, y B3 toma la fecha más temprana', () => {
    const insights = insightsOf([
      game({
        playthroughs: [
          playthrough({
            measuredSeconds: 3600,
            firstMeasuredAt: day(2026, 7, 10),
            events: [{ type: 'started', at: day(2020, 5, 2), precision: 'day' }],
          }),
        ],
      }),
      game({
        gameId: 'g-2',
        playthroughs: [playthrough({ id: 'pt-2', measuredSeconds: 0, firstMeasuredAt: null })],
      }),
    ]);
    const sessions = firstSessionsOf(insights);
    assert.equal(sessions.length, 1);
    assert.equal(sessions[0]!.startedAt, day(2026, 7, 10));
    const delay = releaseDelay(playthroughsOf(insights), sessions);
    assert.equal(delay.items.length, 1);
    assert.equal(delay.items[0]!.firstPlay.source, 'reconstructed');
    assert.equal(delay.items[0]!.firstPlay.at, day(2020, 5, 2));
  });

  it('el Plan: lo que está en él y lo promocionado con sello, en un embudo anidado', () => {
    const insights = insightsOf([
      game({ gameId: 'p-1', planned: true, upNext: true, playthroughs: [] }),
      game({ gameId: 'p-2', planned: true, playthroughs: [] }),
      game({
        gameId: 'l-1',
        playthroughs: [
          playthrough({
            id: 'l-1-pt',
            events: [
              { type: 'started', at: day(2026, 8, 1), precision: 'day' },
              { type: 'completed', at: day(2026, 9, 1), precision: 'day' },
            ],
          }),
        ],
      }),
      game({ gameId: 'l-2', playthroughs: [playthrough({ id: 'l-2-pt' })] }),
      game({ gameId: 'l-3', playthroughs: [playthrough({ id: 'l-3-pt' })] }),
    ]);
    const entries = planEntriesOf(insights, [
      { id: 'l-1', promotedAt: new Date(day(2026, 7, 30)) },
      { id: 'l-2', promotedAt: new Date(day(2026, 7, 31)) },
      { id: 'l-3', promotedAt: null },
      { id: 'gone', promotedAt: new Date(day(2026, 7, 31)) },
    ]);
    assert.deepEqual(
      entries.map((e) => [e.gameId, e.promotedAt !== null, e.pinnedAt !== null]),
      [
        ['p-1', false, true],
        ['p-2', false, false],
        ['l-1', true, false],
        ['l-2', true, false],
      ],
    );
    const funnel = planFunnel(
      entries,
      playthroughsOf(insights),
      firstSessionsOf(insights),
      insights.generatedAt,
      null,
    );
    assert.deepEqual(
      funnel.steps.map((step) => step.count),
      [4, 2, 1, 1],
    );
  });

  it('el radar: sin descartadas ni entregas sin saga', () => {
    assert.deepEqual(
      upcomingOf([
        {
          title: 'Hollow Pines III',
          collectionName: 'Hollow Pines',
          releaseDate: new Date(5),
          dismissedAt: null,
        },
        {
          title: 'Gone',
          collectionName: 'Hollow Pines',
          releaseDate: null,
          dismissedAt: new Date(1),
        },
        { title: 'Loose', collectionName: null, releaseDate: null, dismissedAt: null },
      ]),
      [{ collection: 'Hollow Pines', title: 'Hollow Pines III', releaseDate: 5 }],
    );
  });
});
