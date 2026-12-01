import { cn } from '@/lib/utils';
import { F4_MAX_HOURS, type F4Result } from '../../../../../shared/domain/insights/dh/library';
import { chartGroup, growY, useInView } from '../../fx/chart';
import { CoverStrip, InsightCard, formatShare, plural, useDrilldown } from '../kit';
import { ChartTip, ChartTipBody } from '../kit/chartHover';
import { chartTipPosition, hoverDim } from '../kit/chartHoverMath';
import { hoverMarkBar, hoverTransitionHtml } from '../kit/chartHoverMath';
import { useHoverMarks } from '../kit/useHoverMarks';
import { sentenceParts } from './whatsNextAdapter';

// F4 · WHAT YOU BOUGHT AND IS STILL WAITING. Los juegos comprados que no has
// empezado (o apenas, menos de 1 h) y cuánto llevan esperando desde la
// compra. La fecha de alta es la de la importación, así que manda la fecha de
// la compra (`spend_events`). Posibilidad, no reproche: son juegos que ya
// tienes listos.
//
// Titular corto con lo que lleva esperando el más antiguo, y las portadas de
// los que más esperan, cada una con su tiempo.

const BAR_AREA_PX = 96;
/** Portadas de los que más esperan. */
const OLDEST_COVERS = 5;

const yearsLabel = (days: number): string => {
  const years = days / 365.25;
  if (years < 1) return `${Math.max(1, Math.round(days / 30.44))} mo`;
  return `${years.toFixed(1)} yr`;
};

