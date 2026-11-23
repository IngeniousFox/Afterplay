import { cn } from '@/lib/utils';
import {
  C5_MIN_PAUSES,
  type PauseFate,
  type PauseFlow,
} from '../../../../../shared/domain/insights';
import { chartGroup, growX, growY, useInView } from '../../fx/chart';
import {
  formatDay,
  formatNumber,
  formatShare,
  InsightCard,
  plural,
  useDrilldown,
  type DrilldownItem,
} from '../kit';
import { c5Ready, type HowYouFinishModel } from './howYouFinishAdapter';
import { BigFigure } from './howYouFinishParts';

// C5 «Pausas que vuelven»: qué pasa después de un On hold o un Resting.
// Debajo de la mediana, cuánto tardaron los regresos, por tramos (columnas
// bajas: es una tarjeta secundaria, en tercios).

const WAIT_BANDS: { label: string; upTo: number }[] = [
  { label: 'Within a week', upTo: 7 },
  { label: '1–4 weeks', upTo: 30 },
  { label: '1–3 months', upTo: 91 },
  { label: '3–12 months', upTo: 365 },
  { label: 'A year or more', upTo: Infinity },
];

/** Los regresos con fecha, por tramo de espera (días). */
const waitBands = (p: PauseFlow): { label: string; count: number }[] => {
  const waits = p.pauses
    .filter((pause) => pause.fate === 'returned' && pause.days !== null)
    .map((pause) => pause.days as number);
  let from = -Infinity;
  return WAIT_BANDS.map((band) => {
    const count = waits.filter((days) => days > from && days <= band.upTo).length;
    from = band.upTo;
    return { label: band.label, count };
  });
};

const FATES: { fate: PauseFate; label: string; fill: string }[] = [
  { fate: 'returned', label: 'Came back', fill: 'bg-st-beaten/80' },
  { fate: 'dropped', label: 'Dropped', fill: 'bg-st-dropped/70' },
  { fate: 'paused', label: 'Still paused', fill: 'bg-st-resting/70' },
];

