import { useMemo } from 'react';
import { purchasesVsInGame } from '../../../../../shared/domain/insights/dh';
import { useStatsInsights } from '../../../hooks/stats';
import { formatMoneyIn } from '../../../../../shared/format';
import { CoverThumb, formatShare, InsightCard, useDrilldown, type DrilldownItem } from '../kit';
import { otherCurrenciesNote, spendCurrencyOf } from './whatItCostsAdapter';
import { gameIndexOf, toDhPurchases } from './whatYouPlayedAdapter';
import { Legend, StackedYears } from './whatYouPlayedRows';

// D3 «COMPRAS FRENTE A GASTO DENTRO DEL JUEGO». Reconstruido (spend_events):
// qué parte del gasto se fue en DLC y microtransacciones. Sin ningún gasto
// dentro del juego apuntado, una línea que lo dice. Cálculo:
// shared/domain/insights/dh/money.ts.
//
// Year: los gastos de ese año. Device: el gasto no tiene dispositivo. Sin
// ningún gasto en el periodo no pinta nada (el capítulo ya lo dice).
// «Where it went» son las portadas de los juegos con su gasto debajo.

const ID = 'what-you-played.in-game-spend';
const TITLE = 'Purchases vs in-game spend';

export const D3InGameSpend = ({
  year,
  deviceId,
}: {
  year: number | 'all';
  deviceId: string | null;
}): React.JSX.Element | null => {
  const { insights } = useStatsInsights();
  const drilldown = useDrilldown();
  // V19-M2-1: shares and totals of ONE currency (the most used), said so;
  // never dollars added as euros.
  const currency = spendCurrencyOf(insights);
  const otherCurrencies = otherCurrenciesNote(insights);
  const formatMoney = (amount: number): string => formatMoneyIn(amount, currency);
  const { result, index } = useMemo(() => {
    const chapterCurrency = spendCurrencyOf(insights);
    return {
      result: purchasesVsInGame(toDhPurchases(insights, { year, currency: chapterCurrency }), {
        currency: chapterCurrency,
      }),
      index: gameIndexOf(insights),
    };
  }, [insights, year]);

  // P2-H12: the hero says once that spending is not tied to a device.
  if (deviceId !== null) return null;
  // Sin ningún gasto en el periodo ya lo dice la línea del gasto del capítulo.
  if (result.purchaseTotal + result.inGameTotal <= 0) return null;

  const openGames = (): void => {
    const items: DrilldownItem[] = result.topInGame.map((game) => ({
      key: game.gameId,
      gameId: game.gameId,
      title: index.get(game.gameId)?.title ?? 'Unknown game',
      coverUrl: index.get(game.gameId)?.coverUrl ?? null,
      value: formatMoney(game.inGame),
      detail: game.purchase > 0 ? `Bought for ${formatMoney(game.purchase)}` : undefined,
    }));
    drilldown.open({
      title: year === 'all' ? 'In-game spending' : `In-game spending in ${year}`,
      subtitle: 'DLC and microtransactions you logged, by game',
      items,
    });
  };

  return (
    <InsightCard
      id={ID}
      title={TITLE}
      aside={year === 'all' ? 'All time' : String(year)}
      sample={{ n: result.n, unit: 'in-game spend', min: result.min }}
      empty={result.reason === 'none'}
      insufficientText={result.reason === 'none' ? result.sentence.text : undefined}
      conclusion={
        result.inGameShare === null || result.inGameTotal <= 0 ? (
          // P3-H10: refunds (negative entries) outweigh the in-game spending.
          <>{result.sentence.text}</>
        ) : (
          <>
            <b>{formatShare(result.inGameShare)}</b> of your spending
            {year === 'all' ? '' : ` in ${year}`} went on in-game purchases,{' '}
            <b>{formatMoney(result.inGameTotal)}</b> in total.
          </>
        )
      }
      howCalculated={{
        formula:
          'In-game spend ÷ (purchases + in-game spend), from the spending you logged, by the year it happened.',
        exclusions: ['Entries without an amount', ...(otherCurrencies ? [otherCurrencies] : [])],
      }}
      onDrilldown={openGames}
    >
      <div className="grid gap-x-8 gap-y-5 min-[980px]:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        {year === 'all' ? (
          <section aria-label="Spending per year" className="flex flex-col gap-2.5">
            <StackedYears
              label="Purchases and in-game spend per year"
              formatTotal={formatMoney}
              columns={result.years.map((bucket) => ({
                year: bucket.year,
                segments: [
                  { label: 'Purchases', tone: 'phosphor' as const, value: bucket.purchase },
                  { label: 'In-game', tone: 'tube' as const, value: bucket.inGame },
                ],
              }))}
            />
            <Legend
              items={[
                { label: 'Purchases', tone: 'phosphor' },
                { label: 'DLC and microtransactions', tone: 'tube' },
              ]}
            />
          </section>
        ) : (
          <section aria-label="Spending split" className="flex flex-col gap-2.5">
            <div
              className="flex h-3 overflow-hidden rounded-full bg-raised"
              role="img"
              aria-label={`${formatMoney(result.purchaseTotal)} purchases, ${formatMoney(result.inGameTotal)} in-game`}
            >
              <span
                className="h-full bg-phosphor"
                style={{
                  width: `${(1 - (result.inGameShare ?? 0)) * 100}%`,
                }}
              />
              <span
                className="h-full bg-tube"
                style={{ width: `${(result.inGameShare ?? 0) * 100}%` }}
              />
            </div>
            <Legend
              items={[
                { label: `Purchases ${formatMoney(result.purchaseTotal)}`, tone: 'phosphor' },
                { label: `In-game ${formatMoney(result.inGameTotal)}`, tone: 'tube' },
              ]}
            />
          </section>
        )}
        <section aria-label="Where the in-game money went">
          <h4 className="mb-1.5 text-small font-semibold text-bone">Where it went</h4>
          <ul aria-label="In-game spend by game" className="flex flex-wrap gap-x-4 gap-y-3">
            {result.topInGame.slice(0, 5).map((game) => {
              const title = index.get(game.gameId)?.title ?? 'Unknown game';
              return (
                <li key={game.gameId} className="flex w-20 flex-col">
                  <CoverThumb
                    item={{ title, coverUrl: index.get(game.gameId)?.coverUrl ?? null }}
                    size="md"
                  />
                  <span className="mt-1.5 font-display text-[20px] leading-none font-bold text-tube tabular-nums">
                    {formatMoney(game.inGame)}
                  </span>
                  <span className="mt-1 text-small leading-snug break-words text-dust">
                    {title}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </InsightCard>
  );
};
