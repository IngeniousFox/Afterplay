import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  endlessGames,
  F1_MIN_PLAYTHROUGHS,
  F3_STALE_DAYS,
  platformsByYear,
  shelfBreakdownAt,
  shelfOverTime,
  storageByDevice,
  waitingPurchases,
} from '../library';
import { ach, at, buy, ev, pt, session } from './fixtures';

const NOW = at('2026-11-23T12:00:00Z');
const UTC = { timeZone: 'UTC', now: NOW };

describe('F1 · tu estantería por estados', () => {
  const finished = Array.from({ length: 6 }, (_, i) =>
    pt({ gameId: `f${i}`, events: [ev('started', '2024-01-10'), ev('completed', '2025-03-01')] }),
  );
  const dropped = Array.from({ length: 4 }, (_, i) =>
    pt({ gameId: `d${i}`, events: [ev('started', '2024-02-10'), ev('dropped', '2024-06-01')] }),
  );

  it('reconstruye el estado a final de cada mes desde los eventos', () => {
    const result = shelfOverTime([...finished, ...dropped], UTC);
    assert.equal(result.enough, true);
    assert.equal(result.months[0].month, '2024-01');
    assert.equal(result.months[result.months.length - 1].month, '2026-11');
    assert.deepEqual(result.months[0].counts, { playing: 6, completed: 0, resting: 0, dropped: 0 });
    const june24 = result.months.find((point) => point.month === '2024-06');
    assert.deepEqual(june24?.counts, { playing: 6, completed: 0, resting: 0, dropped: 4 });
    const last = result.months[result.months.length - 1];
    assert.equal(last.shares.completed, 0.6);
    assert.deepEqual(
      result.years.map((point) => point.year),
      [2024, 2025, 2026],
    );
    assert.equal(
      result.sentence.text,
      'Finished games went from 0% of your shelf in 2024 to 60% now.',
    );
  });

  it('no usa addedAt: las partidas sin fecha o con fecha unknown/año no entran', () => {
    const result = shelfOverTime(
      [
        ...finished,
        pt({ gameId: 'u', events: [ev('started', '2026-08-01T10:00:00Z', 'unknown')] }),
        pt({ gameId: 'y', events: [ev('completed', '2019-01-01', 'year')] }),
        pt({ gameId: 'n' }),
      ],
      UTC,
    );
    assert.equal(result.undated, 3);
    assert.equal(result.n, 6);
    assert.equal(result.enough, false);
    assert.equal(result.missing, F1_MIN_PLAYTHROUGHS - 6);
  });

  it('los infinitos van aparte', () => {
    const result = shelfOverTime(
      [pt({ gameId: 'e', endless: true, events: [ev('started', '2020-01-01')] })],
      UTC,
    );
    assert.equal(result.endlessExcluded, 1);
    assert.equal(result.months.length, 0);
  });

  it('on_hold y resting cuentan como «resting» y plan_to_play se ignora', () => {
    const result = shelfOverTime(
      [
        pt({
          gameId: 'r',
          events: [
            ev('started', '2026-09-01'),
            ev('on_hold', '2026-10-01'),
            ev('plan_to_play', '2026-11-01'),
          ],
        }),
      ],
      UTC,
    );
    assert.equal(result.months[result.months.length - 1].counts.resting, 1);
  });

  it('el desglose de una foto devuelve los ids de esas partidas', () => {
    const ids = shelfBreakdownAt([...finished, ...dropped], '2024-07', 'dropped', UTC);
    assert.deepEqual(
      ids,
      dropped.map((p) => p.id),
    );
  });

  it('el mes depende de la zona', () => {
    const late = pt({ gameId: 'z', events: [ev('started', '2024-01-31T23:30:00Z', 'datetime')] });
    assert.equal(shelfOverTime([late], { timeZone: 'UTC', now: NOW }).months[0].month, '2024-01');
    assert.equal(
      shelfOverTime([late], { timeZone: 'Europe/Madrid', now: NOW }).months[0].month,
      '2024-02',
    );
  });
});

describe('F2 · plataformas, origen y emulación por año', () => {
  it('agrupa por año de inicio (vale la precisión de año) y cuenta emulados', () => {
    const playthroughs = [
      pt({
        gameId: 'a',
        platform: 'Steam',
        events: [ev('started', '2020-05-01')],
        manualHours: 10,
      }),
      pt({ gameId: 'b', platform: 'Steam', events: [ev('started', '2020-01-01', 'year')] }),
      pt({
        gameId: 'c',
        platform: 'Emulated',
        origin: 'Pirate',
        events: [ev('started', '2021-02-01')],
      }),
      pt({ gameId: 'd', platform: 'PC', isEmulated: true, events: [ev('started', '2021-02-01')] }),
      pt({ gameId: 'e', platform: null, origin: null, events: [ev('started', '2021-03-01')] }),
      pt({
        gameId: 'f',
        platform: 'Steam',
        events: [ev('started', '2026-08-01T00:00:00Z', 'unknown')],
      }),
    ];
    const result = platformsByYear(playthroughs, UTC);
    assert.equal(result.enough, true);
    assert.equal(result.undated, 1);
    assert.deepEqual(result.years[0].byPlatform, { Steam: 2 });
    assert.equal(result.years[1].emulated, 2);
    assert.equal(result.years[1].byOrigin.Unknown, 1);
    assert.equal(result.platforms[0].category, 'Steam');
    assert.equal(result.platforms[0].manualHours, 10);
    assert.equal(
      result.sentence.text,
      'Steam carries 50% of your playthroughs; 2 playthroughs were emulated.',
    );
  });

  it('sin fechas: faltan partidas con inicio', () => {
    const result = platformsByYear([pt({ gameId: 'a' })], UTC);
    assert.equal(result.enough, false);
    assert.match(result.sentence.text, /playthroughs with a start date/);
  });
});

