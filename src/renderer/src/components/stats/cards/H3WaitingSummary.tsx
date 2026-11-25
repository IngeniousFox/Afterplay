import { cn } from '@/lib/utils';
import type { GameListItem } from '../../../../../shared/types';
import { PACE_WINDOW_DAYS } from '../../../../../shared/domain/sessionStats';
import { chartGroup, growX, useInView } from '../../fx/chart';
import {
  CoverThumb,
  InsightCard,
  formatHours,
  formatWholeHours,
  plural,
  useDrilldown,
} from '../kit';
import { ChartTip, ChartTipBody } from '../kit/chartHover';
import { CHART_TIP_WIDTH, hoverDim } from '../kit/chartHoverMath';
import { formatShare } from '../kit/format';
import { hoverTransitionHtml, tipBeside } from '../kit/chartHoverMath';
import { useHoverMarks } from '../kit/useHoverMarks';
import { humanizeWeeks, type WaitingSummary } from './whatsNextAdapter';

// LO QUE ESPERA: la previsión de «Backlog debt» resumida junto al simulador
// H3, que es quien la absorbe. Se queda lo que H3 no dice: cuánto suma TODO
// lo que espera (lo que tienes sin tocar + el Plan) y cuánto tardarías a tu
// ritmo reciente. Sin horizonte ni «deuda»: es lo que te queda por disfrutar.
//
// Contrato de e2e (stats-tv, stats-desktop, stats-debt-age): la clase
// `afterplay-debt-card`, `[data-debt-hours]` y `[data-debt-source] [data-debt-count]`.

/** Tres ritmos de referencia para leer el total como tiempo. */
const OTHER_PACES = [5, 10, 20] as const;
/** Los más largos de lo que espera: los que más pesan en el total. */
const BIGGEST = 3;

const SOURCES = [
  { key: 'unplayed', label: 'Never touched', dot: 'bg-tube' },
  { key: 'planned', label: 'Plan to play', dot: 'bg-phosphor' },
] as const;

