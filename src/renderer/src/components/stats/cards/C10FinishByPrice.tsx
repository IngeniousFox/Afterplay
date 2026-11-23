import {
  C10_MIN_CLOSED,
  closedSplit,
  type FinishByOriginAndPrice,
} from '../../../../../shared/domain/insights';
import { formatMoney, formatShare, InsightCard, useDrilldown } from '../kit';
import { c10Ready, type HowYouFinishModel } from './howYouFinishAdapter';
import { HBarList } from './howYouFinishParts';
import { outcomeWord, playthroughItems, priceBandLabel, rateRow } from './howYouFinishFormat';

// C10 «¿Terminas más lo que pagas?»: tasa de terminados por cómo llegó el
// juego (`origin`) y por lo que costó (suma de sus compras).

const conclusionOf = (f: FinishByOriginAndPrice): React.ReactNode => {
  const prices = f.byPrice.filter((band) => band.enough);
  if (prices.length >= 2) {
    const cheap = prices[0]!;
    const dear = prices[prices.length - 1]!;
    const cheapLabel = priceBandLabel(cheap.from, cheap.to).toLowerCase();
    const dearLabel = priceBandLabel(dear.from, dear.to).toLowerCase();
    const diff = dear.finishRate - cheap.finishRate;
    if (Math.abs(diff) < 0.1)
      return (
        <>
          Price makes little difference: <b>{formatShare(dear.finishRate)}</b> finished {dearLabel}{' '}
          vs {formatShare(cheap.finishRate)} {cheapLabel}.
        </>
      );
    return diff > 0 ? (
      <>
        The more you pay, the more you finish: <b>{formatShare(dear.finishRate)}</b> {dearLabel} vs{' '}
        {formatShare(cheap.finishRate)} {cheapLabel}.
      </>
    ) : (
      <>
        You finish cheap games more: <b>{formatShare(cheap.finishRate)}</b> {cheapLabel} vs{' '}
        {formatShare(dear.finishRate)} {dearLabel}.
      </>
    );
  }
  const origins = f.byOrigin.filter((o) => o.enough).sort((a, b) => b.finishRate - a.finishRate);
  const top = origins[0]!;
  const bottom = origins[origins.length - 1]!;
  return (
    <>
      You finish <b>{formatShare(top.finishRate)}</b> of {top.key} games and{' '}
      {formatShare(bottom.finishRate)} of {bottom.key} ones.
    </>
  );
};

export const C10FinishByPrice = ({ model }: { model: HowYouFinishModel }): React.JSX.Element => {
  const f = model.c10;
  const drilldown = useDrilldown();
  const ready = c10Ready(f);
  const origins = f.byOrigin.slice(0, 6);
  return (
    <InsightCard
      id="how-you-finish.finish-by-price"
      title="Do you finish what you pay for?"
      empty={!ready && f.sample.enough}
      insufficientText={
        f.sample.enough
          ? 'Needs 5 finished or dropped games in at least two origins or price bands to show this.'
          : undefined
      }
      sample={{
        n: f.sample.n,
        unit: 'finished or dropped game',
        unitPlural: 'finished or dropped games',
        min: C10_MIN_CLOSED,
      }}
      conclusion={ready ? conclusionOf(f) : undefined}
      howCalculated={{
        formula:
          'Finished ÷ (finished + dropped), by how the game came to you and by what it cost. The price is the sum of the game’s purchases, so a replay costs the same as the first run.',
        sample: `${f.sample.n} finished or dropped games. A group needs 5 to show a rate.`,
        exclusions: [
          `Endless games (${f.endlessExcluded} closed), counted apart`,
          `Games with no purchase logged (${f.unpriced}) only count by origin`,
          'Purchases in other currencies (no conversion)',
        ],
      }}
      onDrilldown={() => {
        const closed = closedSplit(model.playthroughs).closed.map((item) => item.pt.playthroughId);
        drilldown.open({
          title: 'Finished and dropped, by origin',
          subtitle: 'Every closed playthrough, with how it came to you',
          items: playthroughItems(closed, model.playthroughs, model.games, (pt) => {
            const paid = model.playthroughs
              .filter((other) => other.gameId === pt.gameId)
              .reduce((sum, other) => sum + other.spend.reduce((s, x) => s + x.amount, 0), 0);
            return {
              value: outcomeWord(pt),
              detail: [pt.origin ?? 'No origin', paid > 0 ? formatMoney(paid) : 'No purchase'].join(
                ' · ',
              ),
            };
          }),
        });
      }}
      bodyAlign="center"
    >
      <div className="@container">
        <div className="grid gap-6 @lg:grid-cols-2">
          <section>
            <h4 className="mb-3 text-small font-semibold text-dust">By how it came to you</h4>
            <HBarList
              label="Finish rate by origin"
              rows={origins.map((group) => rateRow(group, group.key))}
            />
          </section>
          <section>
            <h4 className="mb-3 text-small font-semibold text-dust">By what it cost</h4>
            <HBarList
              label="Finish rate by price"
              rows={f.byPrice.map((band) => rateRow(band, priceBandLabel(band.from, band.to)))}
            />
          </section>
        </div>
      </div>
      <p className="mt-3 text-small text-dust">Share of playthroughs finished in each group.</p>
    </InsightCard>
  );
};