const FlowBar = ({ p }: { p: PauseFlow }): React.JSX.Element => {
  const { observe, inView } = useInView();
  const total = p.pauses.length;
  return (
    <div className="@container">
      <div
        ref={observe}
        data-inview={inView || undefined}
        className={cn('flex h-4 overflow-hidden rounded-sm bg-inset', chartGroup)}
        aria-hidden
      >
        {FATES.map(({ fate, fill }) =>
          p.flows[fate].count > 0 ? (
            <span
              key={fate}
              className="h-full"
              style={{ width: `${(p.flows[fate].count / total) * 100}%` }}
            >
              <span className={cn('block h-full w-full', fill, growX)} />
            </span>
          ) : null,
        )}
      </div>
      <ul className="mt-3 grid gap-2 @md:grid-cols-3">
        {FATES.map(({ fate, label, fill }) => (
          <li key={fate} className="flex items-baseline gap-2 text-small text-dust">
            <span
              aria-hidden
              className={cn('size-2.5 flex-none translate-y-px rounded-[2px]', fill)}
            />
            <span>
              {label}{' '}
              <span className="font-semibold text-bone tabular-nums">{p.flows[fate].count}</span>
              <span className="ml-1 tabular-nums">
                ({formatShare(p.flows[fate].count / total)})
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};

const WAIT_AREA = 56;

/** Los regresos por tramo de espera, como columnas bajas con su cifra encima. */
const WaitColumns = ({ p }: { p: PauseFlow }): React.JSX.Element => {
  const { observe, inView } = useInView();
  const bands = waitBands(p);
  const max = Math.max(1, ...bands.map((band) => band.count));
  return (
    <ul
      ref={observe}
      data-inview={inView || undefined}
      aria-label="Comebacks by how long the pause lasted"
      className={cn('grid grid-cols-5 gap-2', chartGroup)}
    >
      {bands.map((band, index) => (
        <li
          key={band.label}
          aria-label={`${band.label}: ${band.count}`}
          className="flex min-w-0 flex-col"
        >
          <span
            className="flex flex-col justify-end border-b border-line-strong"
            style={{ height: WAIT_AREA }}
            aria-hidden
          >
            <span
              className={cn(
                'mb-1 text-center text-micro font-semibold tabular-nums',
                band.count === 0 ? 'text-dust' : 'text-bone',
              )}
            >
              {formatNumber(band.count)}
            </span>
            {band.count > 0 && (
              <span
                className={cn(
                  'mx-auto block w-[70%] max-w-8 rounded-t-[2px] bg-st-beaten/80',
                  growY,
                )}
                style={{
                  height: Math.max(2, (band.count / max) * (WAIT_AREA - 20)),
                  animationDelay: `${index * 40}ms`,
                }}
              />
            )}
          </span>
          <span className="mt-1.5 text-center text-micro leading-tight text-dust" aria-hidden>
            {band.label}
          </span>
        </li>
      ))}
    </ul>
  );
};

export const C5PausesThatReturn = ({ model }: { model: HowYouFinishModel }): React.JSX.Element => {
  const p = model.c5;
  const drilldown = useDrilldown();
  const ready = c5Ready(p);
  return (
    <InsightCard
      id="how-you-finish.pauses"
      title="Pauses that come back"
      sample={{ n: p.sample.n, unit: 'pause', min: C5_MIN_PAUSES }}
      conclusion={
        ready ? (
          <>
            <b>{formatShare(p.returnShare)}</b> of your pauses come back
            {p.medianWaitDays !== null && (
              <>
                , after a median wait of <b>{plural(Math.round(p.medianWaitDays), 'day')}</b>
              </>
            )}
            .
          </>
        ) : undefined
      }
      howCalculated={{
        formula:
          'Every On hold or Resting is a pause. Its fate is the next status of the same playthrough that is not another pause: Playing or Finished means it came back, Dropped means it did not, nothing yet means it is still paused.',
        sample: `${p.sample.n} pauses. The wait only counts when both dates are known to the month or better.`,
        exclusions: [
          `Endless games (${p.endless.pauses} pauses), counted apart: resting and coming back is normal there`,
        ],
      }}
      drilldownLabel="See the pauses"
      onDrilldown={() => {
        const items: DrilldownItem[] = [...p.pauses]
          .sort((a, b) => b.at - a.at)
          .map((pause) => ({
            key: `${pause.playthroughId}-${pause.at}`,
            gameId: pause.gameId,
            title: pause.title,
            coverUrl: model.games.get(pause.gameId)?.coverUrl ?? null,
            value: FATES.find((f) => f.fate === pause.fate)!.label,
            detail: `${pause.type === 'on_hold' ? 'On hold' : 'Resting'} on ${formatDay(pause.at)}${pause.days !== null ? ` · ${plural(pause.days, 'day')}` : ''}`,
          }));
        drilldown.open({
          title: 'Your pauses',
          subtitle: 'On hold and Resting, newest first',
          items,
        });
      }}
    >
      <div className="flex flex-col gap-6">
        <FlowBar p={p} />
        {p.medianWaitDays !== null && (
          <div className="flex flex-col gap-2">
            <BigFigure
              value={String(Math.round(p.medianWaitDays))}
              unit="days"
              caption="median wait before a paused game comes back"
            />
            {p.p90WaitDays !== null && (
              <p className="text-small text-dust">
                Nine in ten comebacks arrive within{' '}
                <span className="font-semibold text-bone">
                  {plural(Math.round(p.p90WaitDays), 'day')}
                </span>
                .
              </p>
            )}
          </div>
        )}
        {p.medianWaitDays !== null && (
          <section aria-label="How long the comebacks took">
            <h4 className="mb-2.5 text-small font-semibold text-dust">
              How long the comebacks took
            </h4>
            <WaitColumns p={p} />
          </section>
        )}
        {p.endless.pauses > 0 && (
          <p className="text-small text-dust">
            Endless games paused {plural(p.endless.pauses, 'time')} and came back{' '}
            {p.endless.returned}: counted apart.
          </p>
        )}
      </div>
    </InsightCard>
  );
};
