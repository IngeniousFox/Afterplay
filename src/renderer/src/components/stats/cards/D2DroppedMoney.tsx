import { useMemo } from 'react';
import { cn } from '@/lib/utils';
import {
  D2_MAX_HLTB_SHARE,
  D2_MAX_HOURS,
  moneyInBarelyPlayed,
} from '../../../../../shared/domain/insights/dh/money';
import type { StatsInsights } from '../../../../../shared/domain/statsInsights';
import { fmtMoney } from '../../../../../shared/domain/insights/dh/core';
import { Ticker } from '../../fx/Ticker';
import { InsightCard } from '../kit/InsightCard';
import { useDrilldown } from '../kit/drilldown';
import { formatHours, formatMoney, formatNumber, formatShare } from '../kit/format';
import { SentenceText } from './costsCabinetText';
import { gamesById, spendCurrencyOf, toDhPlaythroughs, toDhPurchases } from './whatItCostsAdapter';

// D2 «EL DINERO EN JUEGOS QUE DEJASTE»: lo gastado en juegos que abandonaste
// casi sin jugar (menos de 2 h o del 10 % de su HLTB). Informativo, sin
// reproche: la cifra, el €/h que salió y las portadas; al pulsar, los juegos.

const COVERS = 6;

export const D2DroppedMoney = ({ insights }: { insights: StatsInsights }): React.JSX.Element => {
  const drilldown = useDrilldown();
  const currency = spendCurrencyOf(insights);
  const { result, games } = useMemo(
    () => ({
      result: moneyInBarelyPlayed(toDhPurchases(insights), toDhPlaythroughs(insights), {
        currency: spendCurrencyOf(insights),
        now: new Date(insights.generatedAt),
      }),
      games: gamesById(insights),
    }),
    [insights],
  );

  const openDrilldown = (): void =>
    drilldown.open({
      title: 'Money in games you dropped',
      subtitle: `Dropped with under ${D2_MAX_HOURS} hours or ${formatShare(D2_MAX_HLTB_SHARE)} of HowLongToBeat`,
      items: result.games.map((game) => ({
        key: game.gameId,
        gameId: game.gameId,
        title: game.title,
        coverUrl: games.get(game.gameId)?.coverUrl ?? null,
        value: formatMoney(game.spend),
        detail:
          game.hltbMainHours !== null
            ? `Dropped after ${formatHours(game.hours)} of a ${formatHours(game.hltbMainHours)} game`
            : `Dropped after ${formatHours(game.hours)}`,
      })),
    });

  const covers = result.games.slice(0, COVERS);
  const extra = result.games.length - covers.length;

  return (
    <InsightCard
      id="what-it-costs.dropped-money"
      title="Money in games you dropped"
      conclusion={<SentenceText sentence={result.sentence} />}
      sample={{
        n: result.n,
        unit: 'finished or dropped game you paid for',
        unitPlural: 'finished or dropped games you paid for',
        min: result.min,
      }}
      insufficientText={result.sentence.text}
      howCalculated={{
        formula: `Spending on games whose playthroughs ended dropped (none finished) with under ${D2_MAX_HOURS} hours, or under ${formatShare(D2_MAX_HLTB_SHARE)} of their HowLongToBeat main story. Cost per hour = that spending ÷ the hours they got. States are reconstructed from your dated status changes.`,
        sample: `${formatNumber(result.n)} paid-for games you finished or dropped`,
        exclusions: [
          `Endless games (${formatNumber(result.endlessExcluded)}): they are never "dropped"`,
          'Games still in progress, resting or never started',
        ],
      }}
      onDrilldown={result.games.length > 0 ? openDrilldown : undefined}
    >
      {result.games.length > 0 && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <Ticker
              value={result.totalSpend}
              format={(value) => fmtMoney(value, currency)}
              className="font-display text-[56px] leading-none font-bold text-tube tabular-nums [text-shadow:0_0_18px_rgb(95_211_224/0.3)]"
            />
            <span className="text-body text-dust">
              in {formatNumber(result.count)} {result.count === 1 ? 'game' : 'games'}
              {result.meanPurchaseAgeYears !== null &&
                `, bought ${result.meanPurchaseAgeYears.toFixed(1)} years ago on average`}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {covers.map((game, index) => {
              const cover = games.get(game.gameId)?.coverUrl ?? null;
              return (
                <div
                  key={game.gameId}
                  title={`${game.title} · ${formatMoney(game.spend)}`}
                  className={cn(
                    'relative h-[72px] w-[51px] flex-none overflow-hidden rounded-sm border border-line bg-raised',
                    'animate-pop-in motion-reduce:animate-none',
                    'transition-[translate,border-color] duration-150 hover:-translate-y-0.5 hover:border-line-hover motion-reduce:transition-none',
                  )}
                  style={{ animationDelay: `${index * 50}ms` }}
                >
                  {cover ? (
                    <img
                      src={cover}
                      alt={game.title}
                      className="size-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <span className="flex size-full items-center justify-center p-1 text-center text-micro leading-tight break-words text-dust">
                      {game.title}
                    </span>
                  )}
                </div>
              );
            })}
            {extra > 0 && (
              <span className="text-small text-dust tabular-nums">+{formatNumber(extra)}</span>
            )}
          </div>
        </div>
      )}
    </InsightCard>
  );
};
