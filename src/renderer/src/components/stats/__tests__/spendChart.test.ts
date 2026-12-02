// QUÉ BLINDA (V19-M2-1): «Spent per year / per month» no suma dólares como
// euros: las barras van en la moneda más usada y lo demás se dice aparte. Y
// una devolución se escribe «−€59.99 refunded», nunca «€-59.99».
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { spendChartData } from '../chartWindows';
import { formatMoney, formatMoneyIn, formatMoneyTotals } from '../../../../../shared/format';
import { spendKindLabel } from '../../../../../shared/domain/spend';

const NOW = new Date(2026, 11, 10, 12);
const at = (year: number, month: number): Date => new Date(year, month - 1, 15, 12);

describe('Spent per year: una moneda por eje (V19-M2-1)', () => {
  const events = [
    { amount: 1000, currency: 'EUR', occurredAt: at(2021, 3) },
    { amount: 12.99, currency: 'USD', occurredAt: at(2021, 4) },
    { amount: 500, currency: 'EUR', occurredAt: at(2022, 6) },
    { amount: 64.99, currency: 'USD', occurredAt: at(2022, 7) },
  ];

  it('las barras son la moneda más usada y el total no suma la otra', () => {
    const data = spendChartData(events, 'all', NOW);
    assert.equal(data.currency, 'EUR');
    const bar2021 = data.bars.find((bar) => bar.title === '2021');
    assert.equal(bar2021?.value, 1000, 'sin los $12.99');
    assert.equal(data.totalAmount, 1500);
    assert.equal(data.others.length, 1);
    assert.equal(data.others[0]?.currency, 'USD');
    assert.ok(Math.abs((data.others[0]?.amount ?? 0) - 77.98) < 1e-9);
    assert.equal(
      formatMoneyTotals([{ currency: data.currency, amount: data.totalAmount }, ...data.others]),
      '€1,500.00 + $77.98',
    );
  });

  it('un año: sus meses en la moneda más usada de ese año', () => {
    const data = spendChartData(
      [
        { amount: 20, currency: 'USD', occurredAt: at(2026, 2) },
        { amount: 30, currency: 'USD', occurredAt: at(2026, 3) },
        { amount: 10, currency: 'EUR', occurredAt: at(2026, 3) },
      ],
      2026,
      NOW,
    );
    assert.equal(data.currency, 'USD');
    assert.equal(data.totalAmount, 50);
    assert.deepEqual(data.others, [{ currency: 'EUR', amount: 10 }]);
  });
});

describe('una devolución se dice como tal (V19-M2-1)', () => {
  it('el menos va delante del símbolo, en euros y en otras monedas', () => {
    assert.equal(formatMoney(-59.99), '−€59.99');
    assert.equal(formatMoneyIn(-59.99, 'USD'), '−$59.99');
    assert.equal(formatMoney(59.99), '€59.99');
    assert.equal(formatMoney(-0.001), '€0.00', 'ni «−€0.00» ni «€-0.00»');
  });

  it('un importe negativo es «Refunded», sea compra o gasto dentro del juego', () => {
    assert.equal(spendKindLabel('ingame_spend', -59.99), 'Refunded');
    assert.equal(spendKindLabel('purchase', -5), 'Refunded');
    assert.equal(spendKindLabel('ingame_spend', 4.99), 'In-game spend');
    assert.equal(spendKindLabel('purchase', 20), 'Purchase');
  });
});
