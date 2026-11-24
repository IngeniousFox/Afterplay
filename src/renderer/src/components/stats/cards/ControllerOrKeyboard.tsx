import { Gamepad2, Keyboard } from 'lucide-react';
import { useMemo } from 'react';
import { cn } from '@/lib/utils';
import {
  CONTROLLER_MIN_SESSIONS,
  controllerShareOf,
} from '../../../../../shared/domain/insights/controllerShare';
import { chartGroup, growX, useInView } from '../../fx/chart';
import { formatHours, formatShare, InsightCard, plural, useDrilldown } from '../kit';
import {
  yearOrNull,
  type ChapterSessionRow,
  type GameRef,
  type PeriodYear,
} from './whenYouPlayedAdapter';

// «CONTROLLER OR KEYBOARD» (When you played): el reparto del periodo entre el
// tiempo con actividad de mando y el resto, como el resumen anual de Steam.
// Solo sesiones que tienen el dato (`controllerSec`, desde el esquema 2):
// todo lo anterior queda fuera, y la tarjeta lo dice. Responde a Year y
// Device (las sesiones ya llegan filtradas por dispositivo). Cálculo:
// shared/domain/insights/controllerShare.ts.

export const ControllerOrKeyboard = ({
  sessions,
  year,
  games,
}: {
  /** Las sesiones medidas y cerradas del dispositivo elegido (o de todos). */
  sessions: readonly ChapterSessionRow[];
  year: PeriodYear;
  games: ReadonlyMap<string, GameRef>;
}): React.JSX.Element => {
  const drilldown = useDrilldown();
  const { observe, inView } = useInView();
  const result = useMemo(
    () => controllerShareOf(sessions.map(toControllerInput), yearOrNull(year)),
    [sessions, year],
  );
  const share = result.share ?? 0;
  const keyboardSec = result.measuredSec - result.controllerSec;
  const period = year === 'all' ? 'yet' : `in ${year}`;

  const openDrilldown = (): void => {
    const items = [...result.byGame]
      .sort((a, b) => b[1].measuredSec - a[1].measuredSec)
      .map(([gameId, totals]) => {
        const game = games.get(gameId);
        const gameShare = totals.measuredSec > 0 ? totals.controllerSec / totals.measuredSec : 0;
        return {
          key: gameId,
          gameId,
          title: game?.title ?? 'Unknown game',
          coverUrl: game?.coverUrl ?? null,
          value: `${formatShare(gameShare)} controller`,
          detail: `${formatHours(totals.controllerSec / 3600)} of ${formatHours(totals.measuredSec / 3600)} in ${plural(totals.sessions, 'session')} with the measure`,
          sessions: true as const,
        };
      });
    drilldown.open({
      title: 'Controller time by game',
      subtitle: `Sessions measured for controller use ${year === 'all' ? 'in every year' : `in ${year}`}`,
      items,
    });
  };

  return (
    <InsightCard
      id="when-you-played.controller"
      title="Controller or keyboard"
      aside={year === 'all' ? 'All time' : String(year)}
      coverage="Sessions measured for controller use only"
      insufficientText={
        result.sample.n === 0
          ? `No sessions measured for controller use ${period}: Afterplay records it from this version on.`
          : undefined
      }
      sample={{
        n: result.sample.n,
        unit: 'session with the measure',
        unitPlural: 'sessions with the measure',
        min: CONTROLLER_MIN_SESSIONS,
      }}
      conclusion={
        share >= 0.5 ? (
          <>
            <b>{formatShare(share)}</b> of your measured time {year === 'all' ? '' : `in ${year} `}
            was on a controller.
          </>
        ) : (
          <>
            <b>{formatShare(1 - share)}</b> of your measured time{' '}
            {year === 'all' ? '' : `in ${year} `}was on keyboard and mouse.
          </>
        )
      }
      howCalculated={{
        formula: (
          <>
            While a session of yours is open, Afterplay checks the controllers twice a second. Every
            10-second stretch with a pressed button, or a stick or trigger past a dead zone, counts
            as controller time (a stick resting slightly off-centre does not). Keyboard and mouse is
            the rest of those sessions: time without controller activity, not a measure of the
            keyboard itself. Share = controller time ÷ duration of the sessions with the measure.
          </>
        ),
        sample: `${plural(result.sessions, 'session')} with the measure, ${formatHours(result.measuredSec / 3600)} in total.`,
        exclusions: [
          'Sessions played before Afterplay measured controller use, and sessions imported from Afterplay 1.x',
          'Phone timers, and sessions on a PC that could not read controllers',
          'Sessions that were already running when Afterplay was restarted',
          'Open sessions and hours logged by hand',
        ],
      }}
      onDrilldown={openDrilldown}
      drilldownLabel="See by game"
    >
      <div
        ref={observe}
        data-inview={inView || undefined}
        className={cn('flex flex-col gap-3', chartGroup)}
      >
        <div
          className="flex h-4 w-full overflow-hidden rounded-sm bg-raised"
          role="img"
          aria-label={`Controller ${formatShare(share)}, keyboard and mouse ${formatShare(1 - share)}`}
        >
          <span
            className={cn('h-full bg-phosphor shadow-glow-bar', growX)}
            style={{ width: `${share * 100}%` }}
          />
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1">
          <div className="flex min-w-0 flex-col gap-0.5">
            <dt className="flex items-center gap-1.5 text-small text-dust">
              <Gamepad2 size={14} aria-hidden className="flex-none text-phosphor" />
              Controller
            </dt>
            <dd className="font-display text-[28px] leading-none font-bold text-bone tabular-nums">
              {formatShare(share)}
              <span className="ml-2 font-sans text-small font-normal text-dust">
                {formatHours(result.controllerSec / 3600)}
              </span>
            </dd>
          </div>
          <div className="flex min-w-0 flex-col items-end gap-0.5 text-right">
            <dt className="flex items-center gap-1.5 text-small text-dust">
              Keyboard and mouse
              <Keyboard size={14} aria-hidden className="flex-none" />
            </dt>
            <dd className="font-display text-[28px] leading-none font-bold text-bone tabular-nums">
              {formatShare(1 - share)}
              <span className="ml-2 font-sans text-small font-normal text-dust">
                {formatHours(keyboardSec / 3600)}
              </span>
            </dd>
          </div>
        </dl>
      </div>
    </InsightCard>
  );
};

const toControllerInput = (
  session: ChapterSessionRow,
): {
  gameId: string;
  startedAt: Date;
  durationSec: number | null;
  controllerSec: number | null;
  isManual: boolean;
} => ({
  gameId: session.gameId,
  startedAt: session.startedAt,
  durationSec: session.durationSec,
  controllerSec: session.controllerSec ?? null,
  isManual: session.isManual,
});
