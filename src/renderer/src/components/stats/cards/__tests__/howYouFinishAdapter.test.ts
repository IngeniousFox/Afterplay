import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  EMPTY_STATS_INSIGHTS,
  type StatsGameFacts,
  type StatsInsights,
  type StatsPlaythroughFact,
} from '../../../../../../shared/domain/statsInsights';
import {
  a4Ready,
  a7Ready,
  c1Ready,
  c2Ready,
  c3Ready,
  c7Ready,
  c9Ready,
  c10Ready,
  dominantCurrencyOf,
  finishPlaythroughsOf,
  finishSessionsOf,
  firstMeasuredAtOf,
  howYouFinishModel,
  normalizeEventAt,
  type FinishSessionInput,
} from '../howYouFinishAdapter';

// El adaptador de «How you finish» con un DTO sintético: juegos inventados,
// nada de datos reales ni de red.

const local = (y: number, m: number, d: number, h = 0): number =>
  new Date(y, m - 1, d, h).getTime();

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
  title: 'Sample Game',
  coverUrl: null,
  planned: false,
  upNext: false,
  fromPlan: false,
  genres: ['Adventure'],
  steamTags: [],
  developer: null,
  publisher: null,
  collections: [],
  releaseYear: 2020,
  releaseDate: null,
  releaseDatePrecision: null,
  hltb: { main: 10, mainExtras: 15, completionist: 30 },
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

const insightsOf = (games: StatsGameFacts[]): StatsInsights => ({
  ...EMPTY_STATS_INSIGHTS,
  generatedAt: local(2026, 11, 20),
  games,
});

