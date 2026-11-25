import { useMemo } from 'react';
import { cn } from '@/lib/utils';
import {
  achievementTiming,
  E1_MIN_UNLOCKS,
  E1_SESSION_GRACE_MIN,
  type DhBucket,
  type E1Histogram,
} from '../../../../../shared/domain/insights/dh/achievements';
import type { StatsInsights } from '../../../../../shared/domain/statsInsights';
import { useAllSessions } from './useAllSessions';
import { chartGroup, growY, useInView } from '../../fx/chart';
import { ChartTip, ChartTipBody } from '../kit/chartHover';
import { chartTipPosition, hoverDim } from '../kit/chartHoverMath';
import { InsightCard } from '../kit/InsightCard';
import { useDrilldown, type DrilldownItem } from '../kit/drilldown';
import { formatMonthYear, formatNumber, formatShare } from '../kit/format';
import { SentenceText } from './costsCabinetText';
import { hoverMarkBar, hoverTransitionHtml } from '../kit/chartHoverMath';
import { useHoverMarks } from '../kit/useHoverMarks';
import {
  firstMeasuredAtOf,
  gameIdOfAchievement,
  toDhAchievements,
  toDhSessions,
  type CabinetSessionInput,
} from './cabinetAdapter';
import { toDhPlaythroughs } from './whatItCostsAdapter';

// E1 «CUÁNDO CAEN TUS LOGROS»: dos histogramas. En la sesión (minuto del
// desbloqueo dentro de su sesión medida: solo desde que la app mide) y en la
// vida del juego (% del recorrido: horas medidas si el juego es 100 % medido;
// si no, días entre el inicio y el final fechados al día, reconstruido). Solo
// logros con fecha fiable. Cada histograma sale si llega al mínimo; el otro
// queda en una línea.

const BAR_AREA_PX = 96;

