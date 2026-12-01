import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildTower,
  diaryDays,
  gameDays,
  isBlip,
  isNearMonth,
  legendGames,
  openingFloor,
  scopedDays,
  spellsOf,
  towerFacts,
  usualWeek,
  type TowerLight,
} from '../towerModel';
import { saysRows, signLines, weekSentence, cameBackRow } from '../towerSays';

// El edificio a partir de las sesiones: pisos, meses, lo que dicen sus luces,
// la semana de costumbre y las temporadas de un juego.

const at = (m: number, d: number, h: number, min = 0): number =>
  new Date(2026, m - 1, d, h, min).getTime();

let counter = 0;
const light = (
  gameId: string,
  start: number,
  hours: number,
  extra: Partial<TowerLight> = {},
): TowerLight => ({
  id: `s${(counter += 1)}`,
  gameId,
  start,
  end: start + hours * 3600_000,
  seconds: Math.round(hours * 3600),
  precision: 'datetime',
  live: false,
  remote: false,
  pending: false,
  note: false,
  unlocks: [],
  manual: false,
  deviceId: 'pc',
  ...extra,
});

const NOW = at(11, 16, 21);

describe('buildTower', () => {
  it('pone una noche pasada de medianoche en su piso y deja los dÃ­as oscuros en medio', () => {
    const tower = buildTower(
      [light('a', at(11, 14, 23), 3), light('b', at(11, 12, 18), 1)],
      [],
      NOW,
    );
    assert.equal(tower.today, '2026-11-16');
    const [november] = tower.months;
    assert.deepEqual(
      november?.floors.map((floor) => floor.key),
      ['2026-11-16', '2026-11-15', '2026-11-14', '2026-11-13', '2026-11-12'],
    );
    assert.equal(tower.floors.get('2026-11-14')?.seconds, 3 * 3600);
    assert.equal(tower.floors.get('2026-11-15')?.seconds, 0);
    assert.equal(november?.litDays, 2);
    assert.equal(tower.firstTimed, '2026-11-12');
  });

  it('una con solo el dÃ­a suma en su piso sin luz; con solo el mes, va al pie del mes', () => {
    const tower = buildTower(
      [
        light('a', at(10, 20, 18), 2),
        light('a', at(10, 21, 0), 1.5, { precision: 'day' }),
        light('c', at(10, 1, 0), 12, { precision: 'month' }),
        light('d', at(10, 1, 0), 3, { precision: 'month' }),
      ],
      [{ gameId: 'a', key: '2026-10-20' }],
      NOW,
    );
    const floor = tower.floors.get('2026-10-21');
    assert.equal(floor?.lights.length, 0);
    assert.equal(floor?.hand.length, 1);
    assert.equal(floor?.seconds, 1.5 * 3600);
    const october = tower.months.find((month) => month.key === '2026-10');
    assert.deepEqual(october?.coarse, [
      { label: 'October 2026', seconds: 15 * 3600, games: 2, sessions: 2 },
    ]);
    assert.deepEqual(tower.floors.get('2026-10-20')?.finished, [
      { gameId: 'a', key: '2026-10-20' },
    ]);
  });

  it('sin sesiones no hay edificio', () => {
    const tower = buildTower([], [], NOW);
    assert.deepEqual(tower.months, []);
    assert.equal(openingFloor(tower), null);
  });

  it('se abre en el Ãºltimo dÃ­a con una sentada de verdad, no en un arranque de un minuto', () => {
    const tower = buildTower(
      [light('a', at(11, 16, 10), 0.01), light('a', at(11, 14, 18), 2)],
      [],
      NOW,
    );
    assert.equal(openingFloor(tower), '2026-11-14');
  });
});

describe('cerca y lejos', () => {
  it('los tres Ãºltimos meses de calendario se ven de cerca, y el que se pidiÃ³ mirar', () => {
    assert.equal(isNearMonth('2026-11', '2026-11-16', null), true);
    assert.equal(isNearMonth('2026-09', '2026-11-16', null), true);
    assert.equal(isNearMonth('2026-08', '2026-11-16', null), false);
    assert.equal(isNearMonth('2025-11', '2026-11-16', null), false);
    assert.equal(isNearMonth('2025-11', '2026-11-16', '2025-11'), true);
  });
});