export const H3WaitingSummary = ({
  summary,
  recentPerWeek,
}: {
  summary: WaitingSummary;
  recentPerWeek: number | null;
}): React.JSX.Element => {
  const drilldown = useDrilldown();
  const { observe, inView } = useInView();
  const hover = useHoverMarks('x');
  const hoveredSource = hover.index !== null ? SOURCES[hover.index] : null;
  const weeks =
    recentPerWeek !== null && summary.totalHours > 0 ? summary.totalHours / recentPerWeek : null;
  const total = Math.round(summary.totalHours).toLocaleString('en-US');
  const counts = { unplayed: summary.unplayed.length, planned: summary.planned.length };
  const hours = { unplayed: summary.unplayedHours, planned: summary.plannedHours };
  const pending: GameListItem[] = [...summary.unplayed, ...summary.planned];
  const biggest = pending
    .filter((game) => (game.hltbMain ?? 0) > 0)
    .sort((a, b) => (b.hltbMain ?? 0) - (a.hltbMain ?? 0) || a.title.localeCompare(b.title))
    .slice(0, BIGGEST);
  // El ritmo de referencia más cercano al tuyo, resaltado.
  const nearest =
    recentPerWeek === null
      ? null
      : OTHER_PACES.reduce((best, pace) =>
          Math.abs(pace - recentPerWeek) < Math.abs(best - recentPerWeek) ? pace : best,
        );

  return (
    <InsightCard
      id="whats-next.waiting"
      title="Everything waiting"
      className="afterplay-debt-card"
      conclusion={
        weeks !== null ? (
          <>
            <b>{total}h</b> of games are waiting for you: about <b>{humanizeWeeks(weeks)}</b> at
            your recent pace.
          </>
        ) : (
          <>
            <b>{total}h</b> of games are waiting for you, between what you own and what you want to
            play.
          </>
        )
      }
      sample={{
        n: summary.pendingCount,
        unit: 'game waiting',
        unitPlural: 'games waiting',
        min: 1,
      }}
      // Juegos esperando pero ninguno con tiempo de HLTB: «0h» no es una cifra.
      empty={summary.pendingCount > 0 && summary.totalHours <= 0}
      insufficientText={
        summary.pendingCount > 0
          ? `${plural(summary.pendingCount, 'game')} waiting, none with a HowLongToBeat time yet.`
          : 'Nothing waiting for you.'
      }
      howCalculated={{
        formula: (
          <>
            HowLongToBeat main story of every game you own and haven&apos;t touched, plus everything
            in your Plan. The time is that total divided by your recent pace (up to the last{' '}
            {PACE_WINDOW_DAYS} days, or since tracking began).
          </>
        ),
        sample: `${summary.estimatedCount} of ${summary.pendingCount} games have an HLTB time.`,
        exclusions: [
          'Games you have started, finished or dropped.',
          'Endless games.',
          ...(summary.withoutEstimate > 0
            ? [`${plural(summary.withoutEstimate, 'game')} without an HLTB time: never filled in.`]
            : []),
        ],
      }}
      onDrilldown={() =>
        drilldown.open({
          title: 'Everything waiting',
          subtitle: 'Never touched and Plan to play, in HowLongToBeat hours',
          items: [...pending]
            .sort((a, b) => (b.hltbMain ?? -1) - (a.hltbMain ?? -1))
            .map((game) => ({
              key: game.id,
              gameId: game.id,
              title: game.title,
              coverUrl: game.coverUrl,
              value: game.hltbMain !== null ? formatWholeHours(game.hltbMain) : 'No HLTB time',
              detail: summary.planned.includes(game) ? 'Plan to play' : 'Never touched',
            })),
        })
      }
    >
      <div className="flex flex-col gap-4">
        <div className="afterplay-debt-total flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <strong
            className="font-display text-[clamp(44px,4.4vw,60px)] leading-none font-bold text-bone tabular-nums"
            data-debt-hours
          >
            {total}
          </strong>
          <span className="font-display text-[24px] leading-none font-bold text-dust">h</span>
          <span className="afterplay-debt-human basis-full text-small text-dust">
            {recentPerWeek !== null
              ? `At ${formatHours(recentPerWeek)} a week, your recent measured pace`
              : 'Play for a week with Afterplay running and this turns into a time'}
          </span>
        </div>
        {/* La barra de reparto con el hover común de Stats: la franja que la
            rodea (más alta que la barra) señala el tramo más cercano, y la
            ficha sale debajo, sobre las dos cifras. */}
        <div {...hover.bind} className="relative -my-2 py-2" aria-hidden>
          <div
            ref={observe}
            data-inview={inView || undefined}
            className={cn(
              'afterplay-debt-composition flex h-2 gap-0.5 overflow-hidden rounded-[2px] bg-inset',
              chartGroup,
            )}
          >
            {SOURCES.map((source, index) => (
              <span
                key={source.key}
                data-hover-mark={hours[source.key] > 0 ? index : undefined}
                className={cn(
                  'h-full min-w-0',
                  growX,
                  hoverTransitionHtml,
                  source.dot,
                  hover.index === index && 'shadow-glow-bar',
                  hover.index !== null && hover.index !== index && hoverDim,
                )}
                style={{
                  width: `${summary.totalHours > 0 ? (hours[source.key] / summary.totalHours) * 100 : 0}%`,
                }}
              />
            ))}
          </div>
          {hoveredSource && hover.mark && (
            <ChartTip
              {...tipBeside(hover.mark, hover.mark.x + hover.mark.width / 2, {
                width: hover.box.width,
                top: 0,
                bottom: Infinity,
              })}
              width={Math.min(CHART_TIP_WIDTH, hover.box.width)}
            >
              <ChartTipBody
                title={hoveredSource.label}
                value={formatWholeHours(hours[hoveredSource.key])}
                tone={hoveredSource.key === 'planned' ? 'phosphor' : 'tube'}
                detail={`${formatShare(summary.totalHours > 0 ? hours[hoveredSource.key] / summary.totalHours : 0)} of the total · ${plural(counts[hoveredSource.key], 'game')}`}
              />
            </ChartTip>
          )}
        </div>
        <div className="grid grid-cols-2 gap-4">
          {SOURCES.map((source) => (
            <div
              key={source.key}
              className="afterplay-debt-source relative grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 border-t border-line pt-2 pl-4"
              data-debt-source={source.label}
            >
              <i className={cn('absolute top-3.5 left-0 size-2 rounded-full', source.dot)} />
              <span className="min-w-0">
                <span className="block text-body font-semibold text-bone">{source.label}</span>
                <small className="block text-small text-dust">
                  {formatWholeHours(hours[source.key])} estimated
                </small>
              </span>
              <strong
                className="font-display text-[32px] leading-none font-bold text-bone tabular-nums"
                data-debt-count
              >
                {counts[source.key]}
              </strong>
            </div>
          ))}
        </div>
        {summary.withoutEstimate > 0 && (
          <p className="afterplay-debt-coverage text-small text-dust">
            {summary.estimatedCount} of {summary.pendingCount} games have an HLTB time; the other{' '}
            {plural(summary.withoutEstimate, 'game')} stay out of the total.
          </p>
        )}
        {summary.totalHours > 0 && (
          <div className="afterplay-debt-paces flex flex-col gap-1.5">
            <span className="text-small font-semibold text-bone">At other paces</span>
            <ul className="grid grid-cols-3 gap-2">
              {OTHER_PACES.map((pace) => (
                <li
                  key={pace}
                  className={cn(
                    'flex min-w-0 flex-col gap-0.5 rounded-sm border px-3 py-2',
                    nearest === pace ? 'border-phosphor/50 bg-phosphor-tint' : 'border-line',
                  )}
                >
                  <span className="text-small text-dust tabular-nums">{pace}h a week</span>
                  <span className="text-body font-semibold text-bone">
                    {humanizeWeeks(summary.totalHours / pace)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {biggest.length > 1 && (
          <section aria-label="The biggest ones waiting" className="flex flex-col gap-1">
            <span className="text-small font-semibold text-bone">The biggest ones waiting</span>
            <ul className="flex flex-col divide-y divide-line">
              {biggest.map((game) => (
                <li key={game.id} className="flex min-w-0 items-center gap-3 py-1.5">
                  <CoverThumb item={game} size="xs" />
                  <span className="min-w-0 flex-1 text-small break-words text-bone">
                    {game.title}
                  </span>
                  <span className="flex-none text-micro text-dust tabular-nums">
                    {formatWholeHours(game.hltbMain ?? 0)} ·{' '}
                    {summary.planned.includes(game) ? 'Plan to play' : 'Never touched'}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </InsightCard>
  );
};