const Histogram = ({
  title,
  tipSuffix,
  histogram,
  tone,
}: {
  title: string;
  /** Lo que sigue al tramo en la ficha («into the session»). */
  tipSuffix: string;
  histogram: E1Histogram;
  tone: 'phosphor' | 'tube';
}): React.JSX.Element => {
  const { observe, inView } = useInView();
  const max = Math.max(0, ...histogram.buckets.map((bucket) => bucket.count));
  const peak = histogram.buckets.findIndex((bucket) => bucket.count === max);
  // El hover común de Stats: la columna más cercana al puntero.
  const hover = useHoverMarks('x');
  const hovered = hover.index !== null ? histogram.buckets[hover.index] : null;
  return (
    <div className="min-w-0">
      <h4 className="text-small font-semibold text-dust">{title}</h4>
      <div {...hover.bind} className="relative mt-3">
        <div
          ref={observe}
          data-inview={inView || undefined}
          className={cn(
            'relative flex items-stretch gap-2 border-b border-line-strong',
            chartGroup,
          )}
          style={{ height: BAR_AREA_PX }}
          role="img"
          aria-label={`${title}: ${histogram.buckets.map((bucket) => `${bucket.label} ${bucket.count}`).join(', ')}`}
        >
          {histogram.buckets.map((bucket, index) => {
            const pct = max > 0 && bucket.count > 0 ? Math.max(4, (bucket.count / max) * 78) : 0;
            const isPeak = index === peak;
            const isHovered = hover.index === index;
            const dimmed = hover.index !== null && !isHovered;
            return (
              <div
                key={bucket.label}
                data-hover-mark={index}
                className="flex h-full min-w-0 flex-1 flex-col justify-end"
              >
                {bucket.count > 0 && (
                  <span
                    className={cn(
                      'mb-1 text-center text-micro font-semibold tabular-nums',
                      hoverTransitionHtml,
                      isPeak || isHovered ? 'text-bone' : 'text-dust',
                      dimmed && hoverDim,
                    )}
                  >
                    {formatNumber(bucket.count)}
                  </span>
                )}
                {bucket.count > 0 && (
                  <span
                    className={cn(
                      'mx-auto block w-[76%] max-w-12 rounded-t-[2px]',
                      hoverTransitionHtml,
                      isHovered
                        ? hoverMarkBar
                        : tone === 'phosphor'
                          ? isPeak
                            ? 'bg-phosphor shadow-[0_0_14px_rgb(255_179_71/0.45)]'
                            : 'bg-phosphor/45'
                          : isPeak
                            ? 'bg-tube shadow-[0_0_14px_rgb(95_211_224/0.45)]'
                            : 'bg-tube/45',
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
          {histogram.buckets.map((bucket, index) => (
            <span
              key={bucket.label}
              className={cn(
                'min-w-0 flex-1 text-center text-micro break-words tabular-nums',
                hover.index === index
                  ? 'font-semibold text-phosphor'
                  : index === peak
                    ? 'font-semibold text-bone'
                    : 'text-dust',
              )}
            >
              {bucket.label}
            </span>
          ))}
        </div>
        {hovered && hover.mark && (
          <ChartTip
            {...chartTipPosition(
              hover.mark.x + hover.mark.width / 2,
              hover.mark.y + hover.mark.height / 2,
              { left: 0, right: hover.box.width, top: 0, bottom: hover.box.height },
            )}
          >
            <ChartTipBody
              title={`${hovered.label} ${tipSuffix}`}
              value={formatNumber(hovered.count)}
              unit={hovered.count === 1 ? ' achievement' : ' achievements'}
              tone={tone}
              detail={
                histogram.n > 0 ? `${formatShare(hovered.count / histogram.n)} of them` : undefined
              }
            />
          </ChartTip>
        )}
      </div>
      <p className="mt-2 text-micro text-dust tabular-nums">
        n = {formatNumber(histogram.n)} {histogram.n === 1 ? 'achievement' : 'achievements'}
      </p>
    </div>
  );
};

const MissingLine = ({
  title,
  histogram,
  unit,
}: {
  title: string;
  histogram: E1Histogram;
  unit: string;
}): React.JSX.Element => (
  <div className="min-w-0 self-start rounded-sm border border-dashed border-line px-3 py-2.5">
    <h4 className="text-small font-semibold text-dust">{title}</h4>
    <p className="mt-1 text-small text-dust">
      Needs {formatNumber(histogram.missing)} more {unit} to show this.
    </p>
  </div>
);

export const E1AchievementTiming = ({
  insights,
}: {
  insights: StatsInsights;
}): React.JSX.Element => {
  const drilldown = useDrilldown();
  const firstMeasured = firstMeasuredAtOf(insights);
  // Las sesiones de la pantalla (las manuales llegan marcadas: el cálculo solo
  // mira las medidas).
  const { data: rawSessions } = useAllSessions();

  const { result, titles, covers } = useMemo(() => {
    const sessions = toDhSessions(
      (rawSessions ?? []).map((session): CabinetSessionInput => ({
        id: String(session.id),
        gameId: String(session.gameId),
        gameTitle: session.gameTitle,
        iterationId: session.iterationId ? String(session.iterationId) : null,
        isManual: session.isManual,
        startedAt: new Date(session.startedAt),
        durationSec: session.durationSec,
      })),
    );
    return {
      result: achievementTiming(
        toDhAchievements(insights, sessions),
        sessions,
        toDhPlaythroughs(insights),
      ),
      titles: new Map(insights.games.map((game) => [game.gameId, game.title])),
      covers: new Map(insights.games.map((game) => [game.gameId, game.coverUrl])),
    };
  }, [insights, rawSessions]);

  const { inSession, inLife } = result;
  const lifeTitle =
    inLife.basis === 'hours'
      ? 'In the life of a game (share of its measured hours)'
      : 'In the life of a game (share of the days from start to finish)';
  const sessionTitle = 'In the session (minutes in)';
  const enough = inSession.enough || inLife.enough;

  const openDrilldown = (): void => {
    const counts = new Map<string, number>();
    const add = (buckets: readonly DhBucket[]): void => {
      for (const bucket of buckets)
        for (const id of bucket.achievementIds) {
          const gameId = gameIdOfAchievement(id);
          counts.set(gameId, (counts.get(gameId) ?? 0) + 1);
        }
    };
    // Cada logro una vez: los de la vida del juego, o los de la sesión si esa
    // vista no llega.
    add(inLife.enough ? inLife.buckets : inSession.buckets);
    const items: DrilldownItem[] = [...counts]
      .sort((a, b) => b[1] - a[1] || (titles.get(a[0]) ?? '').localeCompare(titles.get(b[0]) ?? ''))
      .map(([gameId, count]) => ({
        key: gameId,
        gameId,
        title: titles.get(gameId) ?? gameId,
        coverUrl: covers.get(gameId) ?? null,
        value: `${formatNumber(count)} ${count === 1 ? 'achievement' : 'achievements'}`,
        ...(inLife.enough ? {} : { sessions: true as const }),
      }));
    drilldown.open({
      title: 'When your achievements land',
      subtitle: inLife.enough
        ? 'Achievements placed along the life of their game'
        : 'Achievements unlocked inside a measured session',
      items,
    });
  };

  return (
    <InsightCard
      id="cabinet.achievement-timing"
      title="When your achievements land"
      coverage={
        inSession.enough && firstMeasured !== null
          ? `Session view: measured sessions only, since ${formatMonthYear(firstMeasured)}`
          : undefined
      }
      conclusion={<SentenceText sentence={result.sentence} />}
      sample={{
        n: Math.max(inSession.n, inLife.n),
        unit: 'dated achievement',
        min: E1_MIN_UNLOCKS,
      }}
      insufficientText={result.sentence.text}
      howCalculated={{
        formula: `In the session: minutes from the start of the measured session to the unlock (the session of the same game that contains it, up to ${E1_SESSION_GRACE_MIN} minutes after it closes). In the life of a game: how far through it you were, by measured hours when the game has no hours without a clock, otherwise by days between its "started" and "completed" dates (reconstructed).`,
        sample: `${formatNumber(inSession.n)} unlocks inside a measured session; ${formatNumber(inLife.n)} placed in a game's life`,
        exclusions: [
          `Unlocks without a reliable date (${formatNumber(result.unreliable)}): re-stamped on import, so their date is not the unlock`,
          'Endless games and games with several playthroughs, in the life view by days',
        ],
      }}
      onDrilldown={enough ? openDrilldown : undefined}
      drilldownLabel="See the games"
    >
      {/* Por el ancho de la tarjeta, no de la ventana: en la columna estrecha
          los dos histogramas van uno encima del otro. */}
      <div className="@container">
        <div className="grid gap-6 @min-[620px]:grid-cols-2">
          {inSession.enough ? (
            <Histogram
              title={sessionTitle}
              tipSuffix="into the session"
              histogram={inSession}
              tone="phosphor"
            />
          ) : (
            <MissingLine
              title={sessionTitle}
              histogram={inSession}
              unit="achievements unlocked in a measured session"
            />
          )}
          {inLife.enough ? (
            <Histogram
              title={lifeTitle}
              tipSuffix="through the game"
              histogram={inLife}
              tone="tube"
            />
          ) : (
            <MissingLine
              title="In the life of a game"
              histogram={inLife}
              unit="achievements in a game with dated start and finish"
            />
          )}
        </div>
      </div>
    </InsightCard>
  );
};