export const F4StillWaiting = ({
  result,
  covers,
}: {
  /** `waitingPurchases` (dh/library.ts). */
  result: F4Result;
  covers: ReadonlyMap<string, string | null>;
}): React.JSX.Element => {
  const drilldown = useDrilldown();
  const { observe, inView } = useInView();
  const hover = useHoverMarks('x');
  const max = Math.max(1, ...result.buckets.map((bucket) => bucket.count));
  const peak = result.buckets.reduce(
    (best, bucket, index) => (bucket.count > result.buckets[best].count ? index : best),
    0,
  );
  const hoveredBucket = hover.index !== null ? result.buckets[hover.index] : null;
  const byId = new Map(result.games.map((game) => [game.gameId, game]));

  const openBucket = (index: number | null): void => {
    const ids = index === null ? result.gameIds : result.buckets[index].gameIds;
    drilldown.open({
      title: index === null ? 'Bought and still waiting' : `Waiting ${result.buckets[index].label}`,
      subtitle: 'Time since the first purchase, for games with under 1 h played',
      items: ids.flatMap((id) => {
        const game = byId.get(id);
        return game
          ? [
              {
                key: id,
                gameId: id,
                title: game.title,
                coverUrl: covers.get(id) ?? null,
                value: yearsLabel(game.waitingDays),
                detail: game.hours > 0 ? 'Barely touched' : 'Not started',
              },
            ]
          : [];
      }),
    });
  };

  return (
    <InsightCard
      id="whats-next.still-waiting"
      title="What you bought and is still waiting"
      // Al lado de «Everything waiting», que es más alta: el cuerpo, centrado.
      bodyAlign="center"
      headline={
        result.oldest ? (
          <>
            <b>{(result.oldest.waitingDays / 365.25).toFixed(1)} years</b> on the shelf
          </>
        ) : undefined
      }
      conclusion={sentenceParts(result.sentence, ['verb']).map((part, index) =>
        part.strong ? <b key={index}>{part.text}</b> : <span key={index}>{part.text}</span>,
      )}
      empty={result.enough && result.games.length === 0}
      insufficientText={
        result.enough && result.games.length === 0
          ? 'Everything you bought has been played.'
          : undefined
      }
      sample={{
        n: result.n,
        unit: 'game with a purchase',
        unitPlural: 'games with a purchase',
        min: result.min,
      }}
      howCalculated={{
        formula: (
          <>
            Games you bought that you haven&apos;t finished or dropped and have played for less than{' '}
            {F4_MAX_HOURS}h in total, grouped by the time since their first purchase.
          </>
        ),
        sample: `${plural(result.n, 'game')} with a purchase; ${plural(result.games.length, 'game')} still waiting.`,
        exclusions: [
          'Games you got without buying them (gifts, free to play).',
          ...(result.undated > 0
            ? [`${plural(result.undated, 'purchase')} dated only to the month or year.`]
            : []),
          'The date a game was added is not used: for an imported library it is the import day.',
        ],
      }}
      onDrilldown={() => openBucket(null)}
    >
      <div className="flex flex-col gap-3">
        <CoverStrip
          size="md"
          max={OLDEST_COVERS}
          className="gap-x-3"
          items={result.games.slice(0, OLDEST_COVERS).map((game) => ({
            gameId: game.gameId,
            title: game.title,
            coverUrl: covers.get(game.gameId) ?? null,
            caption: yearsLabel(game.waitingDays),
          }))}
        />
        {/* El hover común de Stats: la columna más cercana al puntero, con su
            ficha; las barras siguen siendo botones que abren su desglose. */}
        <div {...hover.bind} className="relative flex flex-col gap-3">
          <div
            ref={observe}
            data-inview={inView || undefined}
            className={cn(
              'grid grid-cols-5 items-end gap-2 border-b border-line-strong',
              chartGroup,
            )}
            style={{ height: BAR_AREA_PX }}
          >
            {result.buckets.map((bucket, index) => {
              const isHovered = hover.index === index;
              const dimmed = hover.index !== null && !isHovered;
              return (
                <button
                  key={bucket.label}
                  type="button"
                  data-hover-mark={index}
                  aria-label={`${bucket.label}: ${plural(bucket.count, 'game')}`}
                  onFocus={() => hover.focus(index)}
                  onBlur={hover.clear}
                  onClick={() => bucket.count > 0 && openBucket(index)}
                  className="flex h-full flex-col items-center justify-end gap-1 rounded-sm outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-phosphor"
                >
                  <span
                    className={cn(
                      'text-small font-semibold tabular-nums',
                      hoverTransitionHtml,
                      isHovered || (hover.index === null && index === peak)
                        ? 'text-bone'
                        : 'text-dust',
                      dimmed && hoverDim,
                    )}
                  >
                    {bucket.count}
                  </span>
                  <span
                    className={cn(
                      'w-full max-w-12 rounded-t-[2px]',
                      hoverTransitionHtml,
                      growY,
                      isHovered
                        ? hoverMarkBar
                        : index === result.buckets.length - 1
                          ? 'bg-phosphor'
                          : 'bg-tube',
                      isHovered || (hover.index === null && index === peak)
                        ? 'opacity-100'
                        : dimmed
                          ? hoverDim
                          : 'opacity-55',
                    )}
                    style={{
                      height: `${bucket.count > 0 ? Math.max(4, (bucket.count / max) * (BAR_AREA_PX - 28)) : 0}px`,
                      animationDelay: `${index * 50}ms`,
                    }}
                  />
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-5 gap-2 text-center text-small text-dust" aria-hidden>
            {result.buckets.map((bucket, index) => (
              <span
                key={bucket.label}
                className={cn(hover.index === index && 'font-semibold text-phosphor')}
              >
                {bucket.label}
              </span>
            ))}
          </div>
          {hoveredBucket && hover.mark && (
            <ChartTip
              {...chartTipPosition(
                hover.mark.x + hover.mark.width / 2,
                hover.mark.y + hover.mark.height / 2,
                { left: 0, right: hover.box.width, top: 0, bottom: hover.box.height },
              )}
            >
              <ChartTipBody
                title={`Waiting ${hoveredBucket.label}`}
                value={hoveredBucket.count}
                unit={hoveredBucket.count === 1 ? ' game' : ' games'}
                detail={
                  result.games.length > 0
                    ? `${formatShare(hoveredBucket.count / result.games.length)} of what is still waiting`
                    : undefined
                }
              />
            </ChartTip>
          )}
        </div>
        {result.overFourYearsShare !== null && result.overFourYearsShare > 0 && (
          <p className="text-small text-dust">
            {formatShare(result.overFourYearsShare)} of them have waited more than four years.
          </p>
        )}
      </div>
    </InsightCard>
  );
};
