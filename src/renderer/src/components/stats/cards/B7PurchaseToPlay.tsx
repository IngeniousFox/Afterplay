import { useMemo } from 'react';
import { cn } from '@/lib/utils';
import {
  B7_WITHIN_DAYS,
  purchaseToPlay,
  type PurchaseItem,
} from '../../../../../shared/domain/insights';
import type { StatsInsights } from '../../../../../shared/domain/statsInsights';
import { chartGroup, growY, useInView } from '../../fx/chart';
import { Ticker } from '../../fx/Ticker';
import { ChartTip, ChartTipBody } from '../kit/chartHover';
import { chartTipPosition, hoverDim } from '../kit/chartHoverMath';
import { InsightCard } from '../kit/InsightCard';
import { useDrilldown } from '../kit/drilldown';
import { formatDay, formatNumber, formatShare } from '../kit/format';
import { hoverMarkBar, hoverTransitionHtml } from '../kit/chartHoverMath';
import { useHoverMarks } from '../kit/useHoverMarks';
import { gamesById, toFirstPlaySessions, toPurchasePlaythroughs } from './whatItCostsAdapter';

// B7 «DEL CARRITO A LA PARTIDA»: cuánto tardas en jugar lo que compras. Una
// cifra grande (la mediana de días) y el histograma por tramos. La primera
// partida es la primera sesión medida o el primer «started» fechado al día
// (reconstruido): las dos fuentes se dicen en «How it's calculated».
//
// Va sin caja (variant 'bare'): es una cifra suelta sobre el fondo, con su
// línea debajo y el histograma pequeño como apoyo.

const BAR_AREA_PX = 76;

/** «Within a week» → «Played within a week of buying»; «1–4 weeks» → «Played 1–4 weeks after buying». */
const binTitle = (label: string): string =>
  label.startsWith('Within')
    ? `Played ${label.toLowerCase()} of buying`
    : `Played ${label.charAt(0).toLowerCase()}${label.slice(1)} after buying`;

const daysLabel = (days: number): string => `${formatNumber(days)} ${days === 1 ? 'day' : 'days'}`;

