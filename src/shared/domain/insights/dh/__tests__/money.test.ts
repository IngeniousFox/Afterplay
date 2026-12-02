import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  D1_MIN_GAMES,
  D2_MIN_CLOSED_GAMES,
  D4_MIN_PURCHASES,
  moneyInBarelyPlayed,
  purchaseCalendar,
  purchasesVsInGame,
  purchaseValue,
} from '../money';
import type { DhPlaythrough } from '../types';
import { at, buy, ev, pt } from './fixtures';

const UTC = { timeZone: 'UTC', now: at('2026-11-23T12:00:00Z') };

describe('D1 · el valor de cada compra', () => {
  const games = ['a', 'b', 'c', 'd', 'e'].map((gameId, index) =>
    pt({ gameId, title: `Title ${gameId}`, manualHours: (index + 1) * 10, measuredHours: 0 }),
  );
  const purchases = games.map((game) => buy(game.gameId, 20, '2020-05-01'));

  it('calcula el €/h de cada juego y ordena las listas', () => {
    const result = purchaseValue(purchases, games, UTC);
    assert.equal(result.n, 5);
    assert.equal(result.enough, true);
    assert.equal(result.bestValue[0].gameId, 'e'); // 20 € / 50 h
    assert.equal(result.bestValue[0].costPerHour, 0.4);
    assert.equal(result.mostExpensive[0].gameId, 'a'); // 20 € / 10 h
    assert.equal(result.overallCostPerHour, 100 / 150);
    assert.equal(result.sentence.text, 'Your best buy was Title e: €0.40 an hour over 50h.');
    assert.deepEqual(result.diagonals, [0.5, 1, 5, 20]);
    assert.deepEqual(result.domain.spend, [1, 2]);
  });

  it('un juego con gasto y 0 horas no divide entre cero: va aparte', () => {
    const result = purchaseValue(
      [...purchases, buy('z', 30, '2021-01-01')],
      [...games, pt({ gameId: 'z' })],
      UTC,
    );
    assert.equal(
      result.points.some((point) => point.gameId === 'z'),
      false,
    );
    assert.deepEqual(result.unplayed, { gameIds: ['z'], spend: 30 });
    assert.ok(result.points.every((point) => Number.isFinite(point.costPerHour)));
  });

  it('un juego comprado sin partidas también va aparte', () => {
    const result = purchaseValue([buy('ghost', 15, '2019-01-01')], [], UTC);
    assert.deepEqual(result.unplayed.gameIds, ['ghost']);
    assert.equal(result.overallCostPerHour, null);
    assert.equal(result.medianCostPerHour, null);
  });

  it('con pocos juegos dice cuántos faltan', () => {
    const result = purchaseValue(purchases.slice(0, 2), games, UTC);
    assert.equal(result.enough, false);
    assert.equal(result.missing, D1_MIN_GAMES - 2);
    assert.match(result.sentence.text, /^Needs 3 more games with spending and hours/);
  });

  it('suma medidas y manuales, y las expone por separado', () => {
    const result = purchaseValue(
      [buy('m', 10, '2026-08-01')],
      [pt({ gameId: 'm', measuredHours: 2, manualHours: 3 })],
      UTC,
    );
    assert.equal(result.points[0].hours, 5);
    assert.equal(result.points[0].measuredHours, 2);
    assert.equal(result.points[0].manualHours, 3);
  });
});

