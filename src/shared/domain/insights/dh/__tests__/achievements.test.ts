import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  achievementRate,
  achievementTiming,
  E1_MIN_UNLOCKS,
  E2_MIN_GAMES,
  rarestPerYear,
} from '../achievements';
import { ach, at, ev, pt, session } from './fixtures';

const UTC = { timeZone: 'UTC' };

describe('E1 · cuándo caen tus logros', () => {
  it('con la muestra real (pocos logros enlazados) dice cuántos faltan', () => {
    const s = session('g', '2026-08-01T20:00:00Z', 60);
    const result = achievementTiming(
      [ach('g', '2026-08-01T20:05:00Z', { sessionId: s.id })],
      [s],
      [pt({ gameId: 'g', measuredHours: 1, manualHours: 4 })],
      UTC,
    );
    assert.equal(result.inSession.n, 1);
    assert.equal(result.inSession.enough, false);
    assert.equal(
      result.sentence.text,
      `Needs ${E1_MIN_UNLOCKS - 1} more achievements linked to a session to show this.`,
    );
  });

  it('coloca cada logro en su minuto de sesión y descarta los imposibles', () => {
    const s = session('g', '2026-08-01T20:00:00Z', 120);
    const unlocks = [
      ...Array.from({ length: 15 }, (_, i) =>
        ach('g', `2026-08-01T20:${String(i).padStart(2, '0')}:00Z`, { sessionId: s.id }),
      ),
      ...Array.from({ length: 5 }, () => ach('g', '2026-08-01T21:40:00Z', { sessionId: s.id })),
      ach('g', '2026-08-01T19:00:00Z', { sessionId: s.id }), // antes de empezar
      ach('g', '2026-08-01T23:00:00Z', { sessionId: s.id }), // mucho después de cerrar
      ach('g', '2026-08-01T20:10:00Z', { sessionId: s.id, dateReliable: false }),
    ];
    const result = achievementTiming(unlocks, [s], [pt({ gameId: 'g', measuredHours: 2 })], UTC);
    assert.deepEqual(
      result.inSession.buckets.map((bucket) => bucket.count),
      [15, 0, 0, 0, 5],
    );
    assert.equal(result.unreliable, 1);
    assert.equal(result.inSession.enough, true);
    assert.match(
      result.sentence.text,
      /^Most achievements land in the first 15 minutes of a session/,
    );
  });

  it('el % del recorrido por horas solo usa juegos 100 % medidos', () => {
    const s1 = session('g', '2026-08-01T10:00:00Z', 60);
    const s2 = session('g', '2026-08-02T10:00:00Z', 60);
    // Un logro a mitad de la segunda sesión = 75 % del recorrido.
    const unlocks = Array.from({ length: 20 }, () => ach('g', '2026-08-02T10:30:00Z'));
    const measured = achievementTiming(
      unlocks,
      [s1, s2],
      [pt({ gameId: 'g', measuredHours: 2 })],
      UTC,
    );
    assert.equal(measured.lifeByHours.buckets[3].count, 20);
    assert.equal(measured.inLife.basis, 'hours');

    const mixed = achievementTiming(
      unlocks,
      [s1, s2],
      [pt({ gameId: 'g', measuredHours: 2, manualHours: 10 })],
      UTC,
    );
    assert.equal(mixed.lifeByHours.n, 0);
  });

  it('el % por calendario usa inicio y final fechados al día, nunca año ni unknown', () => {
    const dayPt = pt({
      gameId: 'c',
      manualHours: 30,
      events: [ev('started', '2015-01-01'), ev('completed', '2015-01-11')],
    });
    const yearPt = pt({
      gameId: 'y',
      manualHours: 30,
      events: [ev('started', '2015-01-01', 'year'), ev('completed', '2015-12-31')],
    });
    const unlocks = [
      ...Array.from({ length: 20 }, () => ach('c', '2015-01-10T12:00:00Z')), // día 9 de 10
      ach('y', '2015-06-01T00:00:00Z'),
    ];
    const result = achievementTiming(unlocks, [], [dayPt, yearPt], UTC);
    assert.equal(result.lifeByCalendar.n, 20);
    assert.equal(result.lifeByCalendar.buckets[4].count, 20);
    assert.equal(result.inLife.basis, 'calendar');
    assert.equal(result.sentence.text, 'Most achievements land in the final stretch of a game.');
  });

  it('inicio y final el mismo día: sin fracción (división por cero)', () => {
    const samePt = pt({
      gameId: 's',
      events: [ev('started', '2015-01-01'), ev('completed', '2015-01-01')],
    });
    const result = achievementTiming([ach('s', '2015-01-01T12:00:00Z')], [], [samePt], UTC);
    assert.equal(result.lifeByCalendar.n, 0);
  });
});

