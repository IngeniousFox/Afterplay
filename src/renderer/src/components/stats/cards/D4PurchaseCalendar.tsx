import { useMemo } from 'react';
import { cn } from '@/lib/utils';
import { MONTH_NAMES, MONTH_SHORT } from '../../../../../shared/domain/insights/dh/core';
import { purchaseCalendar } from '../../../../../shared/domain/insights/dh/money';
import type { StatsInsights } from '../../../../../shared/domain/statsInsights';
import { chartGroup, growY, useInView } from '../../fx/chart';
import { ChartTip, ChartTipBody } from '../kit/chartHover';
import { chartTipPosition, hoverDim } from '../kit/chartHoverMath';
import { InsightCard } from '../kit/InsightCard';
import { useDrilldown, type DrilldownItem } from '../kit/drilldown';
import { formatDay, formatNumber, formatShare } from '../kit/format';
import { formatMoneyIn } from '../../../../../shared/format';
import { SentenceText } from './costsCabinetText';
import { hoverMarkBar, hoverTransitionHtml } from '../kit/chartHoverMath';
import { useHoverMarks } from '../kit/useHoverMarks';
import {
  gameIdOfPurchase,
  gamesById,
  otherCurrenciesNote,
  spendCurrencyOf,
  toDhPurchases,
} from './whatItCostsAdapter';

// D4 «TU CALENDARIO DE COMPRAS»: el gasto por mes del AÑO sumando todos los
// años (doce barras), con los dos meses de más gasto resaltados y el precio
// típico. Todo es digital en la biblioteca real: no hay reparto físico/digital.

const BAR_AREA_PX = 128;