describe('lo que dicen las luces', () => {
  const lights = [
    light('a', at(11, 2, 18), 3),
    light('a', at(11, 3, 19), 1),
    light('b', at(11, 3, 21), 0.5),
    light('a', at(11, 4, 19), 1),
    light('a', at(11, 9, 19), 2),
    light('b', at(11, 15, 22), 1),
    light('b', at(11, 16, 22), 1),
    light('a', at(11, 16, 20, 30), 0.01),
  ];
  const tower = buildTower(lights, [], NOW);
  const all = scopedDays(tower, { from: null, to: null, gameId: null });
  const facts = towerFacts(all, tower.today);

  it('saca la hora, la racha, la sentada, el dÃ­a y la noche mÃ¡s larga', () => {
    assert.equal(facts.hour, 19);
    assert.deepEqual(facts.run, { days: 3, from: '2026-11-02', to: '2026-11-04' });
    assert.deepEqual(facts.current, { days: 2, from: '2026-11-15' });
    assert.equal(facts.longest?.key, '2026-11-02');
    assert.deepEqual(facts.brightest, { key: '2026-11-02', seconds: 3 * 3600 });
    assert.deepEqual(facts.dark, { nights: 5, from: '2026-11-10', to: '2026-11-14' });
    // La de costumbre: mediana de las de cinco minutos o mÃ¡s (sin el arranque).
    assert.equal(facts.usual, 3600);
    assert.equal(facts.sessions, 8);
    assert.equal(facts.games, 2);
    assert.equal(facts.top?.gameId, 'a');
  });

  it('cada frase lleva a su piso', () => {
    const rows = saysRows(facts, {
      today: new Date(NOW),
      timeFormat: '24h',
      titleOf: (id) => (id === 'a' ? 'Night Ferry' : 'Paper Moons'),
      withGame: true,
    });
    const by = (label: string): (typeof rows)[number] | undefined =>
      rows.find((row) => row.label === label);
    assert.equal(by('Most light around')?.value, '19:00');
    assert.deepEqual(
      [by('Longest run')?.value, by('Longest run')?.go],
      ['3 days in a row, 2 to 4 November', '2026-11-04'],
    );
    assert.equal(by('Longest sitting')?.value, '3h, Night Ferry, Mon 2 Nov');
    assert.equal(by('Brightest day')?.value, 'Monday 2 November, 3h');
    assert.equal(by('Longest dark stretch')?.value, '5 nights, 10 to 14 November');
    assert.equal(by('Lit right now')?.value, '2 days in a row, since 15 November');
    assert.equal(by('Most light from')?.only, 'a');
    assert.equal(by('A usual sitting')?.go, null);
  });

  it('con un juego elegido, solo cuentan sus luces', () => {
    const only = towerFacts(scopedDays(tower, { from: null, to: null, gameId: 'b' }), tower.today);
    assert.equal(only.sessions, 3);
    assert.equal(only.hour, 22);
  });

  it('el periodo recorta lo que se cuenta', () => {
    const week = scopedDays(tower, { from: '2026-11-15', to: '2026-11-22', gameId: null });
    assert.deepEqual(
      week.map((day) => day.key),
      ['2026-11-15', '2026-11-16'],
    );
  });

  it('la semana de costumbre pone cada hora en su piso y dice el dÃ­a mÃ¡s brillante', () => {
    const week = usualWeek(all);
    // 2 de noviembre de 2026 es lunes (fila 0); las 18:00 son la bahÃ­a 12.
    assert.equal(week.grid[0]?.[12], 3600);
    assert.equal(week.brightest, 0);
    assert.equal(weekSentence(week), 'Mondays are the brightest: 6h 1m in all.');
  });

  it('la leyenda ordena los juegos por tiempo, sin las pendientes', () => {
    const legend = legendGames([
      ...all,
      { key: 'x', seconds: 9999, lights: [light('emu', at(11, 1, 1), 5, { pending: true })] },
    ]);
    assert.deepEqual(
      legend.map((entry) => entry.gameId),
      ['a', 'b'],
    );
  });

  it('el cartel del tejado dice qué se mira, sin cifras', () => {
    const base = { since: '2026-11-02', gameTitle: null, today: new Date(NOW) };
    assert.deepEqual(signLines({ ...base, period: 'all', from: null, to: null }), {
      big: 'All time',
      small: 'since 2 November 2026',
    });
    assert.deepEqual(signLines({ ...base, period: 'week', from: '2026-11-16', to: '2026-11-22' }), {
      big: 'This week',
      small: '16 to 22 November',
    });
    assert.deepEqual(
      signLines({
        ...base,
        period: 'month',
        from: '2026-11-01',
        to: '2026-11-30',
        gameTitle: 'Night Ferry',
      }),
      { big: 'Night Ferry', small: 'November 2026, 1 to 30 November' },
    );
    assert.equal(
      signLines({ ...base, period: 'year', from: '2026-01-01', to: '2026-12-31' }).big,
      '2026',
    );
  });

  it('pliega los arranques de menos de dos minutos sin nota ni logro', () => {
    assert.equal(isBlip(light('a', 0, 0.01)), true);
    assert.equal(isBlip(light('a', 0, 0.01, { note: true })), false);
    assert.equal(isBlip(light('a', 0, 0.01, { unlocks: [1] })), false);
    assert.equal(isBlip(light('a', 0, 0.01, { live: true })), false);
  });
});

