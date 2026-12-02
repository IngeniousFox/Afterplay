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
import { GameCover } from '../../GameCover';
import { ChartTip, ChartTipBody } from '../kit/chartHover';
import { chartTipPosition } from '../kit/chartHoverMath';
import { InsightCard } from '../kit/InsightCard';
import { useDrilldown } from '../kit/drilldown';
import { formatHours, formatNumber, formatShare } from '../kit/format';
import { SentenceText } from './costsCabinetText';
import { hoverTransitionHtml } from '../kit/chartHoverMath';
import { useHoverMarks } from '../kit/useHoverMarks';
import {
  gamesById,
  otherCurrenciesNote,
  spendCurrencyOf,
  toDhPlaythroughs,
  toDhPurchases,
} from './whatItCostsAdapter';

// D2 «EL DINERO EN JUEGOS QUE DEJASTE»: lo gastado en juegos que abandonaste
// casi sin jugar (menos de 2 h o del 10 % de su HLTB). Informativo, sin
// reproche: la cifra, el €/h que salió y las portadas; al pulsar, los juegos.
//
// Sin caja (variant 'bare'): un mosaico de las portadas apagadas, de lado a
// lado, con la cifra encima. Las portadas van por GameCover (el cargador con
// caché local; la URL en crudo no se pinta): el kit no tiene un tamaño que
// rellene una rejilla, así que el mosaico pone su propio tamaño.

/** Portadas del mosaico; el resto se resume en «+N». */
const COVERS = 24;

export const D2DroppedMoney = ({ insights }: { insights: StatsInsights }): React.JSX.Element => {
  const drilldown = useDrilldown();
  const currency = spendCurrencyOf(insights);
  // V19-M2-1: in the chapter's currency, never written as euros when it is not.
  const formatMoney = (amount: number): string => fmtMoney(amount, currency);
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
  const hover = useHoverMarks('xy', 70);
  const hovered = hover.index !== null ? covers[hover.index] : null;
  const extra = result.games.length - covers.length;
  const showMosaic = result.games.length > 0;
  // Columnas del mosaico: hasta doce, y cada portada como mucho de 120 px de
  // ancho, para que pocas portadas no se estiren a lo ancho de la página.
  const tiles = covers.length + (extra > 0 ? 1 : 0);
  const columns = Math.min(Math.max(tiles, 6), 12);

  return (
    <InsightCard
      id="what-it-costs.dropped-money"
      variant="bare"
      title="Money in games you dropped"
      // Con juegos, la frase va encima del mosaico (mismas cifras); sin ellos,
      // queda la frase de siempre.
      conclusion={showMosaic ? undefined : <SentenceText sentence={result.sentence} />}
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
          ...(otherCurrenciesNote(insights) ? [otherCurrenciesNote(insights) as string] : []),
        ],
      }}
      onDrilldown={showMosaic ? openDrilldown : undefined}
    >
      {showMosaic && (
        // El hover común de Stats: la portada más cercana al puntero se
        // enciende y su ficha dice qué juego es y cuánto costó.
        <div {...hover.bind} className="relative isolate min-h-[190px] rounded-md">
          <div className="overflow-hidden rounded-md">
            <div
              aria-hidden
              className="grid gap-1.5"
              style={{
                gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                maxWidth: columns * 120,
              }}
            >
              {covers.map((game, index) => (
                <div
                  key={game.gameId}
                  data-hover-mark={index}
                  className={cn(
                    'aspect-[2/3] overflow-hidden rounded-sm border bg-raised',
                    hoverTransitionHtml,
                    hover.index === index
                      ? 'border-phosphor opacity-100 shadow-glow-bar'
                      : 'border-line opacity-[0.17] grayscale-[0.5]',
                  )}
                >
                  <GameCover
                    url={games.get(game.gameId)?.coverUrl ?? null}
                    className="h-full w-full"
                    iconSize={16}
                  />
                </div>
              ))}
              {extra > 0 && (
                <span className="flex aspect-[2/3] items-center justify-center rounded-sm border border-dashed border-line text-body text-dust tabular-nums opacity-[0.17]">
                  +{formatNumber(extra)}
                </span>
              )}
            </div>
          </div>
          <div
            className={cn(
              'pointer-events-none absolute inset-0 flex flex-col justify-center gap-2 px-6 py-5',
              hoverTransitionHtml,
              hovered && 'opacity-25',
            )}
          >
            <Ticker
              value={result.totalSpend}
              format={(value) => fmtMoney(value, currency)}
              className="font-display text-[80px] leading-[0.9] font-bold text-bone tabular-nums"
            />
            <p className="afterplay-insight-conclusion max-w-[56ch] text-lead text-bone [&_b]:font-semibold [&_b]:text-phosphor">
              went on <b>{formatNumber(result.count)}</b> {result.count === 1 ? 'game' : 'games'}{' '}
              you dropped {result.costPerHour === null ? 'without playing' : 'early'}
              {result.costPerHour !== null && (
                <>
                  , at <b>{formatMoney(result.costPerHour)}</b> an hour
                </>
              )}
              .
            </p>
            {result.meanPurchaseAgeYears !== null && (
              <p className="text-body text-bone/80">
                Bought {result.meanPurchaseAgeYears.toFixed(1)} years ago on average.
              </p>
            )}
          </div>
          {hovered && hover.mark && (
            <ChartTip
              {...chartTipPosition(
                hover.mark.x + hover.mark.width / 2,
                hover.mark.y + hover.mark.height / 2,
                { left: 0, right: hover.box.width, top: 0, bottom: hover.box.height },
                undefined,
                hover.mark.width / 2 + 6,
              )}
            >
              <ChartTipBody
                cover={{
                  title: hovered.title,
                  coverUrl: games.get(hovered.gameId)?.coverUrl ?? null,
                }}
                title={hovered.title}
                value={formatMoney(hovered.spend)}
                detail={
                  hovered.hltbMainHours !== null
                    ? `Dropped after ${formatHours(hovered.hours)} of ${formatHours(hovered.hltbMainHours)}`
                    : `Dropped after ${formatHours(hovered.hours)}`
                }
              />
            </ChartTip>
          )}
        </div>
      )}
    </InsightCard>
  );
};
