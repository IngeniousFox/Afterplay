import { cn } from '@/lib/utils';
import {
  C7_MIN_CLOSED,
  type FinishByLength,
  type LengthBand,
} from '../../../../../shared/domain/insights';
import { chartGroup, growX, useInView } from '../../fx/chart';
import { formatNumber, formatShare, InsightCard, plural, useDrilldown } from '../kit';
import { c7Ready, type HowYouFinishModel } from './howYouFinishAdapter';
import { HBarList } from './howYouFinishParts';
import { hoursLabel, outcomeWord, playthroughItems, rateRow } from './howYouFinishFormat';

// C7 «¿Terminas los largos?»: tasa de terminados por tramo de `hltbMain`.
// La tarjeta directa que acompaña a la curva de supervivencia (C1). Debajo,
// en qué punto está cada tramo (terminadas, dejadas y aún en curso): la tasa
// no cuenta las que siguen abiertas, y en los tramos largos son muchas.

const OUTCOMES = [
  { key: 'completed', label: 'Finished', fill: 'bg-st-beaten' },
  { key: 'dropped', label: 'Dropped', fill: 'bg-st-dropped' },
  { key: 'ongoing', label: 'Still playing', fill: 'bg-st-playing/70' },
] as const;

const BandOutcomes = ({ bands }: { bands: readonly LengthBand[] }): React.JSX.Element | null => {
  const { observe, inView } = useInView();
  const max = Math.max(0, ...bands.map((band) => band.n + band.ongoing));
  if (max === 0) return null;
  return (
    <section aria-label="Where each length band stands" className="mt-6 border-t border-line pt-4">
      <h4 className="mb-2.5 text-small font-semibold text-dust">Where each band stands</h4>
      <ul
        ref={observe}
        data-inview={inView || undefined}
        className={cn(
          'grid grid-cols-[minmax(6.5rem,max-content)_minmax(4rem,1fr)_auto] items-center gap-x-3 gap-y-2',
          chartGroup,
        )}
      >
        {bands.map((band, index) => {
          const total = band.n + band.ongoing;
          return (
            <li
              key={band.key}
              className="col-span-3 grid grid-cols-subgrid items-center"
              aria-label={`${band.label}: ${band.completed} finished, ${band.dropped} dropped, ${band.ongoing} still playing`}
            >
              <span className="text-small text-bone">{band.label}</span>
              <span className="flex h-2.5 overflow-hidden rounded-sm bg-inset" aria-hidden>
                <span
                  className={cn('flex h-full gap-px', growX)}
                  style={{ width: `${(total / max) * 100}%`, animationDelay: `${index * 50}ms` }}
                >
                  {OUTCOMES.map((outcome) => {
                    const value = band[outcome.key];
                    return value > 0 ? (
                      <span
                        key={outcome.key}
                        className={cn('h-full', outcome.fill)}
                        style={{ flexGrow: value, flexBasis: 0 }}
                      />
                    ) : null;
                  })}
                </span>
              </span>
              <span className="text-right text-micro text-dust tabular-nums">
                {plural(total, 'playthrough')}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-micro text-dust">
        {OUTCOMES.map((outcome) => (
          <span key={outcome.key} className="inline-flex items-center gap-1.5">
            <i className={cn('size-2 rounded-xs', outcome.fill)} aria-hidden />
            {outcome.label} {formatNumber(bands.reduce((sum, band) => sum + band[outcome.key], 0))}
          </span>
        ))}
      </div>
    </section>
  );
};

const conclusionOf = (f: FinishByLength): React.ReactNode => {
  const ok = f.bands.filter((band) => band.enough);
  const first = ok[0]!;
  const last = ok[ok.length - 1]!;
  return (
    <>
      You finish <b>{formatShare(first.finishRate)}</b> of games {first.label.toLowerCase()};{' '}
      {last.label.toLowerCase()}, <b>{Math.round(last.finishRate * 10)} in 10</b>.
    </>
  );
};

export const C7FinishByLength = ({ model }: { model: HowYouFinishModel }): React.JSX.Element => {
  const f = model.c7;
  const drilldown = useDrilldown();
  const ready = c7Ready(f);
  return (
    <InsightCard
      id="how-you-finish.finish-by-length"
      title="Do you finish the long ones?"
      empty={!ready && f.sample.enough}
      insufficientText={
        f.sample.enough
          ? 'Needs 5 finished or dropped games in at least two length bands to show this.'
          : undefined
      }
      sample={{
        n: f.sample.n,
        unit: 'finished or dropped game',
        unitPlural: 'finished or dropped games',
        min: C7_MIN_CLOSED,
      }}
      conclusion={ready ? conclusionOf(f) : undefined}
      howCalculated={{
        formula:
          'Finished ÷ (finished + dropped) in each HowLongToBeat main story band. Games still in progress do not count: nobody knows how they end.',
        sample: `${f.sample.n} finished or dropped games with an HLTB time. A band needs 5 to show a rate.`,
        exclusions: [
          `Endless games (${f.endlessExcluded} closed), counted apart from finish rates`,
          `Games without an HLTB time (${f.noHltb} closed)`,
          `Games in progress (${f.bands.reduce((sum, band) => sum + band.ongoing, 0)})`,
        ],
      }}
      onDrilldown={() =>
        drilldown.open({
          title: 'Finished and dropped, by length',
          subtitle: 'Every closed playthrough with an HLTB main story time',
          items: f.bands.flatMap((band) =>
            playthroughItems(band.playthroughIds, model.playthroughs, model.games, (pt) => ({
              value: outcomeWord(pt),
              detail: `${band.label} · HLTB ${hoursLabel(pt.hltbMain ?? 0)}`,
            })),
          ),
        })
      }
    >
      <HBarList
        label="Finish rate by HowLongToBeat length"
        rows={f.bands.map((band) => rateRow(band, band.label))}
      />
      <BandOutcomes bands={f.bands} />
    </InsightCard>
  );
};