describe('las temporadas de un juego', () => {
  it('se separan con mÃ¡s de seis noches a oscuras, y dicen cuÃ¡ntas fueron', () => {
    const lights = [
      light('g', at(5, 16, 19), 2),
      light('g', at(5, 20, 19), 2),
      light('g', at(5, 24, 19), 2),
      light('g', at(10, 2, 19), 2),
      light('g', at(10, 3, 19), 1),
    ];
    const days = gameDays(lights);
    const spells = spellsOf(days);
    assert.equal(spells.length, 2);
    assert.equal(days[spells[0]!.from]!.key, '2026-05-16');
    assert.equal(days[spells[0]!.to]!.key, '2026-05-24');
    assert.equal(spells[0]!.litDays, 3);
    assert.equal(spells[1]!.darkBefore, 130);
    assert.equal(spells[1]!.seconds, 3 * 3600);
    assert.deepEqual(cameBackRow(1, '2026-10-02', new Date(NOW)), {
      label: 'Came back',
      value: 'Once, on 2 October',
      go: '2026-10-02',
    });
  });

  it('seis noches a oscuras todavÃ­a son la misma temporada', () => {
    const spells = spellsOf(gameDays([light('g', at(6, 1, 19), 1), light('g', at(6, 8, 19), 1)]));
    assert.equal(spells.length, 1);
  });

  it('una temporada de mÃ¡s de un mes se corta al cambiar de mes', () => {
    const lights = Array.from({ length: 50 }, (_, index) =>
      light('g', new Date(2026, 7, 10 + index, 19).getTime(), 1),
    );
    const days = gameDays(lights);
    const spells = spellsOf(days);
    assert.deepEqual(
      spells.map((spell) => [days[spell.from]!.key, days[spell.to]!.key, spell.continued]),
      [
        ['2026-08-10', '2026-08-31', false],
        ['2026-09-01', '2026-09-28', true],
      ],
    );
  });
});

describe('el diario por pisos', () => {
  it('agrupa por la regla de las 06:00, el más nuevo arriba, y deja lo de solo mes al pie', () => {
    const session = (
      start: Date,
      precision: string,
    ): { startedAt: Date; datePrecision: string } => ({
      startedAt: start,
      datePrecision: precision,
    });
    const days = diaryDays([
      session(new Date(2026, 10, 14, 20), 'datetime'),
      session(new Date(2026, 10, 15, 2), 'datetime'),
      session(new Date(2026, 10, 15, 19), 'datetime'),
      session(new Date(2026, 10, 13, 0), 'day'),
      session(new Date(2026, 10, 1, 0), 'month'),
      session(new Date(2025, 0, 1, 0), 'year'),
    ]);
    assert.deepEqual(
      days.map((day) => [day.key, day.kind, day.sessions.length]),
      [
        ['2026-11-15', 'day', 1],
        ['2026-11-14', 'day', 2],
        ['2026-11-13', 'day', 1],
        ['2026-11', 'month', 1],
        ['2025', 'year', 1],
      ],
    );
    // Dentro del día, la más nueva primero (la de las 02:00 va antes que la de las 20:00).
    assert.equal(days[1]?.sessions[0]?.startedAt.getHours(), 2);
  });
});

describe('la duración de la casa', () => {
  it('«2h 30m», «45m», «12h»; nunca «0h 38m»', async () => {
    const { houseDuration, longDuration } = await import('../towerWords');
    assert.equal(houseDuration(2.5 * 3600), '2h 30m');
    assert.equal(houseDuration(45 * 60), '45m');
    assert.equal(houseDuration(12 * 3600), '12h');
    assert.equal(houseDuration(38 * 60), '38m');
    assert.equal(houseDuration(20), 'under 1m');
    assert.equal(houseDuration(0), '0m');
    assert.equal(houseDuration(626 * 3600 + 600), '626h 10m');
    assert.equal(longDuration(20), 'under a minute');
  });
});
