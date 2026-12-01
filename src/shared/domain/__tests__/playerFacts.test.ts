import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  activeDayFactsOf,
  dropFactsOf,
  finishPaceOf,
  focusSharesOf,
  byHoursDesc,
  genreDisplayName,
  gameHistoryOf,
  genreRowsOf,
  libraryShapeOf,
  mostDroppedGenreOf,
  playthroughHoursResolver,
  replayedCountOf,
  timeOfDayFactsOf,
  type FactsGame,
  type FactsSession,
} from '../playerFacts';
import { toFactsGame, type StatsGameFacts } from '../statsInsights';

// Los hechos deterministas que comparten Stats y Player DNA. Las cifras de
// Player DNA las cubre además main/playerDna/__tests__ (que no debe cambiar).

const game = (id: string, overrides: Partial<FactsGame> = {}): FactsGame => ({
  id,
  title: id,
  genres: ['Role-playing (RPG)'],
  releaseYear: 2020,
  totalHours: 10,
  hltbMain: null,
  currentState: null,
  manualIterations: [],
  ...overrides,
});

const session = (gameId: string, at: Date, hours: number): FactsSession => ({
  gameId,
  iterationId: `it-${gameId}`,
  gameTitle: gameId,
  startedAt: at,
  endedAt: new Date(at.getTime() + hours * 3_600_000),
  durationSec: hours * 3600,
  isManual: false,
});

describe('playerFacts', () => {
  it('tasas de la biblioteca solo con base suficiente', () => {
    const two = libraryShapeOf([game('a', { currentState: 'completed' }), game('b')]);
    assert.equal(two.finishRate, null);
    const shape = libraryShapeOf([
      game('a', { currentState: 'completed' }),
      game('b', { currentState: 'dropped' }),
      game('c'),
      game('d', { totalHours: 0 }),
    ]);
    assert.equal(shape.played.length, 3);
    assert.equal(Math.round(shape.finishRate ?? 0), 33);
    assert.equal(Math.round(shape.dropRate ?? 0), 33);
  });

  it('terminados y abandonados por su HISTORIA, no por el estado de hoy (STA-H12)', () => {
    // b: terminado tres veces y vuelto a empezar; c y d: soltados y retomados.
    const games = [
      game('a', { genres: ['Indie'] }),
      game('b', { genres: ['Indie'], currentState: 'started' }),
      game('c', { genres: ['Indie'], currentState: 'started' }),
      game('d', { currentState: 'on_hold' }),
    ];
    const events = [
      { gameId: 'b', type: 'completed' },
      { gameId: 'b', type: 'completed' },
      { gameId: 'b', type: 'completed' },
      { gameId: 'c', type: 'dropped' },
      { gameId: 'd', type: 'dropped' },
    ];
    const shape = libraryShapeOf(games, events);
    assert.deepEqual(
      shape.finished.map((item) => item.id),
      ['b'],
    );
    assert.deepEqual(
      shape.dropped.map((item) => item.id),
      ['c', 'd'],
    );
    assert.equal(Math.round(shape.finishRate ?? 0), 25);
    assert.equal(Math.round(shape.dropRate ?? 0), 50);
    const indie = genreRowsOf(games, gameHistoryOf(games, events)).get('Indie')!;
    assert.deepEqual([indie.games, indie.finished, indie.dropped], [3, 1, 1]);
  });

  it('foco, géneros y el género que más abandonas', () => {
    const played = [
      game('a', { totalHours: 60 }),
      game('b', { totalHours: 30, genres: ['Shooter'], currentState: 'dropped' }),
      game('c', { totalHours: 10, genres: ['Shooter'], currentState: 'dropped' }),
      game('d', { totalHours: 5, genres: ['Shooter'] }),
    ];
    const focus = focusSharesOf(byHoursDesc(played), 105)!;
    assert.equal(Math.round(focus.top1Share), 57);
    const genres = genreRowsOf(played);
    assert.equal(genres.get('Shooter')?.games, 3);
    assert.equal(mostDroppedGenreOf(genres)?.name, 'Shooter');
    assert.equal(genreDisplayName('Role-playing (RPG)'), 'RPG');
  });

  it('horas de un playthrough, abandonos y ritmo frente a HLTB', () => {
    const sessions = [session('a', new Date(2024, 0, 1), 3)];
    const hours = playthroughHoursResolver(sessions);
    assert.equal(
      hours(game('a', { manualIterations: [{ iterationId: 'it-a', hours: 2 }] }), 'it-a'),
      5,
    );
    const events = [
      { gameId: 'a', iterationId: 'it-a', type: 'dropped', occurredAt: new Date(2024, 1, 1) },
      { gameId: 'z', iterationId: 'it-z', type: 'dropped', occurredAt: new Date(2024, 1, 1) },
    ];
    const drop = dropFactsOf(
      [game('a', { hltbMain: 10 }), game('b', { totalHours: 4, hltbMain: 8 })],
      sessions,
      events,
    );
    assert.deepEqual(drop.hours, [3, 4]);
    assert.equal(drop.medianHours, 3.5);
    assert.equal(drop.medianHltbShare, 40);
    const pace = finishPaceOf(
      [game('x', { hltbMain: 10, totalHours: 12 }), game('y', { hltbMain: 20, totalHours: 10 })],
      [],
      [],
    );
    assert.equal(pace.medianRatio, 0.9);
    assert.equal(
      replayedCountOf([...events, ...events].map((event) => ({ ...event, type: 'completed' }))),
      2,
    );
  });

  it('cuándo juegas y días activos, solo con sesiones medidas suficientes', () => {
    const few = [session('a', new Date(2024, 0, 6, 23), 2)];
    assert.equal(timeOfDayFactsOf(few), null);
    const many = Array.from({ length: 6 }, (_, day) =>
      session('a', new Date(2024, 0, 6 + day, 23), 2),
    );
    const time = timeOfDayFactsOf(many)!;
    assert.equal(time.peakHour, 23);
    assert.equal(time.timedCount, 6);
    const days = activeDayFactsOf(many)!;
    assert.equal(days.longestStreak, 6);
    assert.equal(days.activeShare, null);
  });

  it('un juego del DTO de Stats se lee igual que en Player DNA', () => {
    const facts = toFactsGame({
      gameId: 'g',
      title: 'Hades',
      genres: [],
      releaseYear: 2020,
      totalHours: 12,
      hltb: { main: 20, mainExtras: null, completionist: null },
      currentState: 'completed',
      playthroughs: [
        { id: 'p1', manualHours: 4 },
        { id: 'p2', manualHours: 0 },
      ],
    } as unknown as StatsGameFacts);
    assert.equal(facts.genres, null);
    assert.equal(facts.hltbMain, 20);
    assert.deepEqual(facts.manualIterations, [{ iterationId: 'p1', hours: 4 }]);
  });
});
