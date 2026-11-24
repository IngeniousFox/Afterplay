import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  EMPTY_STATS_INSIGHTS,
  type StatsGameFacts,
  type StatsInsights,
} from '../../../../../../shared/domain/statsInsights';
import { compareYears } from '../../../../../../shared/domain/insights/dh/yearMetrics';
import type { ControllerSessionInput } from '../../../../../../shared/domain/insights/controllerShare';
import type { GameListItem } from '../../../../../../shared/types';
import {
  controllerDumbbellRow,
  defaultYearPair,
  dumbbellRows,
  hoursByGameInYear,
  measuredDaysOfYear,
  topGamesOfYear,
  toYearInput,
} from '../compareAdapter';
import type { AdapterSession } from '../whatsNextAdapter';

// El adaptador de Compare: horas por año sin contar dos veces lo importado,
// las mancuernas y los años por defecto.

const game = (
  gameId: string,
  playthrough: Partial<StatsGameFacts['playthroughs'][number]>,
): StatsGameFacts => ({
  gameId,
  title: gameId.toUpperCase(),
  coverUrl: null,
  planned: false,
  upNext: false,
  fromPlan: false,
  genres: ['RPG'],
  steamTags: [],
  developer: null,
  publisher: null,
  collections: [],
  releaseYear: 2015,
  releaseDate: null,
  releaseDatePrecision: null,
  hltb: { main: 10, mainExtras: null, completionist: null },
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
  playthroughs: [
    {
      id: `${gameId}-pt`,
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
      ...playthrough,
    },
  ],
  spend: [],
});

const listItem = (gameId: string, year: number, hours: number): GameListItem =>
  ({
    id: gameId,
    manualIterations: [{ iterationId: `${gameId}-pt`, hours, year }],
  }) as unknown as GameListItem;

describe('compareAdapter', () => {
  const insights: StatsInsights = {
    ...EMPTY_STATS_INSIGHTS,
    games: [
      game('a', {
        manualHours: 30,
        importedSeconds: 2 * 3600,
        events: [
          { type: 'started', at: new Date(2023, 1, 1).getTime(), precision: 'day' },
          { type: 'completed', at: new Date(2023, 3, 1).getTime(), precision: 'day' },
        ],
      }),
      game('b', { measuredSeconds: 3 * 3600 }),
    ],
  };
  const sessions: AdapterSession[] = [
    // Importada de la 1.x: sin reloj, pero suma horas a su año.
    { id: 's1', gameId: 'a', startedAt: new Date(2023, 2, 1), durationSec: 7200, isManual: true },
    {
      id: 's2',
      gameId: 'b',
      startedAt: new Date(2026, 6, 3, 21),
      durationSec: 3600,
      isManual: false,
    },
    {
      id: 's3',
      gameId: 'b',
      startedAt: new Date(2026, 6, 3, 23),
      durationSec: 7200,
      isManual: false,
    },
  ];
  const input = toYearInput(insights, [listItem('a', 2023, 30)], sessions);

  it('las horas del año salen de sus sesiones y de lo manual anclado a él', () => {
    assert.equal(hoursByGameInYear(input, 2023).get('a'), 32);
    assert.equal(hoursByGameInYear(input, 2026).get('b'), 3);
    // El total de la partida (ratio HLTB) no pierde lo importado.
    const a = input.playthroughs.find((playthrough) => playthrough.gameId === 'a');
    assert.equal(a?.measuredHours, 2);
    assert.equal(a?.manualHours, 30);
    const metrics = compareYears(input, 2023, 2026);
    assert.equal(metrics.metrics.find((metric) => metric.key === 'hours')?.a.value, 32);
    assert.equal(metrics.metrics.find((metric) => metric.key === 'finished')?.a.value, 1);
  });

  it('el top y los días medidos de cada año', () => {
    const titles = new Map([
      ['a', 'A'],
      ['b', 'B'],
    ]);
    assert.deepEqual(topGamesOfYear(input, 2023, titles), [{ gameId: 'a', title: 'A', hours: 32 }]);
    const days = measuredDaysOfYear(input, 2026);
    assert.equal(days.size, 1);
    assert.equal([...days.values()][0], 10_800);
    assert.equal(measuredDaysOfYear(input, 2023).size, 0);
  });

  it('las mancuernas: cuotas en su escala, el resto sobre el mayor con aire', () => {
    const rows = dumbbellRows([
      {
        key: 'nightShare',
        label: 'Night play',
        kind: 'share',
        basis: 'measured',
        min: 5,
        a: { value: 0.2, category: null, display: '20%', available: true, n: 9 },
        b: { value: 0.5, category: null, display: '50%', available: true, n: 9 },
        delta: 0.3,
        score: 0.6,
      },
      {
        key: 'hours',
        label: 'Hours',
        kind: 'hours',
        basis: 'registered',
        min: 1,
        a: { value: 100, category: null, display: '100 h', available: true, n: 4 },
        b: { value: 50, category: null, display: '50 h', available: true, n: 4 },
        delta: -50,
        score: 0.5,
      },
      {
        key: 'games',
        label: 'Games played',
        kind: 'count',
        basis: 'reconstructed',
        min: 1,
        a: { value: 3, category: null, display: '3', available: true, n: 3 },
        b: { value: null, category: null, display: null, available: false, n: 0 },
        delta: null,
        score: null,
      },
    ]);
    assert.equal(rows.length, 2);
    assert.equal(rows[0].a, 20);
    assert.equal(rows[0].b, 50);
    assert.ok(Math.abs((rows[1].a ?? 0) - 100 / 1.2) < 1e-9);
  });

  it('por defecto, el último año frente al anterior', () => {
    assert.deepEqual(defaultYearPair([2026, 2023, 2021]), [2023, 2026]);
    assert.equal(defaultYearPair([2026]), null);
  });

  it('la fila del tiempo con mando, solo si los dos años tienen el dato', () => {
    const at = (year: number, controllerSec: number | null): ControllerSessionInput => ({
      startedAt: new Date(year, 2, 1, 21),
      durationSec: 3600,
      controllerSec,
    });
    const both = [
      ...[900, 900, 1800].map((c) => at(2026, c)),
      ...[3600, 3600, 3600].map((c) => at(2027, c)),
    ];
    assert.deepEqual(controllerDumbbellRow(both, 2026, 2027), {
      key: 'controllerShare',
      label: 'Controller time',
      basis: 'measured',
      aText: '33%',
      bText: '100%',
      a: (3600 / 10800) * 100,
      b: 100,
    });
    // 2025 no tiene el dato (anterior al esquema 2): no hay fila.
    const old = [...both, at(2025, null), at(2025, null), at(2025, null)];
    assert.equal(controllerDumbbellRow(old, 2025, 2026), null);
  });
});
