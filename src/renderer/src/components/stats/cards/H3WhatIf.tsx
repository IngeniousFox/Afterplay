import { useId, useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  whatIf,
  type H3Item,
  type H3Result,
} from '../../../../../shared/domain/insights/dh/whatIf';
import { fmtDayKey } from '../../../../../shared/domain/insights/dh/core';
import type { DhPlanEntry, DhPlaythrough } from '../../../../../shared/domain/insights/dh/types';
import { focusRing } from '../../shell/controls';
import { Switch } from '../../ui/switch';
import { chartGroup, growX, useInView } from '../../fx/chart';
import {
  CoverThumb,
  InsightCard,
  formatHours,
  formatHoursCompact,
  plural,
  useDrilldown,
  type DrilldownItem,
} from '../kit';
import { GameCover } from '../../GameCover';
import { ChartTip, ChartTipBody } from '../kit/chartHover';
import { chartTipPosition, hoverDim } from '../kit/chartHoverMath';
import { hoverMarkBar, hoverTransitionHtml } from '../kit/chartHoverMath';
import { useHoverMarks } from '../kit/useHoverMarks';

const hrs = formatHoursCompact;
import {
  SLIDER_MAX_HOURS,
  SLIDER_MIN_HOURS,
  initialHoursPerWeek,
  sentenceParts,
} from './whatsNextAdapter';

// H3 · WHAT IF…? El simulador de «What's next»: a cuántas horas por semana
// juegas y, con eso, cuándo acabarías lo que tienes en marcha y Up next, y en
// cuánto el Plan entero. Tono de posibilidad, no de deuda: no hay saldo que
// pagar, hay fechas que se mueven con el deslizador.
//
// La cola y las fechas salen de `insights/dh/whatIf.ts` (HLTB × tu ratio en
// ese género, C3). El deslizador arranca en tu ritmo medido reciente.
//
// Es la pieza principal del capítulo (variant 'feature'): la tira de la cola
// lleva la portada de cada juego sobre su tramo, y el tramo mide lo que le
// queda.

/** Lo que se considera «largo» en el interruptor. */
export const H3_LONG_HOURS = 40;
/** Filas de la cola a la vista; el resto va al desglose. */
const VISIBLE_ROWS = 8;
/** Juegos con portada en la tira; los demás se juntan en un tramo «+N». */
const STRIP_GAMES = 12;

// Un color por juego de la cola: lo empezado en fósforo; Up next alterna.
const ROW_COLORS = ['bg-tube', 'bg-st-beaten', 'bg-st-resting', 'bg-bone/70', 'bg-tube/60'];
const colorOf = (item: H3Item, upNextIndex: number): string =>
  item.source === 'in-progress' ? 'bg-phosphor' : ROW_COLORS[upNextIndex % ROW_COLORS.length];

// El mismo formato que la frase del cálculo («Apr 15, 2027»).
const dateLabel = (item: H3Item): string =>
  item.finishDayKey ? fmtDayKey(item.finishDayKey) : '—';

const detailOf = (item: H3Item): string => {
  const left = hrs(item.remainingHours);
  if (item.source === 'in-progress')
    return item.playedHours > 0
      ? `Playing now · ${left} left of about ${hrs(item.estimatedHours)}`
      : `Playing now · about ${left}`;
  const ratio =
    item.ratio === 1
      ? `HLTB ${hrs(item.hltbMainHours)}`
      : `HLTB ${hrs(item.hltbMainHours)} × ${item.ratio.toFixed(1)}${item.genre ? ` for ${item.genre}` : ''}`;
  return `Up next · ${ratio} = ${left}`;
};

