import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { DhSession } from '../../../../shared/domain/insights/dh/types';
import {
  EMPTY_STATS_INSIGHTS,
  type StatsGameFacts,
  type StatsInsights,
  type StatsPlaythroughFact,
} from '../../../../shared/domain/statsInsights';
import {
  estimateFor,
  inYear,
  factOfTheDay,
  gameForYouLines,
  homeFacts,
  inTen,
  localDayNumber,
  notableSession,
  personalModel,
  planForYou,
  roundHours,
  type HomeFact,
} from '../personalInsights';

// Las frases de Stats fuera de Stats con un DTO sintético: juegos inventados,
// sin red ni datos reales.

const DAY = 86_400_000;
const local = (y: number, m: number, d: number, h = 0): number =>
  new Date(y, m - 1, d, h).getTime();
const NOW = local(2026, 11, 20, 12);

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
  fromPlan: false,
  upNext: false,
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
  generatedAt: NOW,
  games,
});

/**
 * 30 partidas cerradas de Adventure: HLTB 20 h, terminadas con 30 h (1.5×) en
 * 3 de cada 5 y abandonadas con 4 h el resto. Con compras y una saga.
 */
const archive = (): StatsGameFacts[] =>
  Array.from({ length: 30 }, (_, index) => {
    const finished = index % 5 < 3;
    const start = local(2015 + (index % 10), 1 + (index % 12), 3);
    return game({
      gameId: `a${index}`,
      title: `Archive ${index}`,
      hltb: { main: 20, mainExtras: 30, completionist: 60 },
      collections: index < 3 ? [{ id: 7, name: 'Echo Saga' }] : [],
      releaseDate: local(2010 + index, 1, 1),
      releaseDatePrecision: 'day',
      playthroughs: [
        playthrough({
          id: `pa${index}`,
          manualHours: finished ? 30 : 4,
          events: [
            { type: 'started', at: start, precision: 'day' },
            { type: finished ? 'completed' : 'dropped', at: start + 40 * DAY, precision: 'day' },
          ],
        }),
      ],
      spend: [
        {
          amount: 10 + index,
          currency: 'EUR',
          at: start,
          precision: 'day',
          type: 'purchase',
          playthroughId: null,
        },
      ],
    });
  });

const current = game({
  gameId: 'now',
  title: 'Current Quest',
  hltb: { main: 20, mainExtras: 30, completionist: 60 },
  collections: [{ id: 7, name: 'Echo Saga' }],
  releaseDate: local(2030, 1, 1),
  releaseDatePrecision: 'day',
  playthroughs: [
    playthrough({
      id: 'pnow',
      manualHours: 12,
      events: [{ type: 'started', at: local(2026, 10, 1), precision: 'day' }],
    }),
  ],
  spend: [
    {
      amount: 6,
      currency: 'EUR',
      at: local(2026, 10, 1),
      precision: 'day',
      type: 'purchase',
      playthroughId: null,
    },
  ],
});

const planned = game({
  gameId: 'plan',
  title: 'Planned Odyssey',
  planned: true,
  hltb: { main: 40, mainExtras: null, completionist: null },
  genres: ['Adventure'],
});

describe('personalInsights · formato', () => {
  it('redondea horas y tasas', () => {
    assert.equal(roundHours(37.4), '37h');
    assert.equal(roundHours(1.5), '1h 30m');
    assert.equal(roundHours(0.25), '15m');
    assert.equal(inTen(0.62), '6 in 10');
    assert.equal(inTen(0.97), '9 in 10');
    assert.equal(inTen(0.02), '1 in 10');
    assert.equal(inTen(1), '10 in 10');
    assert.equal(inYear(2025, 'Your sessions ran '), 'In 2025, your sessions ran ');
    assert.equal(inYear(2025, 'Hades took '), 'In 2025, Hades took ');
  });
});

describe('personalInsights · ficha del juego', () => {
  it('con muestra, de 2 a 4 frases deterministas sobre el juego', () => {
    const model = personalModel(insightsOf([...archive(), current]), [], NOW);
    const lines = gameForYouLines(model, 'now');
    assert.ok(lines.length >= 2 && lines.length <= 4, `lines: ${lines.length}`);
    const ids = lines.map((line) => line.id);
    // 12 h de 20 → 60 %: de las que llegan ahí, terminas todas las terminadas.
    assert.equal(ids[0], 'finish-chance');
    const estimate = lines.find((line) => line.id === 'estimate');
    assert.ok(estimate);
    // 20 h × 1.5 = 30 h, con 12 h jugadas.
    assert.equal(estimate.text.emphasis, '30h');
    assert.match(estimate.text.after, /roughly 18h to go/);
    assert.ok(ids.includes('finish-rate'));
    assert.equal(estimate.link.chapter, 'how-you-finish');
    // Mismas entradas, mismas frases.
    assert.deepEqual(
      gameForYouLines(personalModel(insightsOf([...archive(), current]), [], NOW), 'now'),
      lines,
    );
  });

  it('sin muestra no hay frases (ni un cero)', () => {
    const model = personalModel(insightsOf([current]), [], NOW);
    assert.deepEqual(gameForYouLines(model, 'now'), []);
    assert.deepEqual(gameForYouLines(model, 'missing'), []);
  });

  it('sitúa el juego en su saga y su €/h frente a tu mediana', () => {
    const model = personalModel(insightsOf([...archive(), current]), [], NOW);
    const all = [...gameForYouLines(model, 'a1')];
    const saga = all.find((line) => line.id === 'saga');
    assert.ok(saga);
    assert.equal(saga.text.emphasis, '2 of 4');
    assert.match(saga.text.after, /Echo Saga/);
    const cost = all.find((line) => line.id === 'cost-per-hour');
    // a1 terminado (no hay estimación): caben saga y €/h.
    assert.ok(cost);
    assert.match(cost.text.emphasis, /an hour$/);
  });

  it('un juego infinito no tiene estimación ni tasa', () => {
    const endless = game({
      gameId: 'end',
      endless: true,
      playthroughs: [
        playthrough({
          id: 'pend',
          manualHours: 100,
          events: [{ type: 'started', at: local(2020, 1, 1), precision: 'day' }],
        }),
      ],
    });
    const model = personalModel(insightsOf([...archive(), endless]), [], NOW);
    const ids = gameForYouLines(model, 'end').map((line) => line.id);
    assert.ok(!ids.includes('estimate'));
    assert.ok(!ids.includes('finish-rate'));
  });
});