describe('howYouFinishAdapter', () => {
  it('normaliza las fechas a la convención de los cálculos', () => {
    const at = local(2023, 11, 14, 17);
    assert.equal(normalizeEventAt(at, 'datetime'), at);
    assert.equal(normalizeEventAt(at, 'unknown'), at);
    assert.equal(normalizeEventAt(at, 'day'), local(2023, 11, 14));
    assert.equal(normalizeEventAt(at, 'month'), local(2023, 11, 1));
    assert.equal(normalizeEventAt(at, 'year'), local(2023, 1, 1));
  });

  it('pasa las partidas de la biblioteca con sus horas, metadatos y compras', () => {
    const insights = insightsOf([
      game({
        gameId: 'g1',
        collections: [{ id: 1, name: 'Saga' }],
        playthroughs: [
          playthrough({
            id: 'p1',
            origin: '  ',
            measuredSeconds: 3600,
            importedSeconds: 1800,
            manualHours: 2,
            events: [{ type: 'started', at: local(2020, 3, 4, 15), precision: 'day' }],
          }),
          playthrough({ id: 'p2' }),
        ],
        spend: [
          {
            amount: 20,
            currency: 'EUR',
            at: 1,
            precision: 'day',
            type: 'purchase',
            playthroughId: null,
          },
          {
            amount: 5,
            currency: 'EUR',
            at: 2,
            precision: 'day',
            type: 'purchase',
            playthroughId: 'p2',
          },
          {
            amount: 3,
            currency: 'EUR',
            at: 3,
            precision: 'day',
            type: 'ingame_spend',
            playthroughId: 'p2',
          },
          {
            amount: 99,
            currency: 'USD',
            at: 4,
            precision: 'day',
            type: 'purchase',
            playthroughId: 'p1',
          },
        ],
      }),
      // Del Plan: no entra.
      game({ gameId: 'g2', planned: true, playthroughs: [playthrough({ id: 'p3' })] }),
    ]);
    const pts = finishPlaythroughsOf(insights);
    assert.deepEqual(
      pts.map((pt) => pt.playthroughId),
      ['p1', 'p2'],
    );
    const [first, second] = pts;
    assert.equal(first!.hours, 3.5);
    assert.equal(first!.measuredHours, 1);
    assert.equal(first!.origin, null);
    assert.equal(first!.playedPlatform, 'Steam');
    assert.deepEqual(first!.igdbCollections, ['Saga']);
    assert.equal(first!.hltbMainExtras, 15);
    assert.deepEqual(first!.events, [{ type: 'started', at: local(2020, 3, 4), precision: 'day' }]);
    // La compra sin partida va a la primera; la de otra moneda y el gasto
    // dentro del juego, fuera.
    assert.deepEqual(first!.spend, [{ amount: 20, at: 1 }]);
    assert.deepEqual(second!.spend, [{ amount: 5, at: 2 }]);
  });

  it('elige la moneda mayoritaria', () => {
    const buy = (currency: string): StatsGameFacts['spend'][number] => ({
      amount: 1,
      currency,
      at: 0,
      precision: 'day',
      type: 'purchase',
      playthroughId: null,
    });
    assert.equal(dominantCurrencyOf([]), 'EUR');
    assert.equal(
      dominantCurrencyOf([game({ spend: [buy('USD'), buy('USD'), buy('EUR')] })]),
      'USD',
    );
  });

  it('solo pasa sesiones medidas y cerradas', () => {
    const base: FinishSessionInput = {
      id: 's1',
      gameId: 'g1',
      startedAt: new Date(local(2026, 8, 1, 20)),
      endedAt: new Date(local(2026, 8, 1, 21)),
      durationSec: 3600,
      isManual: false,
      deviceId: 'd1',
    };
    const out = finishSessionsOf([
      base,
      { ...base, id: 's2', isManual: true },
      { ...base, id: 's3', endedAt: null, durationSec: null },
      { ...base, id: 's4', durationSec: 0 },
    ]);
    assert.deepEqual(out, [
      {
        sessionId: 's1',
        gameId: 'g1',
        startedAt: local(2026, 8, 1, 20),
        durationSec: 3600,
        deviceId: 'd1',
      },
    ]);
  });

  it('encuentra la primera sesión medida de la biblioteca', () => {
    assert.equal(firstMeasuredAtOf(insightsOf([game()])), null);
    assert.equal(
      firstMeasuredAtOf(
        insightsOf([
          game({
            playthroughs: [
              playthrough({ id: 'a', firstMeasuredAt: 500 }),
              playthrough({ id: 'b', firstMeasuredAt: 200 }),
            ],
          }),
        ]),
      ),
      200,
    );
  });

  it('una biblioteca vacía no tiene ninguna tarjeta lista', () => {
    const model = howYouFinishModel(EMPTY_STATS_INSIGHTS, [], local(2026, 11, 20));
    assert.equal(c7Ready(model.c7), false);
    assert.equal(c1Ready(model.c1), false);
    assert.equal(c10Ready(model.c10), false);
    assert.equal(c3Ready(model.c3), false);
    assert.equal(c2Ready(model.c2), false);
    assert.equal(c9Ready(model.c9), false);
    assert.equal(a7Ready(model.a7), false);
    assert.equal(a4Ready(model.a4), false);
  });

  it('con años de partidas cerradas, las tarjetas de estados se encienden', () => {
    const games: StatsGameFacts[] = Array.from({ length: 30 }, (_, index) => {
      const year = 2014 + (index % 10);
      const finished = index % 3 !== 0;
      const hltb = [6, 18, 35, 70][index % 4]!;
      return game({
        gameId: `g${index}`,
        title: `Archive ${index}`,
        hltb: { main: hltb, mainExtras: hltb * 1.5, completionist: hltb * 3 },
        playthroughs: [
          playthrough({
            id: `p${index}`,
            origin: index % 2 === 0 ? 'Purchased' : 'Gift',
            manualHours: finished ? hltb * 1.2 : hltb * 0.3,
            events: [
              { type: 'started', at: local(year, 2, 1 + index), precision: 'day' },
              {
                type: finished ? 'completed' : 'dropped',
                at: local(year, 4, 2 + index),
                precision: 'day',
              },
            ],
          }),
        ],
        spend: [
          {
            amount: [3, 10, 20, 45][index % 4]!,
            currency: 'EUR',
            at: local(year, 1, 1),
            precision: 'day',
            type: 'purchase',
            playthroughId: null,
          },
        ],
      });
    });
    const model = howYouFinishModel(insightsOf(games), [], local(2026, 11, 20));
    assert.equal(model.playthroughs.length, 30);
    assert.equal(c7Ready(model.c7), true);
    assert.equal(c1Ready(model.c1), true);
    assert.equal(c10Ready(model.c10), true);
    assert.equal(c3Ready(model.c3), true);
    assert.equal(c2Ready(model.c2), true);
    assert.equal(c9Ready(model.c9), true);
    // Sin sesiones medidas, lo de sesiones sigue en una línea.
    assert.equal(a7Ready(model.a7), false);
    assert.equal(model.measuredSince, null);
  });
});