export const D4PurchaseCalendar = ({
  insights,
}: {
  insights: StatsInsights;
}): React.JSX.Element => {
  const drilldown = useDrilldown();
  const { observe, inView } = useInView();
  const hover = useHoverMarks('x');
  // V19-M2-1: the calendar is in the chapter's currency, and says so.
  const currency = spendCurrencyOf(insights);
  const formatMoney = (amount: number): string => formatMoneyIn(amount, currency);
  const otherCurrencies = otherCurrenciesNote(insights);
  const { result, purchases, games } = useMemo(() => {
    const list = toDhPurchases(insights);
    return {
      result: purchaseCalendar(list, { currency: spendCurrencyOf(insights) }),
      purchases: new Map(list.map((purchase) => [purchase.id, purchase])),
      games: gamesById(insights),
    };
  }, [insights]);
  const max = Math.max(0, ...result.months.map((month) => month.amount));
  const peaks = new Set(result.peakMonths);
  const peakMonth = result.peakMonths[0] ? result.months[result.peakMonths[0] - 1] : null;
  const total = result.months.reduce((sum, month) => sum + month.amount, 0);
  // El hover común de Stats (kit/chartHover): la columna más cercana al puntero.
  const hoveredMonth = hover.index !== null ? result.months[hover.index] : null;
  const tip = hover.mark
    ? chartTipPosition(
        hover.mark.x + hover.mark.width / 2,
        hover.mark.y +
          hover.mark.height * (1 - (hoveredMonth && max > 0 ? hoveredMonth.amount / max : 0)),
        { left: 0, right: hover.box.width, top: 0, bottom: hover.box.height },
      )
    : { left: 0, top: 0 };

  const openDrilldown = (): void => {
    const items: DrilldownItem[] = [];
    for (const month of result.peakMonths) {
      for (const id of result.months[month - 1].purchaseIds) {
        const purchase = purchases.get(id);
        if (!purchase) continue;
        const gameId = gameIdOfPurchase(id);
        const game = games.get(gameId);
        items.push({
          key: id,
          gameId,
          title: game?.title ?? gameId,
          coverUrl: game?.coverUrl ?? null,
          value: formatMoney(purchase.amount),
          detail: `Bought ${formatDay(purchase.occurredAt)}`,
        });
      }
    }
    drilldown.open({
      title: 'Your purchase calendar',
      subtitle: `Purchases in ${result.peakMonths.map((month) => MONTH_NAMES[month - 1]).join(' and ')}, all years`,
      items,
    });
  };

  return (
    <InsightCard
      id="what-it-costs.purchase-calendar"
      title="Your purchase calendar"
      conclusion={<SentenceText sentence={result.sentence} plain={['first', 'second']} />}
      sample={{ n: result.n, unit: 'dated purchase', min: result.min }}
      insufficientText={result.sentence.text}
      howCalculated={{
        formula:
          'Spending per calendar month, adding up every year you have purchases in. Typical price = the median price of a purchase.',
        sample: `${formatNumber(result.n)} purchases dated to the month or day, across ${formatNumber(result.yearsCovered)} ${result.yearsCovered === 1 ? 'year' : 'years'}`,
        exclusions: [
          'In-game spending: the typical price is the price of a game',
          ...(result.undated > 0
            ? [
                `Purchases dated only to the year (${formatNumber(result.undated)}): they can't be placed in a month`,
              ]
            : []),
          ...(otherCurrencies ? [otherCurrencies] : []),
        ],
      }}
      onDrilldown={result.peakMonths.length > 0 ? openDrilldown : undefined}
      drilldownLabel="See the purchases"
    >
      <div>
        {/* Una línea FIJA: el mes de más gasto. Antes cambiaba al señalar
            («Inspecting …»); el mes señalado va ahora en la ficha flotante. */}
        <div className="mb-3 flex min-h-10 items-end justify-between gap-4 border-b border-line pb-2">
          {peakMonth && (
            <>
              <div>
                <span className="block text-micro font-semibold text-dust">Biggest month</span>
                <strong className="block text-small font-semibold text-bone">
                  {MONTH_NAMES[peakMonth.month - 1]}
                </strong>
              </div>
              <div className="text-right">
                <strong className="block font-display text-[20px] leading-none font-bold text-tube tabular-nums">
                  {formatMoney(peakMonth.amount)}
                </strong>
                <small className="mt-0.5 block text-micro text-dust tabular-nums">
                  {formatNumber(peakMonth.count)} {peakMonth.count === 1 ? 'purchase' : 'purchases'}
                </small>
              </div>
            </>
          )}
        </div>
        <div {...hover.bind} className="relative">
          <div
            ref={observe}
            data-inview={inView || undefined}
            className={cn(
              'relative flex items-stretch gap-1.5 border-b border-line-strong',
              chartGroup,
            )}
            style={{ height: BAR_AREA_PX }}
          >
            {result.months.map((month, index) => {
              const pct = max > 0 && month.amount > 0 ? Math.max(3, (month.amount / max) * 100) : 0;
              const isPeak = peaks.has(month.month);
              const isHovered = hover.index === index;
              return (
                <div
                  key={month.month}
                  data-hover-mark={index}
                  role="group"
                  tabIndex={month.amount > 0 ? 0 : -1}
                  aria-label={`${MONTH_NAMES[index]}, ${formatMoney(month.amount)}, ${month.count} purchases`}
                  onFocus={() => hover.focus(index)}
                  onBlur={hover.clear}
                  className={cn(
                    'relative flex h-full min-w-0 flex-1 flex-col justify-end rounded-t-sm outline-hidden',
                    'focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-phosphor',
                  )}
                >
                  {month.amount > 0 && (
                    <span
                      className={cn(
                        'mx-auto block w-[74%] max-w-9 rounded-t-[2px]',
                        hoverTransitionHtml,
                        isHovered
                          ? hoverMarkBar
                          : isPeak
                            ? 'bg-tube shadow-[0_0_14px_rgb(95_211_224/0.45)]'
                            : 'bg-tube/45',
                        hover.index !== null && !isHovered && hoverDim,
                        growY,
                      )}
                      style={{ height: `${pct}%`, animationDelay: `${index * 40}ms` }}
                    />
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex gap-1.5">
            {result.months.map((month, index) => (
              <span
                key={month.month}
                className={cn(
                  'min-w-0 flex-1 text-center text-micro',
                  hover.index === index
                    ? 'font-semibold text-phosphor'
                    : peaks.has(month.month)
                      ? 'font-semibold text-bone'
                      : 'text-dust',
                )}
              >
                {MONTH_SHORT[month.month - 1]}
              </span>
            ))}
          </div>
          {hoveredMonth && hover.mark && (
            <ChartTip {...tip}>
              <ChartTipBody
                title={`${MONTH_NAMES[hoveredMonth.month - 1]}, all years`}
                value={formatMoney(hoveredMonth.amount)}
                tone="tube"
                detail={
                  hoveredMonth.count > 0
                    ? `${formatNumber(hoveredMonth.count)} ${hoveredMonth.count === 1 ? 'purchase' : 'purchases'}${total > 0 ? ` · ${formatShare(hoveredMonth.amount / total)} of the year` : ''}`
                    : 'No purchases'
                }
              />
            </ChartTip>
          )}
        </div>
        {result.medianPrice !== null && (
          <p className="mt-3 text-small text-dust">
            Typical price{' '}
            <b className="font-semibold text-bone">{formatMoney(result.medianPrice)}</b> · over{' '}
            {formatNumber(result.yearsCovered)} {result.yearsCovered === 1 ? 'year' : 'years'} of
            purchases
          </p>
        )}
      </div>
    </InsightCard>
  );
};