describe('personalInsights · Plan', () => {
  it('estima con tu ratio por género y da la tasa de su duración', () => {
    const insights = insightsOf([...archive(), planned]);
    const model = personalModel(insights, [], NOW);
    const estimate = estimateFor(model.ratio, ['Adventure'], 40);
    assert.ok(estimate);
    assert.equal(estimate.hours, 60);
    assert.equal(estimate.genre, 'Adventure');
    const plan = planForYou(insights, model).get('plan');
    assert.ok(plan);
    assert.equal(plan.label, 'About 60h for you');
    // Ningún juego cerrado de 25-50 h: sin tasa de su tramo.
    assert.equal(plan.finish, null);
  });

  it('sin muestra no estima', () => {
    const insights = insightsOf([planned]);
    assert.equal(planForYou(insights, personalModel(insights, [], NOW)).size, 0);
  });
});

const session = (id: string, at: number, hours: number): DhSession => ({
  id,
  gameId: 'g',
  gameTitle: 'Game',
  startedAt: new Date(at),
  durationSec: Math.round(hours * 3600),
  deviceId: 'd',
  deviceName: '',
  deviceKind: 'desktop',
  measured: true,
});

describe('personalInsights · aviso de sesión', () => {
  // Doce días de sesiones de 1 h, uno sí y otro no, en 2026.
  const base = Array.from({ length: 12 }, (_, index) =>
    session(`s${index}`, local(2026, 9, 1 + index * 2, 20), 1),
  );

  it('la más larga de siempre', () => {
    const list = [...base, session('new', local(2026, 11, 19, 20), 3)];
    assert.equal(notableSession(list, 'new', NOW)?.kind, 'longest-ever');
  });

  it('el día más grande', () => {
    const list = [
      ...base,
      session('a', local(2026, 11, 19, 14), 0.9),
      session('new', local(2026, 11, 19, 20), 0.9),
    ];
    assert.equal(notableSession(list, 'new', NOW)?.kind, 'biggest-day');
  });

  it('una racha nueva', () => {
    const list = [
      ...base,
      session('d1', local(2026, 11, 17, 20), 0.5),
      session('d2', local(2026, 11, 18, 20), 0.5),
      session('new', local(2026, 11, 19, 20), 0.5),
    ];
    const notable = notableSession(list, 'new', NOW);
    assert.equal(notable?.kind, 'streak');
    assert.match(notable?.text ?? '', /^3 days in a row/);
  });

  it('nada notable, o sin muestra, nada', () => {
    const list = [...base, session('new', local(2026, 11, 19, 20), 0.5)];
    assert.equal(notableSession(list, 'new', NOW), null);
    assert.equal(notableSession(base.slice(0, 4), 's3', NOW), null);
  });
});

describe('personalInsights · Home', () => {
  it('rota por fecha: el mismo dato todo el día, otro al día siguiente', () => {
    const model = personalModel(insightsOf(archive()), [], NOW);
    const facts = homeFacts(
      model,
      { durationSec: 4 * 3600, gameTitle: 'Game', enough: true },
      [
        {
          id: 'x.y',
          source: 'x',
          rarity: 0.5,
          text: { before: 'You played ', emphasis: '12 games', after: '.' },
        },
      ],
      2026,
    );
    assert.ok(facts.length >= 3);
    // El titular del año dice de qué año habla.
    const headline = facts.find((fact) => fact.id === 'headline.x.y');
    assert.equal(headline?.text.before, 'In 2026, you played ');
    assert.equal(headline?.link.tab, 'overview');
    const morning = factOfTheDay(facts, localDayNumber(local(2026, 11, 20, 8)));
    const night = factOfTheDay(facts, localDayNumber(local(2026, 11, 20, 23)));
    const tomorrow = factOfTheDay(facts, localDayNumber(local(2026, 11, 21, 8)));
    assert.deepEqual(morning, night);
    assert.notDeepEqual(morning, tomorrow);
  });

  it('sin muestra no hay dato', () => {
    const model = personalModel(insightsOf([current]), [], NOW);
    const facts: HomeFact[] = homeFacts(
      model,
      { durationSec: 3600, gameTitle: 'G', enough: false },
      [],
      2026,
    );
    assert.deepEqual(facts, []);
    assert.equal(factOfTheDay(facts, 100), null);
  });
});
