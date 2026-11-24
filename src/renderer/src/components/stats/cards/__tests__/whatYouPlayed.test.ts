// QUE BLINDA: el adaptador del capítulo «What you played» (DTO → entradas de
// los cálculos) y los titulares de H4. Datos SINTÉTICOS; nada personal.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { sentence } from '../../../../../../shared/domain/insights/dh';
import { tagFingerprint } from '../../../../../../shared/domain/insights';
import type {
  StatsGameFacts,
  StatsInsights,
  StatsPlaythroughFact,
} from '../../../../../../shared/domain/statsInsights';
import {
  emulatorRowsOf,
  manualYearsOf,
  toDhPlaythroughs,
  toDhPurchases,
  toDhSessions,
  toInsightLibrary,
  toInsightPlaythroughs,
} from '../whatYouPlayedAdapter';
import {
  headlineTextOf,
  rarityOfScore,
  yearPhraseCandidates,
  yearPhrasesOf,
} from '../whatYouPlayedHeadlines';

const DAY = 24 * 3600 * 1000;

const playthrough = (overrides: Partial<StatsPlaythroughFact> = {}): StatsPlaythroughFact => ({
  id: overrides.id ?? 'pt',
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

const game = (overrides: Partial<StatsGameFacts> & { gameId: string }): StatsGameFacts => ({
  title: `Game ${overrides.gameId}`,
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
  hltb: { main: null, mainExtras: null, completionist: null },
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

const insightsOf = (games: StatsGameFacts[]): StatsInsights => ({
  generatedAt: 0,
  games,
  achievements: [],
  feats: [],
  emulators: [],
  devices: [
    {
      id: 'desk',
      name: 'Desk',
      kind: 'desktop',
      isThisDevice: true,
      measuredSessions: 2,
      measuredSeconds: 7200,
    },
    {
      id: 'old',
      name: 'Afterplay 1.x',
      kind: 'legacy',
      isThisDevice: false,
      measuredSessions: 1,
      measuredSeconds: 3600,
    },
  ],
});

describe('adaptador de What you played', () => {
  const mixed = game({
    gameId: 'g1',
    genres: ['Adventure'],
    steamTags: [{ name: 'Roguelite', votes: 100 }],
    spend: [
      {
        amount: 20,
        currency: 'EUR',
        at: new Date(2024, 2, 1).getTime(),
        precision: 'day',
        type: 'purchase',
        playthroughId: 'p1',
      },
      {
        amount: 5,
        currency: 'EUR',
        at: new Date(2025, 2, 1).getTime(),
        precision: 'day',
        type: 'ingame_spend',
        playthroughId: null,
      },
    ],
    playthroughs: [
      playthrough({
        id: 'p1',
        measuredSeconds: 7200,
        measuredSecondsByDevice: { desk: 3600, laptop: 3600 },
        importedSeconds: 1800,
        manualHours: 10,
        events: [{ type: 'started', at: new Date(2024, 0, 5).getTime(), precision: 'day' }],
      }),
    ],
  });
  const planned = game({ gameId: 'plan', planned: true });

  it('suma medido, importado y tecleado; con un dispositivo, solo lo medido allí', () => {
    const insights = insightsOf([mixed, planned]);
    const [all] = toInsightPlaythroughs(insights);
    assert.equal(all.hours, 2 + 0.5 + 10);
    assert.equal(all.measuredHours, 2);
    assert.equal(all.spend.length, 1, 'solo compras, atadas a su partida');
    const [desk] = toInsightPlaythroughs(insights, { deviceId: 'desk' });
    assert.equal(desk.hours, 1);
    assert.equal(toInsightPlaythroughs(insights).length, 1, 'sin los juegos del Plan');
  });

  it('la biblioteca de B1 marca lo comprado', () => {
    const library = toInsightLibrary(insightsOf([mixed, game({ gameId: 'g2' })]));
    assert.deepEqual(
      library.map((item) => [item.gameId, item.purchased]),
      [
        ['g1', true],
        ['g2', false],
      ],
    );
  });

  it('las partidas D-H separan lo tecleado y, para H4, dejan fuera lo importado', () => {
    const insights = insightsOf([mixed]);
    const years = manualYearsOf([{ manualIterations: [{ iterationId: 'p1', year: 2024 }] }]);
    const [registered] = toDhPlaythroughs(insights, { manualYears: years });
    assert.equal(registered.manualHours, 10.5);
    assert.equal(registered.manualYear, 2024);
    const [h4] = toDhPlaythroughs(insights, { includeImported: false });
    assert.equal(h4.manualHours, 10);
    assert.deepEqual(toDhPlaythroughs(insights, { deviceId: 'nowhere' }), []);
    const [onDesk] = toDhPlaythroughs(insights, { deviceId: 'desk' });
    assert.equal(onDesk.measuredHours, 1);
    assert.equal(onDesk.manualHours, 0);
  });

  it('los gastos se filtran por año y conservan su tipo', () => {
    const insights = insightsOf([mixed]);
    assert.equal(toDhPurchases(insights).length, 2);
    const in2025 = toDhPurchases(insights, { year: 2025 });
    assert.deepEqual(
      in2025.map((item) => [item.type, item.amount]),
      [['ingame_spend', 5]],
    );
  });

  it('las sesiones llevan su dispositivo y las legacy_manual no cuentan como medidas', () => {
    const sessions = toDhSessions(
      [
        {
          id: 's1',
          gameId: 'g1',
          gameTitle: 'Game g1',
          iterationId: 'p1',
          startedAt: new Date(2026, 6, 1, 21),
          durationSec: 3600,
          deviceId: 'desk',
          isManual: false,
        },
        {
          id: 's2',
          gameId: 'g1',
          gameTitle: 'Game g1',
          iterationId: 'p1',
          startedAt: new Date(2019, 0, 1),
          durationSec: 1800,
          deviceId: 'old',
          isManual: true,
        },
        {
          id: 's3',
          gameId: 'g1',
          gameTitle: 'Game g1',
          iterationId: 'p1',
          startedAt: new Date(2026, 6, 2),
          durationSec: 60,
          deviceId: 'unknown',
          isManual: false,
        },
      ],
      insightsOf([]).devices,
    );
    assert.deepEqual(
      sessions.map((session) => [session.deviceName, session.deviceKind, session.measured]),
      [
        ['Desk', 'desktop', true],
        ['Afterplay 1.x', 'legacy', false],
        ['Another PC', 'desktop', true],
      ],
    );
  });

  it('B1 recibe etiquetas de Steam o, sin ellas, géneros', () => {
    const games = Array.from({ length: 12 }, (_, index) =>
      game({
        gameId: `t${index}`,
        steamTags: index < 6 ? [{ name: 'Roguelite', votes: 50 }] : [],
        genres: index < 6 ? [] : ['Strategy'],
        playthroughs: [playthrough({ id: `tp${index}`, manualHours: index < 6 ? 20 : 2 })],
      }),
    );
    const insights = insightsOf(games);
    const fingerprint = tagFingerprint(toInsightPlaythroughs(insights), toInsightLibrary(insights));
    assert.equal(fingerprint.sample.enough, true);
    assert.equal(fingerprint.top?.tag, 'Roguelite');
  });
});

describe('H4 en los titulares', () => {
  it('parte la frase en antes / cifra / después', () => {
    assert.deepEqual(
      headlineTextOf(
        sentence('You played {value} games, more than your usual {mean}.', {
          value: '12',
          mean: '7',
        }),
      ),
      { before: 'You played ', emphasis: '12 games', after: ', more than your usual 7.' },
    );
    assert.deepEqual(
      headlineTextOf(sentence('Your sessions ran {diff} longer than usual.', { diff: '0h 25m' })),
      { before: 'Your sessions ran ', emphasis: '0h 25m', after: ' longer than usual.' },
    );
  });

  it('la rareza crece con la puntuación y no pasa de 1', () => {
    assert.ok(rarityOfScore(1) < rarityOfScore(3));
    assert.equal(rarityOfScore(9), 1);
  });

  it('un año muy distinto a los demás da titulares, sin repetir los terminados', () => {
    // Cuatro años normales (10 h) y 2026 con 200 h en muchos juegos.
    const games: StatsGameFacts[] = [];
    for (const year of [2021, 2022, 2023, 2024]) {
      games.push(
        game({
          gameId: `y${year}`,
          playthroughs: [
            playthrough({
              id: `py${year}`,
              manualHours: 10,
              events: [
                { type: 'started', at: new Date(year, 1, 1).getTime(), precision: 'day' },
                { type: 'completed', at: new Date(year, 3, 1).getTime(), precision: 'day' },
              ],
            }),
          ],
        }),
      );
    }
    for (let index = 0; index < 6; index++) {
      games.push(
        game({
          gameId: `n${index}`,
          playthroughs: [
            playthrough({
              id: `pn${index}`,
              manualHours: 40,
              events: [
                {
                  type: 'started',
                  at: new Date(2026, 0, 1).getTime() + index * DAY,
                  precision: 'day',
                },
                {
                  type: 'completed',
                  at: new Date(2026, 5, 1).getTime() + index * DAY,
                  precision: 'day',
                },
              ],
            }),
          ],
        }),
      );
    }
    const manual = games.flatMap((item) =>
      item.playthroughs.map((pt) => ({
        manualIterations: [
          {
            iterationId: pt.id,
            year: new Date(pt.events[pt.events.length - 1].at).getFullYear(),
          },
        ],
      })),
    );
    const result = yearPhrasesOf(insightsOf(games), manual, [], 2026);
    assert.equal(result.enough, true);
    const keys = result.phrases.map((phrase) => phrase.key);
    assert.ok(keys.includes('hours'), `hours entre las frases: ${keys.join(', ')}`);
    const candidates = yearPhraseCandidates(result);
    assert.ok(candidates.length > 0);
    assert.ok(candidates.every((candidate) => !candidate.id.endsWith('.finished')));
    assert.ok(candidates.every((candidate) => candidate.rarity > 0 && candidate.rarity <= 1));
    const hours = candidates.find((candidate) => candidate.id.endsWith('.hours'));
    assert.equal(hours?.text.emphasis, '240h');
  });

  it('sin historia suficiente no propone nada', () => {
    const result = yearPhrasesOf(insightsOf([]), [], [], 2026);
    assert.equal(result.enough, false);
    assert.deepEqual(yearPhraseCandidates(result), []);
  });
});

describe('whatYouPlayedAdapter: emuladores (F2)', () => {
  it('suma las horas medidas del año y del dispositivo, sin los vacíos', () => {
    const insights: StatsInsights = {
      ...insightsOf([]),
      emulators: [
        {
          id: 'dolphin',
          name: 'Dolphin',
          usage: [
            { year: 2025, deviceId: 'desk', sessions: 2, seconds: 7200 },
            { year: 2026, deviceId: 'desk', sessions: 1, seconds: 1800 },
            { year: 2026, deviceId: 'lap', sessions: 3, seconds: 10800 },
          ],
          gameIds: ['g1'],
        },
        { id: 'idle', name: 'Idle', usage: [], gameIds: [] },
        {
          id: 'retro',
          name: 'RetroArch',
          usage: [{ year: 2026, deviceId: 'desk', sessions: 4, seconds: 14400 }],
          gameIds: [],
        },
      ],
    };
    assert.deepEqual(
      emulatorRowsOf(insights, { year: 'all', deviceId: null }).map((row) => [row.name, row.hours]),
      [
        ['Dolphin', 5.5],
        ['RetroArch', 4],
      ],
    );
    assert.deepEqual(
      emulatorRowsOf(insights, { year: 2026, deviceId: 'desk' }).map((row) => [
        row.name,
        row.hours,
      ]),
      [
        ['RetroArch', 4],
        ['Dolphin', 0.5],
      ],
    );
    assert.deepEqual(emulatorRowsOf(insights, { year: 2024, deviceId: null }), []);
  });
});