describe('F3 · GB por PC', () => {
  const GB = 1024 ** 3;
  it('suma por PC y separa lo que lleva 6 meses sin tocar', () => {
    const recent = new Date(NOW.getTime() - 10 * 86_400_000);
    const old = new Date(NOW.getTime() - (F3_STALE_DAYS + 1) * 86_400_000);
    const result = storageByDevice(
      [
        {
          gameId: 'a',
          title: 'A',
          deviceId: 'd1',
          deviceName: 'Desktop',
          bytes: 100 * GB,
          lastPlayedAt: recent,
        },
        {
          gameId: 'b',
          title: 'B',
          deviceId: 'd1',
          deviceName: 'Desktop',
          bytes: 50 * GB,
          lastPlayedAt: old,
        },
        {
          gameId: 'c',
          title: 'C',
          deviceId: 'd1',
          deviceName: 'Desktop',
          bytes: 10 * GB,
          lastPlayedAt: null,
        },
        { gameId: 'd', title: 'D', deviceId: 'd2', deviceName: 'Laptop', bytes: null },
      ],
      UTC,
    );
    assert.equal(result.devices[0].deviceName, 'Desktop');
    assert.equal(result.devices[0].gb, 160);
    assert.equal(result.devices[0].staleGb, 60);
    assert.deepEqual(result.devices[0].staleGameIds, ['b', 'c']);
    assert.equal(result.devices[1].unknownSize, 1);
    assert.equal(
      result.sentence.text,
      'Desktop holds 160 GB. 60 GB is games untouched for six months.',
    );
  });

  it('sin tamaños medidos no hay tarjeta', () => {
    const result = storageByDevice([], UTC);
    assert.equal(result.enough, false);
    assert.equal(result.totalGb, 0);
  });
});

describe('F4 · lo que compraste y sigue esperando', () => {
  it('usa la fecha de compra, no la de alta, y reparte por antigüedad', () => {
    const playthroughs = [
      pt({ gameId: 'old', title: 'Old One' }),
      pt({ gameId: 'new', title: 'New One', manualHours: 0.5 }),
      pt({ gameId: 'played', manualHours: 20 }),
      pt({ gameId: 'dropped', events: [ev('dropped', '2020-01-01')] }),
      pt({ gameId: 'y' }),
    ];
    const purchases = [
      buy('old', 10, '2020-01-01'),
      buy('old', 5, '2022-01-01'), // DLC: cuenta la primera compra
      buy('new', 10, '2026-10-01'),
      buy('played', 10, '2020-01-01'),
      buy('dropped', 10, '2020-01-01'),
      buy('y', 10, '2019-01-01', { precision: 'year' }),
    ];
    const result = waitingPurchases(purchases, playthroughs, UTC);
    assert.equal(result.enough, true);
    assert.deepEqual(result.gameIds, ['old', 'new']);
    assert.equal(result.undated, 1);
    assert.equal(result.buckets[0].count, 1); // <6 meses
    assert.equal(result.buckets[4].count, 1); // 4 años o más
    assert.equal(result.oldest?.title, 'Old One');
    assert.equal(result.overFourYearsShare, 0.5);
    assert.equal(
      result.sentence.text,
      '2 games you bought are still waiting. The longest: Old One, for 6.9 years.',
    );
  });

  it('todo jugado: frase positiva', () => {
    const playthroughs = ['a', 'b', 'c', 'd', 'e'].map((gameId) => pt({ gameId, manualHours: 5 }));
    const result = waitingPurchases(
      playthroughs.map((p) => buy(p.gameId, 1, '2020-01-01')),
      playthroughs,
      UTC,
    );
    assert.equal(result.sentence.text, 'Everything you bought has been played.');
  });
});

describe('F5 · juegos infinitos', () => {
  it('cuota de horas, los que más pesan y a cuáles vuelves cada año', () => {
    const playthroughs = [
      pt({ gameId: 'e1', title: 'Arena', endless: true, manualHours: 400 }),
      pt({
        gameId: 'e2',
        title: 'Rally',
        endless: true,
        manualHours: 100,
        events: [ev('resting', '2024-05-01')],
      }),
      pt({ gameId: 'e3', title: 'Colony', endless: true, manualHours: 20 }),
      pt({ gameId: 'f', manualHours: 480 }),
    ];
    const result = endlessGames(
      playthroughs,
      [
        session('e1', '2026-08-01T20:00:00Z', 60),
        session('e1', '2025-08-01T20:00:00Z', 60, { measured: false }),
      ],
      [
        ach('e3', '2024-06-01T00:00:00Z'),
        ach('e1', '2023-06-01T00:00:00Z', { dateReliable: false }),
      ],
      UTC,
    );
    assert.equal(result.enough, true);
    assert.equal(result.hoursShare, 0.52);
    assert.equal(result.top[0].title, 'Arena');
    assert.deepEqual(
      result.returnsByYear.map((year) => [year.year, year.count]),
      [
        [2024, 2],
        [2026, 1],
      ],
    );
    assert.equal(result.averageReturnsPerYear, 1.5);
    assert.equal(
      result.sentence.text,
      '52% of your hours go to 3 endless games. You come back to about 2 of them a year.',
    );
  });

  it('sin horas en total no divide entre cero', () => {
    const result = endlessGames([pt({ gameId: 'e', endless: true })], [], [], UTC);
    assert.equal(result.hoursShare, null);
    assert.equal(result.enough, false);
  });
});