describe('D2 · el dinero en juegos que dejaste', () => {
  const closed = (
    gameId: string,
    hours: number,
    state: 'dropped' | 'completed',
    hltb = 20,
  ): DhPlaythrough =>
    pt({
      gameId,
      title: `Title ${gameId}`,
      manualHours: hours,
      hltbMainHours: hltb,
      events: [ev('started', '2020-01-01'), ev(state, '2020-02-01')],
    });

  it('cuenta los abandonados con menos de 2 h o menos del 10 % de HLTB', () => {
    const playthroughs = [
      closed('a', 1, 'dropped'), // < 2 h
      closed('b', 5, 'dropped', 80), // < 10 % de 80
      closed('c', 5, 'dropped', 20), // ni lo uno ni lo otro
      closed('d', 1, 'completed'), // terminado: no cuenta
      closed('e', 30, 'completed'),
    ];
    const purchases = ['a', 'b', 'c', 'd', 'e'].map((gameId) => buy(gameId, 10, '2020-01-01'));
    const result = moneyInBarelyPlayed(purchases, playthroughs, UTC);
    assert.equal(result.enough, true);
    assert.deepEqual(result.gameIds.sort(), ['a', 'b']);
    assert.equal(result.totalSpend, 20);
    assert.equal(result.costPerHour, 20 / 6);
    assert.equal(
      result.sentence.text,
      '€20.00 went on 2 games you dropped early. They came out at €3.33 an hour.',
    );
    assert.ok((result.meanPurchaseAgeYears ?? 0) > 6);
  });

  it('los infinitos van aparte', () => {
    const playthroughs = [
      pt({ gameId: 'inf', endless: true, events: [ev('dropped', '2021-01-01')] }),
    ];
    const result = moneyInBarelyPlayed([buy('inf', 50, '2021-01-01')], playthroughs, UTC);
    assert.equal(result.endlessExcluded, 1);
    assert.equal(result.count, 0);
  });

  it('abandonados con 0 horas: sin €/h y frase sin división', () => {
    const playthroughs = ['a', 'b', 'c', 'd', 'e'].map((gameId) => closed(gameId, 0, 'dropped'));
    const purchases = playthroughs.map((p) => buy(p.gameId, 5, '2020-01-01'));
    const result = moneyInBarelyPlayed(purchases, playthroughs, UTC);
    assert.equal(result.costPerHour, null);
    assert.equal(result.sentence.text, '€25.00 went on 5 games you dropped without playing.');
  });

  it('ninguno dejado: una frase positiva, no un cero', () => {
    const playthroughs = ['a', 'b', 'c', 'd', 'e'].map((gameId) => closed(gameId, 30, 'completed'));
    const purchases = playthroughs.map((p) => buy(p.gameId, 5, '2020-01-01'));
    const result = moneyInBarelyPlayed(purchases, playthroughs, UTC);
    assert.equal(result.count, 0);
    assert.match(result.sentence.text, /^Every game you paid for and dropped/);
  });

  it('las compras con fecha de solo año no miden antigüedad', () => {
    const playthroughs = [closed('a', 1, 'dropped')];
    const result = moneyInBarelyPlayed(
      [buy('a', 10, '2020-01-01', { precision: 'year' })],
      playthroughs,
      UTC,
    );
    assert.equal(result.games[0].purchaseAgeDays, null);
    assert.equal(result.enough, false);
    assert.equal(result.missing, D2_MIN_CLOSED_GAMES - 1);
  });
});

