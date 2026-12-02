import {
  C10_MIN_CLOSED,
  closedSplit,
  type FinishByOriginAndPrice,
  type RateGroup,
} from '../../../../../shared/domain/insights';
import { formatShare, InsightCard, plural, useDrilldown } from '../kit';
import { formatMoneyIn } from '../../../../../shared/format';
import { c10Ready, type HowYouFinishModel } from './howYouFinishAdapter';
import { FigureRow, type FigureItem } from './howYouFinishParts';
import { outcomeWord, playthroughItems, priceBandLabel } from './howYouFinishFormat';

// C10 «¿Terminas más lo que pagas?»: tasa de terminados por lo que costó el
// juego (suma de sus compras) y por cómo llegó (`origin`). Sin caja
// (`variant="bare"`): el capítulo la funde con C7 en una banda de cifras
// grandes en fila; el precio, a tamaño grande, y el origen, más pequeño.

const conclusionOf = (f: FinishByOriginAndPrice, currency: string): React.ReactNode => {
  const prices = f.byPrice.filter((band) => band.enough);
  if (prices.length >= 2) {
    const cheap = prices[0]!;
    const dear = prices[prices.length - 1]!;
    const cheapLabel = priceBandLabel(cheap.from, cheap.to, currency).toLowerCase();
    const dearLabel = priceBandLabel(dear.from, dear.to, currency).toLowerCase();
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
        Cheap games get finished more: <b>{formatShare(cheap.finishRate)}</b> {cheapLabel} vs{' '}
        {formatShare(dear.finishRate)} {dearLabel}.
      </>
    );
  }
  const origins = f.byOrigin.filter((o) => o.enough).sort((a, b) => b.finishRate - a.finishRate);
  const top = origins[0]!;
  const bottom = origins[origins.length - 1]!;
  return (
    <>
      {top.key} games: <b>{formatShare(top.finishRate)}</b> finished. {bottom.key} ones,{' '}
      {formatShare(bottom.finishRate)}.
    </>
  );
};

const figureOf = (group: RateGroup, label: string): FigureItem => ({
  key: group.key,
  label,
  value: group.enough ? formatShare(group.finishRate) : 'too few',
  muted: !group.enough,
  note: plural(group.n, 'game'),
});

export const C10FinishByPrice = ({ model }: { model: HowYouFinishModel }): React.JSX.Element => {
  const f = model.c10;
  const drilldown = useDrilldown();
  const ready = c10Ready(f);
  const origins = f.byOrigin.slice(0, 6);
  return (
    <InsightCard
      id="how-you-finish.finish-by-price"
      title="Do you finish what you pay for?"
      variant="bare"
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
      conclusion={ready ? conclusionOf(f, model.currency) : undefined}
      howCalculated={{
        formula:
          'Finished ÷ (finished + dropped), by how the game came to you and by what it cost. The price is the sum of the game’s purchases, so a replay costs the same as the first playthrough.',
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
              // V19-M2-1: the chapter's prices are in its currency (`model.currency`).
              detail: [
                pt.origin ?? 'No origin',
                paid > 0 ? formatMoneyIn(paid, model.currency) : 'No purchase',
              ].join(' · '),
            };
          }),
        });
      }}
    >
      <div className="flex flex-col gap-6">
        <section aria-label="By what it cost">
          <FigureRow
            label="Finish rate by price"
            items={f.byPrice.map((band) =>
              figureOf(band, priceBandLabel(band.from, band.to, model.currency)),
            )}
          />
        </section>
        {origins.length > 0 && (
          <section aria-label="By how it came to you" className="border-t border-line pt-4">
            <h4 className="mb-3 text-small font-semibold text-dust">By how it came to you</h4>
            <FigureRow
              size="md"
              label="Finish rate by origin"
              items={origins.map((group) => figureOf(group, group.key))}
            />
          </section>
        )}
        <p className="text-small text-dust">Share of playthroughs finished in each group.</p>
      </div>
    </InsightCard>
  );
};