describe('E2 · logros por hora y % del catálogo', () => {
  const games = ['a', 'b', 'c', 'd', 'e'].map((gameId) => pt({ gameId, manualHours: 10 }));
  const catalogs = games.map((game) => ({ gameId: game.gameId, total: 10 }));

  it('calcula logros por hora, % del catálogo y cazadores', () => {
    const unlocks = [
      ...Array.from({ length: 10 }, () => ach('a', '2020-01-01T00:00:00Z', { globalPercent: 10 })),
      ...['b', 'c', 'd', 'e'].map((gameId) => ach(gameId, '2020-01-01T00:00:00Z')),
    ];
    const result = achievementRate(unlocks, catalogs, games);
    assert.equal(result.enough, true);
    assert.equal(result.hunters.length, 1);
    assert.equal(result.hunters[0].gameId, 'a');
    assert.equal(result.games[0].perHour, 1);
    assert.equal(result.games[0].meanRarity, 10);
    assert.equal(result.overallPerHour, 14 / 50);
    assert.equal(
      result.sentence.text,
      'You chase achievements in 1 game; on average you get 0.3 an hour.',
    );
  });

  it('juegos sin horas no dividen entre cero ni entran en la dispersión', () => {
    const result = achievementRate(
      [ach('z', '2020-01-01T00:00:00Z')],
      [{ gameId: 'z', total: 5 }],
      [pt({ gameId: 'z' })],
    );
    assert.equal(result.games[0].perHour, null);
    assert.equal(result.points.length, 0);
    assert.equal(result.overallPerHour, null);
    assert.equal(result.missing, E2_MIN_GAMES);
  });

  it('catálogo desconocido o vacío: sin %', () => {
    const result = achievementRate(
      [ach('q', '2020-01-01T00:00:00Z')],
      [{ gameId: 'q', total: 0 }],
      [pt({ gameId: 'q', manualHours: 1 })],
    );
    assert.equal(result.games[0].catalogShare, null);
  });
});

describe('E3 · la hazaña más rara de cada año', () => {
  it('elige el menor globalPercent de cada año y el récord absoluto', () => {
    const result = rarestPerYear(
      [
        ach('a', '2020-03-01T00:00:00Z', { globalPercent: 4, name: 'Four' }),
        ach('a', '2020-04-01T00:00:00Z', { globalPercent: 2, name: 'Two' }),
        ach('b', '2021-04-01T00:00:00Z', { globalPercent: 0.8, name: 'Rare', gameTitle: 'Moss' }),
        ach('b', '2022-04-01T00:00:00Z', { globalPercent: null }),
        ach('b', '2023-04-01T00:00:00Z', { globalPercent: 0.1, dateReliable: false }),
      ],
      UTC,
    );
    assert.deepEqual(
      result.years.map((year) => [year.year, year.name]),
      [
        [2020, 'Two'],
        [2021, 'Rare'],
      ],
    );
    assert.equal(result.rarest?.name, 'Rare');
    assert.equal(
      result.sentence.text,
      'Your rarest feat: Rare in Moss, which 0.8% of players have, in 2021.',
    );
  });

  it('el año sale de la zona del que mira', () => {
    const unlock = [ach('a', '2020-12-31T23:30:00Z', { globalPercent: 1 })];
    assert.equal(rarestPerYear(unlock, { timeZone: 'Europe/Madrid' }).years[0].year, 2021);
    assert.equal(rarestPerYear(unlock, { timeZone: 'UTC' }).years[0].year, 2020);
  });

  it('un solo año no basta', () => {
    const result = rarestPerYear([ach('a', '2020-01-01T00:00:00Z', { globalPercent: 3 })], UTC);
    assert.equal(result.enough, false);
    assert.equal(result.sentence.text, 'Needs 1 more year with rated achievements to show this.');
  });

  it('desempata por el más antiguo', () => {
    const result = rarestPerYear(
      [
        ach('a', '2020-05-01T00:00:00Z', { globalPercent: 1, name: 'Later' }),
        ach('a', '2020-02-01T00:00:00Z', { globalPercent: 1, name: 'Earlier' }),
      ],
      { timeZone: 'UTC', now: at('2026-01-01T00:00:00Z') },
    );
    assert.equal(result.years[0].name, 'Earlier');
  });
});