export const B7PurchaseToPlay = ({ insights }: { insights: StatsInsights }): React.JSX.Element => {
  const drilldown = useDrilldown();
  const { observe, inView } = useInView();
  const { result, games } = useMemo(
    () => ({
      // «Ahora» = cuándo se generó el DTO: la cifra no cambia entre renders.
      result: purchaseToPlay(
        toPurchasePlaythroughs(insights),
        toFirstPlaySessions(insights),
        insights.generatedAt,
      ),
      games: gamesById(insights),
    }),
    [insights],
  );
  const { sample, medianDays, withinShare, bins, played, playedBefore, notYet } = result;
  const max = Math.max(0, ...bins.map((bin) => bin.count));
  const peak = bins.findIndex((bin) => bin.count === max);
  const hover = useHoverMarks('x');
  const hoveredBin = hover.index !== null ? bins[hover.index] : null;
  const playedTotal = bins.reduce((sum, bin) => sum + bin.count, 0);

  const item = (
    entry: PurchaseItem,
    detail: string,
  ): Parameters<typeof drilldown.open>[0]['items'][number] => ({
    key: entry.gameId,
    gameId: entry.gameId,
    title: entry.title,
    coverUrl: games.get(entry.gameId)?.coverUrl ?? null,
    value: daysLabel(entry.days),
    detail,
  });

  const openDrilldown = (): void =>
    drilldown.open({
      title: 'From cart to play',
      subtitle: 'Days from the first purchase of each game to its first play',
      items: [
        ...[...played]
          .sort((a, b) => a.days - b.days || a.title.localeCompare(b.title))
          .map((entry) => item(entry, `Bought ${formatDay(entry.purchasedAt)}`)),
        ...[...notYet]
          .sort((a, b) => b.days - a.days || a.title.localeCompare(b.title))
          .map((entry) => item(entry, `Not played yet · bought ${formatDay(entry.purchasedAt)}`)),
      ],
    });

  const ready = sample.enough && medianDays !== null && withinShare !== null;

  return (
    <InsightCard
      id="what-it-costs.purchase-to-play"
      title="From cart to play"
      variant="bare"
      sample={{
        n: sample.n,
        unit: 'purchase you have played',
        unitPlural: 'purchases you have played',
        min: sample.min,
      }}
      empty={!ready}
      howCalculated={{
        formula: `For each game, days from its first purchase to its first play: the first measured session or, before tracking, the first "started" dated to the day (reconstructed). Within ${B7_WITHIN_DAYS} days = played within ${B7_WITHIN_DAYS} days ÷ (played + unplayed games bought ${B7_WITHIN_DAYS}+ days ago).`,
        exclusions: [
          `Played before buying (${formatNumber(playedBefore.length)}): left out of the median`,
          `Not played yet (${formatNumber(notYet.length)}): count against the ${B7_WITHIN_DAYS}-day share once ${B7_WITHIN_DAYS} days old`,
          '"Started" dates with only a month or year, and in-game spending',
        ],
      }}
      onDrilldown={openDrilldown}
    >
      {ready && (
        <div className="flex flex-col gap-4">
          <div>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <Ticker
                value={Math.round(medianDays)}
                className="font-display text-[88px] leading-[0.85] font-bold text-phosphor tabular-nums [text-shadow:0_0_18px_rgb(255_179_71/0.35)]"
              />
              <span className="font-display text-[30px] leading-none font-bold text-bone">
                {Math.round(medianDays) === 1 ? 'day' : 'days'}
              </span>
            </div>
            <p className="mt-2 text-body text-dust">median from purchase to first play</p>
            <p className="afterplay-insight-conclusion mt-3 max-w-[48ch] text-lead text-bone [&_b]:font-semibold [&_b]:text-phosphor">
              <b>{formatShare(withinShare)}</b> of what you buy gets played within {B7_WITHIN_DAYS}{' '}
              days.
            </p>
          </div>
          {/* El hover común de Stats: la columna más cercana al puntero. */}
          <div {...hover.bind} className="relative">
            <div
              ref={observe}
              data-inview={inView || undefined}
              className={cn(
                'relative flex items-stretch gap-2 border-b border-line-strong',
                chartGroup,
              )}
              style={{ height: BAR_AREA_PX }}
              role="img"
              aria-label={bins.map((bin) => `${bin.label}: ${bin.count}`).join(', ')}
            >
              {bins.map((bin, index) => {
                // Hasta el 80 %: encima va la cifra.
                const pct = max > 0 && bin.count > 0 ? Math.max(4, (bin.count / max) * 80) : 0;
                const isHovered = hover.index === index;
                const dimmed = hover.index !== null && !isHovered;
                return (
                  <div
                    key={bin.label}
                    data-hover-mark={index}
                    className="relative flex h-full min-w-0 flex-1 flex-col justify-end"
                  >
                    {bin.count > 0 && (
                      <span
                        className={cn(
                          'mb-1 text-center text-micro font-semibold tabular-nums',
                          hoverTransitionHtml,
                          isHovered || index === peak ? 'text-bone' : 'text-dust',
                          dimmed && hoverDim,
                        )}
                      >
                        {formatNumber(bin.count)}
                      </span>
                    )}
                    {bin.count > 0 && (
                      <span
                        className={cn(
                          'mx-auto block w-[78%] max-w-14 rounded-t-[2px]',
                          hoverTransitionHtml,
                          isHovered
                            ? hoverMarkBar
                            : index === peak
                              ? 'bg-phosphor shadow-[0_0_14px_rgb(255_179_71/0.45)]'
                              : 'bg-phosphor/45',
                          dimmed && hoverDim,
                          growY,
                        )}
                        style={{ height: `${pct}%`, animationDelay: `${index * 50}ms` }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex gap-2">
              {bins.map((bin, index) => (
                <span
                  key={bin.label}
                  className={cn(
                    'min-w-0 flex-1 text-center text-micro break-words',
                    hover.index === index
                      ? 'font-semibold text-phosphor'
                      : index === peak
                        ? 'font-semibold text-bone'
                        : 'text-dust',
                  )}
                >
                  {bin.label}
                </span>
              ))}
            </div>
            {hoveredBin && hover.mark && (
              <ChartTip
                {...chartTipPosition(
                  hover.mark.x + hover.mark.width / 2,
                  hover.mark.y + hover.mark.height / 2,
                  { left: 0, right: hover.box.width, top: 0, bottom: hover.box.height },
                )}
              >
                <ChartTipBody
                  title={binTitle(hoveredBin.label)}
                  value={formatNumber(hoveredBin.count)}
                  unit={hoveredBin.count === 1 ? ' game' : ' games'}
                  detail={
                    playedTotal > 0
                      ? `${formatShare(hoveredBin.count / playedTotal)} of the games you played`
                      : undefined
                  }
                />
              </ChartTip>
            )}
          </div>
          {(notYet.length > 0 || playedBefore.length > 0) && (
            <p className="text-small text-dust">
              {notYet.length > 0 && <>{formatNumber(notYet.length)} still waiting to be played. </>}
              {playedBefore.length > 0 && (
                <>
                  {formatNumber(playedBefore.length)} played before you bought{' '}
                  {playedBefore.length === 1 ? 'it' : 'them'}.
                </>
              )}
            </p>
          )}
        </div>
      )}
    </InsightCard>
  );
};
