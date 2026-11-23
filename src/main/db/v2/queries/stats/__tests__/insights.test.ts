import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  filterableDevicesOf,
  loggedHoursOf,
  measuredHoursOf,
  playthroughHoursOf,
} from '../../../../../../shared/domain/statsInsights';
import {
  asOtherDevice,
  day,
  hours,
  openQueryDb,
  seedGame,
  seedPlaythrough,
  seedSession,
  seedSpendEvent,
  seedStateEvent,
  seedUnlock,
  type QueryFixture,
} from '../../common/__tests__/fixtures';
import { getGames } from '../../library';
import { getStatsInsights } from '../insights';

// Los hechos compartidos de Stats: qué viaja, qué no (notas y rutas) y que lo
// medido y lo registrado llegan separados.

let fx: QueryFixture;
beforeEach(() => {
  fx = openQueryDb();
});
afterEach(() => fx.close());

describe('getStatsInsights', () => {
  it('sin juegos devuelve un DTO vacío', () => {
    const insights = getStatsInsights(fx.ctx);
    assert.deepEqual(insights.games, []);
    assert.deepEqual(insights.achievements, []);
  });

  it('separa horas medidas, importadas y manuales, con los estados y el gasto', () => {
    const gameId = seedGame(fx.ctx, {
      title: 'Celeste',
      notes: 'private note',
      genresOverride: ['Platform', 'Indie'],
      endless: false,
      isEmulated: true,
      metadata: {
        genres: ['Ignored'],
        steamTags: [{ name: 'Precision Platformer', votes: 900 }],
        developer: 'Maddy Makes Games',
        igdbCollections: [{ id: 7, name: 'Celeste' }],
        releaseYear: 2018,
        releaseDate: new Date(2018, 0, 25),
        releaseDatePrecision: 'day',
        hltbMain: 8,
        hltbMainExtras: 14,
        hltbCompletionist: 38,
        ratingCritics: 92,
        ratingCriticsCount: 40,
        ratingUsers: 88,
        ratingUsersCount: 900,
        steamPositive: 1000,
        steamNegative: 20,
      },
      install: { executablePath: 'C:\\Games\\celeste.exe' },
    });
    const playthroughId = seedPlaythrough(fx.ctx, {
      gameId,
      origin: 'Purchased',
      playedPlatform: 'Switch',
      format: 'physical',
      manualHours: 5,
      rating: 4,
    });
    seedSession(fx.ctx, {
      playthroughId,
      startedAt: day(1),
      endedAt: new Date(day(1).getTime() + hours(2)),
      note: 'secret',
    });
    seedSession(fx.ctx, { playthroughId, startedAt: day(2), endedAt: null });
    seedSession(fx.ctx, {
      playthroughId,
      startedAt: day(-400),
      endedAt: new Date(day(-400).getTime() + hours(3)),
      source: 'legacy_manual',
      datePrecision: 'month',
    });
    seedStateEvent(fx.ctx, { playthroughId, type: 'started', occurredAt: day(0), note: 'n' });
    seedStateEvent(fx.ctx, { playthroughId, type: 'completed', occurredAt: day(3) });
    seedSpendEvent(fx.ctx, { gameId, amount: 19.99, occurredAt: day(-1), note: 'gift card' });

    const insights = getStatsInsights(fx.ctx);
    assert.equal(insights.games.length, 1);
    const [game] = insights.games;
    assert.equal(game.title, 'Celeste');
    assert.deepEqual(game.genres, ['Platform', 'Indie']);
    assert.deepEqual(game.steamTags, [{ name: 'Precision Platformer', votes: 900 }]);
    assert.equal(game.developer, 'Maddy Makes Games');
    assert.deepEqual(game.collections, [{ id: 7, name: 'Celeste' }]);
    assert.deepEqual(game.hltb, { main: 8, mainExtras: 14, completionist: 38 });
    assert.equal(game.ratings.critics, 92);
    assert.equal(game.ratings.steamNegative, 20);
    assert.equal(game.releaseDate, new Date(2018, 0, 25).getTime());
    assert.equal(game.isEmulated, true);
    assert.equal(game.planned, false);
    assert.equal(game.currentState, 'completed');

    const [playthrough] = game.playthroughs;
    assert.equal(playthrough.origin, 'Purchased');
    assert.equal(playthrough.platform, 'Switch');
    assert.equal(playthrough.format, 'physical');
    assert.equal(playthrough.rating, 4);
    assert.equal(playthrough.measuredSeconds, 2 * 3600);
    assert.equal(playthrough.measuredSessions, 2);
    assert.equal(playthrough.importedSeconds, 3 * 3600);
    assert.equal(playthrough.manualHours, 5);
    assert.deepEqual(playthrough.measuredSecondsByDevice, { [fx.ctx.deviceId]: 2 * 3600 });
    assert.equal(playthrough.firstMeasuredAt, day(1).getTime());
    assert.equal(playthrough.lastMeasuredAt, day(2).getTime());
    assert.deepEqual(
      playthrough.events.map((event) => [event.type, event.at, event.precision]),
      [
        ['started', day(0).getTime(), 'day'],
        ['completed', day(3).getTime(), 'day'],
      ],
    );
    assert.equal(measuredHoursOf(playthrough), 2);
    assert.equal(loggedHoursOf(playthrough), 8);
    assert.equal(playthroughHoursOf(playthrough), 10);
    // Las mismas horas que la biblioteca.
    assert.equal(game.totalHours, getGames(fx.ctx)[0].totalHours);

    assert.deepEqual(game.spend, [
      {
        amount: 19.99,
        currency: 'EUR',
        at: day(-1).getTime(),
        precision: 'day',
        type: 'purchase',
        playthroughId: null,
      },
    ]);

    // Ni notas ni rutas en ninguna parte del DTO.
    const json = JSON.stringify(insights);
    for (const secret of ['private note', 'secret', 'gift card', 'celeste.exe', 'C:\\\\']) {
      assert.equal(json.includes(secret), false, secret);
    }
  });

  it('incluye los juegos del Plan, marcados, y las series de logros fundidas', () => {
    const planned = seedGame(fx.ctx, { title: 'Hollow Knight', planned: { pinnedAt: day(0) } });
    const owned = seedGame(fx.ctx, { title: 'Hades' });
    seedUnlock(fx.ctx, { gameId: owned, apiName: 'A', unlockedAt: day(5) });
    // El mismo logro por dos orígenes: gana la fecha fiable más temprana.
    seedUnlock(fx.ctx, {
      gameId: owned,
      apiName: 'B',
      unlockedAt: day(9),
      origin: 'emu@pc' as never,
    });
    seedUnlock(fx.ctx, { gameId: owned, apiName: 'B', unlockedAt: day(2) });
    seedUnlock(fx.ctx, { gameId: owned, apiName: 'C', unlockedAt: day(1), dateReliable: false });

    const insights = getStatsInsights(fx.ctx);
    const plan = insights.games.find((game) => game.gameId === planned)!;
    assert.equal(plan.planned, true);
    assert.equal(plan.upNext, true);
    assert.deepEqual(plan.playthroughs, []);

    assert.equal(insights.achievements.length, 1);
    assert.deepEqual(insights.achievements[0], {
      gameId: owned,
      reliableAt: [day(2).getTime(), day(5).getTime()],
      unreliableAt: [day(1).getTime()],
      inSession: 0,
    });
  });

  it('cuenta lo medido por dispositivo y ofrece el filtro solo con varios no legacy', () => {
    const gameId = seedGame(fx.ctx, { title: 'Balatro' });
    const playthroughId = seedPlaythrough(fx.ctx, { gameId });
    seedSession(fx.ctx, { playthroughId, startedAt: day(1) });
    const other = asOtherDevice(fx.ctx, { name: 'Laptop' });
    other.seedSession({ playthroughId, startedAt: day(2) });
    other.seedSession({ playthroughId, startedAt: day(3) });

    const insights = getStatsInsights(fx.ctx);
    const [playthrough] = insights.games[0].playthroughs;
    assert.deepEqual(playthrough.measuredSecondsByDevice, {
      [fx.ctx.deviceId]: 3600,
      [other.deviceId]: 7200,
    });
    const laptop = insights.devices.find((device) => device.id === other.deviceId)!;
    assert.equal(laptop.name, 'Laptop');
    assert.equal(laptop.measuredSessions, 2);
    assert.equal(laptop.measuredSeconds, 7200);
    assert.equal(filterableDevicesOf(insights).length, 2);
  });
});