describe('D3 · compras frente a gasto dentro del juego', () => {
  it('sin ningún gasto dentro lo dice claro (los datos reales del usuario)', () => {
    const result = purchasesVsInGame([buy('a', 10, '2020-01-01'), buy('b', 20, '2021-01-01')], UTC);
    assert.equal(result.reason, 'none');
    assert.equal(result.enough, false);
    assert.equal(
      result.sentence.text,
      'No in-game spending logged yet: all 2 entries are purchases.',
    );
    assert.equal(result.inGameShare, 0);
  });

  it('con una sola compra, singular (STA-H7)', () => {
    const result = purchasesVsInGame([buy('a', 10, '2020-01-01')], UTC);
    assert.equal(
      result.sentence.text,
      'No in-game spending logged yet: the 1 entry is a purchase.',
    );
  });

  it('sin gasto de ningún tipo', () => {
    const result = purchasesVsInGame([], UTC);
    assert.equal(result.sentence.text, 'No spending logged yet.');
    assert.equal(result.inGameShare, null);
  });

  it('pocos gastos dentro: faltan N', () => {
    const result = purchasesVsInGame(
      [buy('a', 10, '2020-01-01'), buy('a', 2, '2020-02-01', { type: 'ingame_spend' })],
      UTC,
    );
    assert.equal(result.reason, 'few');
    assert.equal(result.sentence.text, 'Needs 2 more in-game spends to show this.');
  });

  it('una cantidad negativa es una devolución de su tipo: cuenta como entrada de ese tipo (P3-H10)', () => {
    // P3: 7 purchases and one in-game refund of −59.99.
    const refund = purchasesVsInGame(
      [
        ...['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((game) => buy(game, 10, '2026-01-01')),
        buy('w', -59.99, '2026-03-01', { type: 'ingame_spend' }),
      ],
      UTC,
    );
    assert.notEqual(refund.reason, 'none');
    assert.doesNotMatch(refund.sentence.text, /No in-game spending/);
    assert.equal(refund.refunds, 1);
    assert.ok(Math.abs(refund.inGameTotal + 59.99) < 1e-9);
    // Purchases only: the count is the purchases', not every entry.
    const onlyPurchases = purchasesVsInGame(
      [buy('a', 10, '2020-01-01'), buy('a', -5, '2020-02-01')],
      UTC,
    );
    assert.equal(
      onlyPurchases.sentence.text,
      'No in-game spending logged yet: all 2 entries are purchases.',
    );
    // Enough in-game entries, but refunds outweigh them.
    const outweighed = purchasesVsInGame(
      [
        buy('a', 30, '2020-01-01'),
        buy('a', 5, '2020-02-01', { type: 'ingame_spend' }),
        buy('a', 5, '2020-03-01', { type: 'ingame_spend' }),
        buy('a', -20, '2020-04-01', { type: 'ingame_spend' }),
      ],
      UTC,
    );
    assert.equal(outweighed.reason, 'ok');
    assert.equal(outweighed.inGameShare, null);
    assert.match(outweighed.sentence.text, /^Refunds outweigh/);
  });

  it('reparte por año y por juego', () => {
    const result = purchasesVsInGame(
      [
        buy('a', 30, '2020-01-01'),
        buy('a', 5, '2020-06-01', { type: 'ingame_spend' }),
        buy('b', 5, '2021-06-01', { type: 'ingame_spend' }),
        buy('b', 10, '2021-07-01', { type: 'ingame_spend' }),
      ],
      UTC,
    );
    assert.equal(result.reason, 'ok');
    assert.deepEqual(result.years, [
      { year: 2020, purchase: 30, inGame: 5 },
      { year: 2021, purchase: 0, inGame: 15 },
    ]);
    assert.equal(result.topInGame[0].gameId, 'b');
    assert.equal(
      result.sentence.text,
      '40% of your spending went on in-game purchases, €20.00 in total.',
    );
  });
});

describe('D4 · tu calendario de compras', () => {
  const months = [6, 6, 6, 12, 12, 1, 2, 3, 4, 5, 7, 8];
  const purchases = months.map((month, index) =>
    buy(
      `g${index}`,
      month === 6 || month === 12 ? 30 : 10,
      `2020-${String(month).padStart(2, '0')}-15`,
    ),
  );

  it('suma por mes del año y encuentra los picos', () => {
    const result = purchaseCalendar(purchases, UTC);
    assert.equal(result.enough, true);
    assert.deepEqual(result.peakMonths, [6, 12]);
    assert.equal(result.months[5].amount, 90);
    assert.equal(result.months[5].count, 3);
    assert.equal(result.medianPrice, 10);
    assert.equal(
      result.sentence.text,
      'June and December are your big months: 68% of your spending. Typical price: €10.00.',
    );
  });

  it('el mes depende de la zona: 31-dic 23:30Z es enero en Madrid', () => {
    const late = [buy('x', 10, '2020-12-31T23:30:00Z')];
    assert.equal(purchaseCalendar(late, { timeZone: 'UTC' }).months[11].count, 1);
    assert.equal(purchaseCalendar(late, { timeZone: 'Europe/Madrid' }).months[0].count, 1);
  });

  it('ignora el gasto dentro del juego y las fechas de solo año', () => {
    const result = purchaseCalendar(
      [
        buy('a', 10, '2020-03-01', { type: 'ingame_spend' }),
        buy('b', 10, '2020-03-01', { precision: 'year' }),
      ],
      UTC,
    );
    assert.equal(result.undated, 1);
    assert.equal(result.n, 0);
    assert.equal(result.missing, D4_MIN_PURCHASES);
  });

  it('un solo mes con gasto no dice «junio y junio»', () => {
    const single = Array.from({ length: 12 }, (_, index) => buy(`s${index}`, 5, '2020-06-10'));
    assert.equal(
      purchaseCalendar(single, UTC).sentence.text,
      'All your spending lands in June. Typical price: €5.00.',
    );
  });
});