export const H3WhatIf = ({
  planEntries,
  playthroughs,
  parked,
  ratioByGenre,
  defaultRatio,
  ratioSample,
  queueSize,
  recentPerWeek,
  covers,
  now,
}: {
  planEntries: readonly DhPlanEntry[];
  /** Las partidas para el cálculo (sin las empezadas que llevan meses paradas). */
  playthroughs: readonly DhPlaythrough[];
  parked: readonly { gameId: string; title: string }[];
  ratioByGenre: Readonly<Record<string, number>>;
  defaultRatio: number;
  ratioSample: number;
  /**
   * Juegos en la cola sin saltarse nada: la muestra no depende del
   * interruptor, así que si al saltarse los largos la cola se queda vacía la
   * tarjeta sigue ahí (con el interruptor para volver).
   */
  queueSize: number;
  /** Tu ritmo medido reciente (h/semana) o null. */
  recentPerWeek: number | null;
  covers: ReadonlyMap<string, string | null>;
  now: number;
}): React.JSX.Element => {
  const startHours = initialHoursPerWeek(recentPerWeek);
  // null = sigue tu ritmo (que puede llegar después del primer pintado).
  const [chosenHours, setHoursPerWeek] = useState<number | null>(null);
  const hoursPerWeek = chosenHours ?? startHours;
  const [skipLong, setSkipLong] = useState(false);
  const drilldown = useDrilldown();
  const sliderId = useId();
  const switchId = useId();
  const endId = useId();
  const { observe, inView } = useInView();

  const result: H3Result = useMemo(
    () =>
      whatIf(planEntries, playthroughs, {
        hoursPerWeek,
        excludeOverHours: skipLong ? H3_LONG_HOURS : null,
        ratioByGenre,
        defaultRatio,
        now: new Date(now),
      }),
    [planEntries, playthroughs, hoursPerWeek, skipLong, ratioByGenre, defaultRatio, now],
  );

  const tooLong = result.skipped.filter((item) => item.reason === 'too-long');
  const tooLongShown = tooLong.slice(0, 3);
  const noEstimate = result.skipped.filter((item) => item.reason === 'no-estimate');
  // El color de cada juego de Up next sale de su sitio en Up next, no en la
  // cola: así no cambia al saltarse los largos.
  const upNextOrder = new Map(
    planEntries
      .filter((entry) => entry.pinned)
      .sort((a, b) => (a.sortKey ?? Infinity) - (b.sortKey ?? Infinity))
      .map((entry, index) => [entry.gameId, index]),
  );
  const rows = result.queue.map((item) => ({
    item,
    color: colorOf(item, upNextOrder.get(item.gameId) ?? 0),
  }));
  const visible = rows.slice(0, VISIBLE_ROWS);
  const hidden = rows.length - visible.length;
  const totalQueue = result.queue.reduce((sum, item) => sum + item.remainingHours, 0);
  const stripRows = rows.slice(0, STRIP_GAMES);
  const stripRest = rows.slice(STRIP_GAMES);
  const stripRestHours = stripRest.reduce((sum, { item }) => sum + item.remainingHours, 0);
  const hover = useHoverMarks('x');
  const hoveredRow = hover.index !== null ? stripRows[hover.index] : undefined;

  const items: DrilldownItem[] = result.queue.map((item) => ({
    key: item.gameId,
    gameId: item.gameId,
    title: item.title,
    coverUrl: covers.get(item.gameId) ?? null,
    value: `~${dateLabel(item)}`,
    detail: detailOf(item),
  }));

  return (
    <InsightCard
      id="whats-next.what-if"
      variant="feature"
      title="What if…?"
      className="afterplay-whatif-card"
      aside={
        recentPerWeek !== null ? (
          <span>Your recent pace: {formatHours(recentPerWeek)} a week</span>
        ) : undefined
      }
      conclusion={
        <span id={endId}>
          {result.queue.length === 0
            ? `Everything in your queue is longer than ${H3_LONG_HOURS}h. Turn the switch off to see dates again.`
            : sentenceParts(result.sentence).map((part, index) =>
                part.strong ? <b key={index}>{part.text}</b> : <span key={index}>{part.text}</span>,
              )}
        </span>
      }
      sample={{
        n: queueSize,
        unit: 'game with an HLTB time',
        unitPlural: 'games with an HLTB time',
        min: result.min,
      }}
      insufficientText={
        queueSize === 0
          ? 'Pin games to Up next or start one with an HLTB time to see when you could finish them.'
          : undefined
      }
      howCalculated={{
        formula: (
          <>
            For each game, HowLongToBeat main story × your own ratio for its genre (how long you
            take against HLTB, from your finished games), minus what you have already played. The
            queue is what you are playing now (shortest left first) and then Up next in order, at
            the hours per week you pick.
          </>
        ),
        sample: (
          <>
            {plural(result.queue.length, 'game')} in the queue; your ratio comes from{' '}
            {plural(ratioSample, 'finished game')}
            {defaultRatio !== 1 ? ` (overall ${defaultRatio.toFixed(1)}×)` : ' (HLTB as is)'}.
          </>
        ),
        exclusions: [
          'Endless games: they have no end to reach.',
          ...(parked.length > 0
            ? [
                `${plural(parked.length, 'started game')} you haven't touched in 90 days: they count as paused, not as what you are playing.`,
              ]
            : []),
          ...(noEstimate.length > 0
            ? [`${plural(noEstimate.length, 'game')} without an HLTB time.`]
            : []),
          'Dates are estimates from today, not promises.',
        ],
      }}
      onDrilldown={() =>
        drilldown.open({
          title: 'Your queue',
          subtitle: `At ${formatHours(hoursPerWeek)} a week, from today`,
          items,
        })
      }
      drilldownLabel="See the queue"
    >
      <div className="afterplay-whatif flex flex-col gap-5">
        <div className="afterplay-whatif-controls flex flex-wrap items-end gap-x-8 gap-y-4">
          <div className="flex min-w-[min(100%,320px)] flex-1 flex-col gap-2">
            <label
              htmlFor={sliderId}
              className="flex flex-wrap items-baseline gap-x-2 text-body text-dust"
            >
              If you play
              <span
                className="font-display text-[34px] leading-none font-bold text-phosphor tabular-nums"
                data-whatif-hours={hoursPerWeek}
              >
                {hoursPerWeek}
              </span>
              <span className="text-body text-bone">
                {hoursPerWeek === 1 ? 'hour' : 'hours'} a week
              </span>
            </label>
            <input
              id={sliderId}
              type="range"
              min={SLIDER_MIN_HOURS}
              max={SLIDER_MAX_HOURS}
              step={1}
              value={hoursPerWeek}
              aria-describedby={endId}
              aria-valuetext={`${hoursPerWeek} hours a week`}
              onChange={(event) => setHoursPerWeek(Number(event.target.value))}
              className={cn(
                'afterplay-whatif-slider h-1.5 w-full cursor-pointer appearance-none rounded-full bg-raised accent-phosphor',
                'outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-4 focus-visible:outline-phosphor',
                '[&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full',
                '[&::-webkit-slider-thumb]:bg-phosphor [&::-webkit-slider-thumb]:shadow-glow-bar',
                '[&::-webkit-slider-thumb]:transition-[scale] [&::-webkit-slider-thumb]:hover:scale-125 motion-reduce:[&::-webkit-slider-thumb]:transition-none',
              )}
            />
            <div className="flex justify-between text-micro text-dust tabular-nums" aria-hidden>
              <span>{SLIDER_MIN_HOURS}h</span>
              <span>{SLIDER_MAX_HOURS}h</span>
            </div>
          </div>
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center gap-2.5">
              <Switch checked={skipLong} onCheckedChange={setSkipLong} aria-labelledby={switchId} />
              <span id={switchId} className="text-body text-bone">
                What if I skipped the ones over {H3_LONG_HOURS}h?
              </span>
            </div>
            {hoursPerWeek !== startHours && (
              <button
                type="button"
                onClick={() => setHoursPerWeek(null)}
                className={cn(
                  'inline-flex items-center gap-1.5 self-start rounded-sm text-small font-semibold text-tube',
                  'transition-colors duration-150 hover:text-tube-hi',
                  focusRing,
                )}
              >
                <RotateCcw size={13} aria-hidden />
                {recentPerWeek !== null ? 'Back to your pace' : 'Back to 6 h'}
              </button>
            )}
          </div>
        </div>

        {/* La cola como tira: cada juego, su portada encima de su tramo. El
            tramo crece con las horas que le quedan, con un mínimo del ancho
            de la portada. El hover común de Stats señala el tramo más cercano
            y su ficha dice cuándo acabarías. Las portadas van por GameCover:
            el `title` de CoverThumb sacaba el cartel gris del sistema. */}
        <div {...hover.bind} className="relative" aria-hidden>
          <div
            ref={observe}
            data-inview={inView || undefined}
            className={cn('afterplay-whatif-line flex items-end gap-1', chartGroup)}
          >
            {stripRows.map(({ item, color }, index) => (
              <span
                key={item.gameId}
                data-hover-mark={index}
                className={cn(
                  'flex min-w-[38px] flex-col gap-1.5',
                  hoverTransitionHtml,
                  hover.index !== null && hover.index !== index && hoverDim,
                )}
                style={{ flexGrow: Math.max(item.remainingHours, totalQueue / 200), flexBasis: 0 }}
              >
                <GameCover
                  url={covers.get(item.gameId) ?? null}
                  className={cn(
                    'h-14 w-[38px] flex-none overflow-hidden rounded-sm border bg-raised',
                    hoverTransitionHtml,
                    hover.index === index
                      ? 'border-phosphor shadow-glow-bar'
                      : 'border-line-strong',
                  )}
                  iconSize={14}
                />
                <span
                  className={cn(
                    'block h-3 rounded-[2px]',
                    growX,
                    hoverTransitionHtml,
                    hover.index === index ? hoverMarkBar : color,
                  )}
                />
              </span>
            ))}
            {stripRest.length > 0 && (
              <span
                data-hover-mark={stripRows.length}
                className={cn(
                  'flex min-w-[38px] flex-col gap-1.5',
                  hoverTransitionHtml,
                  hover.index !== null && hover.index !== stripRows.length && hoverDim,
                )}
                style={{ flexGrow: Math.max(stripRestHours, totalQueue / 200), flexBasis: 0 }}
              >
                <span className="flex h-14 items-center text-small text-dust tabular-nums">
                  +{stripRest.length}
                </span>
                <span
                  className={cn(
                    'block h-3 rounded-[2px]',
                    growX,
                    hoverTransitionHtml,
                    hover.index === stripRows.length ? hoverMarkBar : 'bg-bone/25',
                  )}
                />
              </span>
            )}
          </div>
          {hover.mark && hover.index !== null && (
            <ChartTip
              {...chartTipPosition(
                hover.mark.x + hover.mark.width / 2,
                hover.mark.y + hover.mark.height / 2,
                // La tira es más baja que la ficha: puede asomar sobre los
                // controles de arriba y la lista de abajo.
                { left: 0, right: hover.box.width, top: -24, bottom: hover.box.height + 24 },
                undefined,
                Math.min(hover.mark.width / 2, 120) + 6,
              )}
            >
              {hoveredRow ? (
                <ChartTipBody
                  cover={{
                    title: hoveredRow.item.title,
                    coverUrl: covers.get(hoveredRow.item.gameId) ?? null,
                  }}
                  title={hoveredRow.item.title}
                  value={`~${dateLabel(hoveredRow.item)}`}
                  detail={`${hrs(hoveredRow.item.remainingHours)} left · ${hoveredRow.item.source === 'in-progress' ? 'playing now' : 'up next'}`}
                />
              ) : (
                <ChartTipBody
                  title={`${plural(stripRest.length, 'more game')} in the queue`}
                  value={hrs(stripRestHours)}
                  unit=" left"
                  detail={
                    stripRest.at(-1)
                      ? `Last one ~${dateLabel(stripRest[stripRest.length - 1].item)}`
                      : undefined
                  }
                />
              )}
            </ChartTip>
          )}
        </div>
        <ol className="afterplay-whatif-rows grid gap-x-10 min-[1180px]:grid-cols-2">
          {visible.map(({ item, color }) => (
            <li
              key={item.gameId}
              className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 border-b border-line py-2"
            >
              <span className="relative" aria-hidden>
                <CoverThumb
                  item={{ title: item.title, coverUrl: covers.get(item.gameId) ?? null }}
                  size="xs"
                />
                <span
                  className={cn(
                    'absolute -right-1 -bottom-1 size-2.5 rounded-full ring-2 ring-panel',
                    color,
                  )}
                />
              </span>
              <span className="min-w-0">
                <span className="block text-body font-semibold text-bone">{item.title}</span>
                <span className="block text-small text-dust">{detailOf(item)}</span>
              </span>
              <span className="text-right text-body font-semibold text-bone tabular-nums">
                ~{dateLabel(item)}
              </span>
            </li>
          ))}
          {tooLongShown.map((item) => (
            <li
              key={`skip-${item.gameId}`}
              className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 border-b border-line py-2 opacity-60"
            >
              <span aria-hidden>
                <CoverThumb
                  item={{ title: item.title, coverUrl: covers.get(item.gameId) ?? null }}
                  size="xs"
                  className="grayscale"
                />
              </span>
              <span className="min-w-0">
                <span className="block text-body font-semibold text-bone line-through decoration-dust">
                  {item.title}
                </span>
                <span className="block text-small text-dust">
                  About {hrs(item.estimatedHours ?? 0)} with your ratio
                </span>
              </span>
              <span className="text-right text-small text-dust">Skipped</span>
            </li>
          ))}
        </ol>
        {(hidden > 0 || tooLong.length > tooLongShown.length) && (
          <p className="-mt-3 text-small text-dust">
            {hidden > 0 && <>And {plural(hidden, 'more game')} in the queue. </>}
            {tooLong.length > tooLongShown.length && (
              <>{plural(tooLong.length - tooLongShown.length, 'more long game')} skipped.</>
            )}
          </p>
        )}
      </div>
    </InsightCard>
  );
};
