import { useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import {
  C7_MIN_CLOSED,
  type FinishByLength,
  type LengthBand,
} from '../../../../../shared/domain/insights';
import { chartGroup, growX, useInView } from '../../fx/chart';
import { formatNumber, formatShare, InsightCard, plural, useDrilldown } from '../kit';
import { ChartTip, ChartTipBody } from '../kit/chartHover';
import { CHART_TIP_HEIGHT, CHART_TIP_WIDTH, type TipAt } from '../kit/chartHoverMath';
import { boxIn } from '../kit/chartHoverDom';
import { c7Ready, type HowYouFinishModel } from './howYouFinishAdapter';
import { FigureRow } from './howYouFinishParts';
import { hoursLabel, outcomeWord, playthroughItems } from './howYouFinishFormat';

// C7 «¿Terminas los largos?»: tasa de terminados por tramo de `hltbMain`.
// Sin caja (`variant="bare"`): el capítulo la funde con C10 en una banda de
// cifras grandes en fila. Bajo cada cifra, en qué punto está el tramo
// (terminadas, dejadas y aún en curso): la tasa no cuenta las que siguen
// abiertas, y en los tramos largos son muchas.

const OUTCOMES = [
  { key: 'completed', label: 'Finished', fill: 'bg-st-beaten' },
  { key: 'dropped', label: 'Dropped', fill: 'bg-st-dropped' },
  { key: 'ongoing', label: 'Still playing', fill: 'bg-st-playing/70' },
] as const;

/** La barra apilada de un tramo, a lo ancho de su cifra. */
const BandBar = ({ band, index }: { band: LengthBand; index: number }): React.JSX.Element => (
  <span
    className="mt-2.5 flex h-1.5 gap-px overflow-hidden rounded-sm bg-inset"
    role="img"
    aria-label={`${band.label}: ${band.completed} finished, ${band.dropped} dropped, ${band.ongoing} still playing`}
  >
    {OUTCOMES.map((outcome) => {
      const value = band[outcome.key];
      return value > 0 ? (
        <span
          key={outcome.key}
          className={cn('h-full', outcome.fill, growX)}
          style={{ flexGrow: value, flexBasis: 0, animationDelay: `${index * 50}ms` }}
        />
      ) : null;
    })}
  </span>
);

const BandFigures = ({ bands }: { bands: readonly LengthBand[] }): React.JSX.Element => {
  const { observe, inView } = useInView();
  // El hover común (kit/chartHover): el tramo señalado dice en una ficha cómo
  // se reparte su barra (terminadas, dejadas, en curso); los demás se apagan.
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [hovered, setHovered] = useState<{ index: number; tip: TipAt } | null>(null);
  const pointAt = (index: number, element: Element): void => {
    const stage = stageRef.current;
    if (!stage || hovered?.index === index) return;
    const box = boxIn(element, stage);
    // Al lado del tramo, nunca encima: a su derecha si cabe y, si no (el
    // último), a su izquierda. Tapa al vecino, que ya está apagado.
    const gap = 14;
    const fitsRight = box.right + gap + CHART_TIP_WIDTH <= stage.clientWidth;
    const left = fitsRight ? box.right + gap : Math.max(0, box.left - gap - CHART_TIP_WIDTH);
    const top = Math.max(
      0,
      Math.min(box.cy - CHART_TIP_HEIGHT / 2, stage.clientHeight - CHART_TIP_HEIGHT),
    );
    setHovered({ index, tip: { left, top } });
  };
  const band = hovered ? bands[hovered.index] : undefined;
  return (
    <div
      ref={(node) => {
        stageRef.current = node;
        return observe(node);
      }}
      data-inview={inView || undefined}
      className={cn('relative', chartGroup)}
      onMouseLeave={() => setHovered(null)}
    >
      {hovered && band && (
        <ChartTip left={hovered.tip.left} top={hovered.tip.top}>
          <ChartTipBody
            title={`Games ${band.label.toLowerCase()}`}
            value={band.enough ? formatShare(band.finishRate) : 'Too few'}
            unit={band.enough ? ' finished' : undefined}
            detail={`${band.completed} finished · ${band.dropped} dropped · ${band.ongoing} still playing`}
          />
        </ChartTip>
      )}
      <FigureRow
        label="Finish rate by HowLongToBeat length"
        pointed={hovered?.index ?? null}
        onPoint={pointAt}
        items={bands.map((band, index) => ({
          key: band.key,
          label: band.label,
          value: band.enough ? formatShare(band.finishRate) : 'too few',
          muted: !band.enough,
          extra: band.n + band.ongoing > 0 ? <BandBar band={band} index={index} /> : undefined,
          note: plural(band.n + band.ongoing, 'playthrough'),
        }))}
      />
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-micro text-dust">
        {OUTCOMES.map((outcome) => (
          <span key={outcome.key} className="inline-flex items-center gap-1.5">
            <i className={cn('size-2 rounded-xs', outcome.fill)} aria-hidden />
            {outcome.label} {formatNumber(bands.reduce((sum, band) => sum + band[outcome.key], 0))}
          </span>
        ))}
      </div>
    </div>
  );
};

const conclusionOf = (f: FinishByLength): React.ReactNode => {
  const ok = f.bands.filter((band) => band.enough);
  const first = ok[0]!;
  const last = ok[ok.length - 1]!;
  return (
    <>
      <b>{formatShare(first.finishRate)}</b> of games {first.label.toLowerCase()} get finished;{' '}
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
      variant="bare"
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
      <BandFigures bands={f.bands} />
    </InsightCard>
  );
};
