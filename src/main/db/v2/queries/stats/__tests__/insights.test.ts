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
  seedCatalog,
  seedEmulator,
  seedGame,
  seedPlanEntry,
  seedPlaythrough,
  seedSession,
  seedSpendEvent,
  seedStateEvent,
  seedUnlock,
  type QueryFixture,
} from '../../common/__tests__/fixtures';
import { getGameById, getGames } from '../../library';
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

  it('tiempo con mando: solo de las cerradas que lo midieron, con su muestra (§10.9)', () => {
    const gameId = seedGame(fx.ctx, { title: 'Hades' });
    const playthroughId = seedPlaythrough(fx.ctx, { gameId });
    const closed = (start: Date, h: number, controllerSec: number | null): void => {
      seedSession(fx.ctx, {
        playthroughId,
        startedAt: start,
        endedAt: new Date(start.getTime() + hours(h)),
        controllerSec,
      });
    };
    closed(day(1), 2, 5400); // 1,5 h de 2 con mando
    closed(day(2), 1, 0); // medida, sin mando
    closed(day(3), 3, null); // anterior al dato: fuera de la muestra
    seedSession(fx.ctx, { playthroughId, startedAt: day(4), endedAt: null }); // abierta
    seedSession(fx.ctx, {
      playthroughId,
      startedAt: day(-400),
      endedAt: new Date(day(-400).getTime() + hours(3)),
      source: 'legacy_manual',
      datePrecision: 'month',
    });

    const [playthrough] = getStatsInsights(fx.ctx).games[0]!.playthroughs;
    assert.equal(playthrough!.measuredSeconds, 6 * 3600);
    assert.equal(playthrough!.controllerSeconds, 5400);
    assert.equal(playthrough!.controllerMeasuredSeconds, 3 * 3600);
  });

  it('V14-2: unas horas a mano negativas de datos viejos cuentan 0 en Stats y en la biblioteca', () => {
    const gameId = seedGame(fx.ctx, { title: 'Outer Wilds' });
    const playthroughId = seedPlaythrough(fx.ctx, { gameId, manualHours: -10 });
    seedSession(fx.ctx, {
      playthroughId,
      startedAt: day(1),
      endedAt: new Date(day(1).getTime() + hours(2)),
    });
    seedStateEvent(fx.ctx, { playthroughId, type: 'completed', occurredAt: day(2) });

    const [playthrough] = getStatsInsights(fx.ctx).games[0]!.playthroughs;
    assert.equal(playthrough!.manualHours, 0);
    const [game] = getGames(fx.ctx);
    assert.equal(game!.totalHours, 2);
    assert.deepEqual(
      game!.manualIterations.map((manual) => manual.hours),
      [0],
    );
    // Lo guardado sigue ahí para que Edit lo enseñe y se pueda corregir.
    const detail = getGameById(fx.ctx, gameId)!;
    assert.equal(detail.iterations[0]!.manualTotalPlayed, -10);
    assert.equal(detail.totalHours, 2);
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
      reliablePercent: [null, null],
      unreliablePercent: [null],
      inSession: 0,
      catalogTotal: null,
      bySource: [{ source: 'steam', unlocked: 3, total: null }],
    });
    assert.deepEqual(insights.feats, []);
  });

  it('trae la rareza, el tamaño del catálogo y los candidatos a hazaña de cada año', () => {
    const gameId = seedGame(fx.ctx, { title: 'Hades' });
    seedCatalog(fx.ctx, {
      gameId,
      items: [
        { apiName: 'A', displayName: 'Common', globalPercent: 61.234 },
        { apiName: 'B', displayName: 'Rare', globalPercent: 2.5 },
        { apiName: 'C', displayName: 'Rarer', globalPercent: 1.2 },
        { apiName: 'D', displayName: 'Rarest', globalPercent: 0.4 },
        { apiName: 'E', displayName: 'Re-stamped', globalPercent: 0.1 },
        { apiName: 'F', displayName: 'Next year', globalPercent: 9 },
        { apiName: 'G', displayName: 'Locked', globalPercent: 0.01 },
      ],
    });
    seedCatalog(fx.ctx, { gameId, source: 'ra', items: [{ apiName: 'R1' }] });
    const year = (d: Date): number => d.getFullYear();
    const sameYear = [day(1), day(2), day(3), day(4)];
    // Mismo año en los cuatro (T0 es 13 de noviembre: +4 días no cambia de año).
    assert.equal(new Set(sameYear.map(year)).size, 1);
    seedUnlock(fx.ctx, { gameId, apiName: 'A', unlockedAt: day(1) });
    seedUnlock(fx.ctx, { gameId, apiName: 'B', unlockedAt: day(2) });
    seedUnlock(fx.ctx, { gameId, apiName: 'C', unlockedAt: day(3) });
    seedUnlock(fx.ctx, { gameId, apiName: 'D', unlockedAt: day(4) });
    seedUnlock(fx.ctx, { gameId, apiName: 'E', unlockedAt: day(1), dateReliable: false });
    seedUnlock(fx.ctx, { gameId, apiName: 'F', unlockedAt: day(400) });
    // Un logro que ya no está en el catálogo: cuenta, sin rareza.
    seedUnlock(fx.ctx, { gameId, apiName: 'GONE', unlockedAt: day(5) });

    const insights = getStatsInsights(fx.ctx);
    const [series] = insights.achievements;
    assert.equal(series.catalogTotal, 8);
    // Sin sumar fuentes: los de Steam que su catálogo lista (GONE no), contra
    // los 7 de Steam. RA no tiene desbloqueos y no sale.
    assert.deepEqual(series.bySource, [{ source: 'steam', unlocked: 6, total: 7 }]);
    assert.deepEqual(series.reliablePercent, [61.23, 2.5, 1.2, 0.4, null, 9]);
    assert.deepEqual(series.unreliablePercent, [0.1]);

    // Tres por año, los más raros con fecha fiable; el re-sellado no entra.
    assert.deepEqual(
      insights.feats.map((feat) => [feat.year, feat.name, feat.globalPercent]),
      [
        [year(day(1)), 'Rarest', 0.4],
        [year(day(1)), 'Rarer', 1.2],
        [year(day(1)), 'Rare', 2.5],
        [year(day(400)), 'Next year', 9],
      ],
    );
    assert.equal(insights.feats[0].achievementId, `${gameId}:steam:D`);
    assert.equal(insights.feats[0].at, day(4).getTime());
  });

  it('marca los juegos de la biblioteca que pasaron por el Plan', () => {
    const stamped = seedGame(fx.ctx, { title: 'Stamped', promotedAt: day(1) });
    const tombstoned = seedGame(fx.ctx, { title: 'Tombstoned' });
    const planEntry = seedPlanEntry(fx.ctx, { gameId: tombstoned });
    fx.ctx.store.remove('plan_entries', planEntry);
    const never = seedGame(fx.ctx, { title: 'Never planned' });
    const planned = seedGame(fx.ctx, { title: 'Still planned', planned: true });

    const byId = new Map(getStatsInsights(fx.ctx).games.map((game) => [game.gameId, game]));
    assert.equal(byId.get(stamped)!.fromPlan, true);
    assert.equal(byId.get(tombstoned)!.fromPlan, true);
    assert.equal(byId.get(never)!.fromPlan, false);
    assert.equal(byId.get(planned)!.fromPlan, false);
  });

  it('suma las sesiones medidas de cada emulador por año y dispositivo, sin rutas', () => {
    const gameId = seedGame(fx.ctx, { title: 'Metroid Prime', isEmulated: true });
    const playthroughId = seedPlaythrough(fx.ctx, { gameId, playedPlatform: 'Emulated' });
    const dolphin = seedEmulator(fx.ctx, { name: 'Dolphin' });
    const idle = seedEmulator(fx.ctx, { name: 'Idle' });
    seedSession(fx.ctx, { playthroughId, emulatorId: dolphin, startedAt: day(1) });
    seedSession(fx.ctx, { playthroughId, emulatorId: dolphin, startedAt: day(2) });
    // Sin asignar a un juego: horas del emulador igualmente.
    seedSession(fx.ctx, { emulatorId: dolphin, startedAt: day(3) });
    // Abierta: no suma.
    seedSession(fx.ctx, { emulatorId: dolphin, startedAt: day(4), endedAt: null });

    const insights = getStatsInsights(fx.ctx);
    const fact = insights.emulators.find((emulator) => emulator.id === dolphin)!;
    assert.equal(fact.name, 'Dolphin');
    assert.deepEqual(fact.usage, [
      { year: day(1).getFullYear(), deviceId: fx.ctx.deviceId, sessions: 3, seconds: 3 * 3600 },
    ]);
    assert.deepEqual(fact.gameIds, [gameId]);
    assert.deepEqual(insights.emulators.find((emulator) => emulator.id === idle)!.usage, []);
    assert.equal(JSON.stringify(insights).includes('Emulators\\\\'), false);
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
