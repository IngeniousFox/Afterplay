import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';
import {
  A7_MIN_GAMES,
  A7_MIN_SESSIONS_PER_GAME,
  A7_WEEKS,
  type HookCurve,
} from '../../../../../shared/domain/insights';
import { chartGroup, growY, useInView } from '../../fx/chart';
import { formatShare, InsightCard, useDrilldown, type DrilldownItem } from '../kit';
import { a7Ready, type HowYouFinishModel } from './howYouFinishAdapter';
import { measuredSinceLabel } from './howYouFinishFormat';

// A7 «Tu curva de enganche»: qué parte de las horas de un juego cae en cada
// semana desde su primera sesión medida (media de juegos, no de horas). Solo
// sesiones medidas: lleva su cobertura.

const BAR_AREA = 120;

const HookBars = ({ h }: { h: HookCurve }): React.JSX.Element => {
  const { observe, inView } = useInView();
  const values = [...h.weeks, h.later];
  const max = Math.max(0.0001, ...values);
  const labels = [...h.weeks.map((_, index) => `W${index + 1}`), 'Later'];
  return (
    <div>
      <div
        ref={observe}
        data-inview={inView || undefined}
        className={cn('flex items-end gap-1.5 border-b border-line-strong', chartGroup)}
        style={{ height: BAR_AREA }}
      >
        {values.map((value, index) => {
          const hot = index < 2;
          return (
            <div
              key={labels[index]}
              role="group"
              aria-label={`${labels[index]}: ${formatShare(value)} of a game's hours`}
              className="relative flex h-full min-w-0 flex-1 flex-col justify-end"
            >
              <span className="mb-1 text-center text-micro font-semibold text-bone tabular-nums">
                {formatShare(value)}
              </span>
              <span
                className={cn(
                  'mx-auto block h-(--bar-h) w-[78%] max-w-10 rounded-t-[2px]',
                  hot
                    ? 'bg-phosphor shadow-[0_0_12px_rgb(255_179_71/0.35)]'
                    : index === values.length - 1
                      ? 'bg-st-dropped/50'
                      : 'bg-phosphor/40',
                  growY,
                )}
                style={
                  {
                    '--bar-h': `${Math.max(2, (value / max) * (BAR_AREA - 24))}px`,
                    animationDelay: `${index * 40}ms`,
                  } as CSSProperties
                }
              />
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex gap-1.5">
        {labels.map((label) => (
          <span key={label} className="min-w-0 flex-1 text-center text-micro text-dust">
            {label}
          </span>
        ))}
      </div>
    </div>
  );
};

export const A7HookCurve = ({ model }: { model: HowYouFinishModel }): React.JSX.Element => {
  const h = model.a7;
  const drilldown = useDrilldown();
  const ready = a7Ready(h);
  const week4 = h.retained.find((point) => point.week === 4);
  return (
    <InsightCard
      id="how-you-finish.hook-curve"
      title="How long the crush lasts"
      coverage={measuredSinceLabel(model.measuredSince)}
      bodyAlign="center"
      sample={{
        n: h.sample.n,
        unit: 'game with five measured sessions',
        unitPlural: 'games with five measured sessions',
        min: A7_MIN_GAMES,
      }}
      headline={
        ready ? (
          <>
            <b>{formatShare(h.firstTwoWeeksShare)}</b> in the first fortnight
          </>
        ) : undefined
      }
      conclusion={
        ready ? (
          <>
            The share of a game&apos;s hours that lands in its first two weeks.
            {week4 && <> {formatShare(week4.share)} of games are still played from week 4 on.</>}
          </>
        ) : undefined
      }
      howCalculated={{
        formula: `Week k covers days 7k to 7k + 6 after a game’s first measured session; a session that crosses the border counts in both. Each game’s hours become shares that add up to 1, and the curve is the average of games, so a 200-hour game does not drown the rest. After week ${A7_WEEKS}, it goes to “Later”.`,
        sample: `${h.sample.n} games with ${A7_MIN_SESSIONS_PER_GAME} or more measured sessions whose first session was at least ${A7_WEEKS} weeks ago.`,
        exclusions: [
          'Hours typed by hand and imported sessions: they have no clock',
          `Games first played less than ${A7_WEEKS} weeks ago (they cannot have a week ${A7_WEEKS} yet)`,
        ],
      }}
      onDrilldown={() => {
        const items: DrilldownItem[] = h.gameIds.map((gameId) => {
          const game = model.games.get(gameId);
          return {
            key: gameId,
            gameId,
            title: game?.title ?? 'Unknown game',
            coverUrl: game?.coverUrl ?? null,
            sessions: true,
          };
        });
        drilldown.open({
          title: 'The games behind the curve',
          subtitle: `Measured sessions, games with ${A7_MIN_SESSIONS_PER_GAME} or more`,
          items,
        });
      }}
    >
      <HookBars h={h} />
    </InsightCard>
  );
};
