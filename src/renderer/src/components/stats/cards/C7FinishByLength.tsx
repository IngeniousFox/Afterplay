import { C7_MIN_CLOSED, type FinishByLength } from '../../../../../shared/domain/insights';
import { formatShare, InsightCard, useDrilldown } from '../kit';
import { c7Ready, type HowYouFinishModel } from './howYouFinishAdapter';
import { HBarList } from './howYouFinishParts';
import { hoursLabel, outcomeWord, playthroughItems, rateRow } from './howYouFinishFormat';

// C7 «¿Terminas los largos?»: tasa de terminados por tramo de `hltbMain`.
// La tarjeta directa que acompaña a la curva de supervivencia (C1).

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
    </InsightCard>
  );
};
