import { useMemo } from 'react';
import { cn } from '@/lib/utils';
import type { GameDetail } from '../../../../../../shared/types';
import { measuredSessionStarts } from '../../../../../../shared/eventDay';
import { formatMoneyIn } from '../../../../../../shared/format';
import { SPEND_FALLBACK_CURRENCY } from '../../../../../../shared/domain/spend';
import { getGameStatusMeta } from '../../../../lib/gameStatus';
import { SeeInJourneyLink } from '../../../stats/journey/GameFollow';
import { focusRingInset } from '../../../shell/controls';
import { Tip, TipBody } from '../../../ui/tip';
import { HistoryList } from '../HistoryList';
import { SectionTitle } from './AboutSections';
import { buildRibbon, stretchDays, type RibbonStretch } from './ribbon';
import { useWidth } from './useWidth';

// «HISTORY», LA SECCIÓN DE LA SEGUNDA PANTALLA DEL OVERVIEW: primero una cinta
// con los estados por los que pasó el juego, del primer día con fecha a hoy
// (los gastos, marcas encima), y debajo cada entrada como una fila holgada
// con sus acciones a la vista (HistoryList, variante 'rows').

/** Una etiqueta cabe bajo su tramo a partir de este ancho. */
const LABEL_MIN_PX = 72;
const STRETCH_MIN_PX = 6;
const LIBRARY_COLOR = 'rgb(233 228 216 / 0.22)';

const ribbonDate = (at: number): string =>
  new Date(at)
    .toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    .replace('Sept', 'Sep');

const nameOf = (stretch: RibbonStretch): string =>
  stretch.status === 'library' ? 'In your library' : getGameStatusMeta(stretch.status).label;
const colorOf = (stretch: RibbonStretch): string =>
  stretch.status === 'library' ? LIBRARY_COLOR : getGameStatusMeta(stretch.status).color;

const StatusRibbon = ({
  game,
  now,
}: {
  game: GameDetail;
  now: number;
}): React.JSX.Element | null => {
  const [measure, width] = useWidth();
  const ribbon = useMemo(
    () =>
      buildRibbon({
        now,
        addedAt: game.addedAt.getTime(),
        statuses: game.stateHistory.map((event) => ({
          id: event.id,
          type: event.type,
          at: event.occurredAt.getTime(),
          precision: event.datePrecision,
        })),
        spends: game.spendHistory.map((event) => ({
          id: event.id,
          at: event.occurredAt.getTime(),
          precision: event.datePrecision,
          amount: event.amount,
        })),
      }),
    [game, now],
  );
  // Each payment in the currency it was paid in (P2-H5). A tick's key is its spend id.
  const currencyOf = new Map(
    game.spendHistory.map((event) => [String(event.id), event.currency] as const),
  );
  const tickAmount = (tick: { key: string; amount: number }): string =>
    formatMoneyIn(tick.amount, currencyOf.get(tick.key) ?? SPEND_FALLBACK_CURRENCY);
  // Un solo tramo no cuenta nada que la lista no diga ya: sin cinta.
  if (!ribbon || ribbon.stretches.length < 2) return null;
  const total = width || 800;
  return (
    <div ref={measure} data-history-ribbon className="mb-6 min-w-0">
      {/* Los gastos: marcas encima de la barra. */}
      <div className="relative h-3.5">
        {ribbon.ticks.map((tick) => (
          <Tip
            key={tick.key}
            label={<TipBody title={tickAmount(tick)} detail={ribbonDate(tick.at)} />}
          >
            <span
              tabIndex={0}
              aria-label={`${tickAmount(tick)} spent, ${ribbonDate(tick.at)}`}
              className={cn(
                'absolute bottom-0.5 h-2.5 w-[3px] -translate-x-1/2 rounded-[1px] bg-phosphor',
                focusRingInset,
              )}
              style={{ left: `${(tick.position * 100).toFixed(3)}%` }}
            />
          </Tip>
        ))}
      </div>
      <div className="flex h-3.5 w-full gap-px overflow-hidden rounded-[3px]">
        {ribbon.stretches.map((stretch) => (
          <Tip
            key={stretch.key}
            label={
              <TipBody
                title={nameOf(stretch)}
                detail={`${ribbonDate(stretch.from)} to ${stretch.open ? 'today' : ribbonDate(stretch.to)}, ${stretchDays(stretch.days)}`}
              />
            }
          >
            <span
              tabIndex={0}
              data-ribbon-stretch={stretch.status}
              aria-label={`${nameOf(stretch)}, ${stretchDays(stretch.days)}`}
              className={cn('h-full', focusRingInset)}
              style={{
                flex: `${Math.max(0, stretch.end - stretch.start)} 1 0`,
                minWidth: STRETCH_MIN_PX,
                background: colorOf(stretch),
              }}
            />
          </Tip>
        ))}
      </div>
      <div className="relative mt-1.5 h-9">
        {ribbon.stretches.map((stretch) => {
          const px = (stretch.end - stretch.start) * total;
          if (px < LABEL_MIN_PX) return null;
          return (
            <span
              key={stretch.key}
              aria-hidden
              className="absolute top-0 flex flex-col text-micro leading-4"
              style={{ left: `${(stretch.start * 100).toFixed(3)}%`, width: px }}
            >
              <b
                className="font-semibold"
                style={{
                  color: stretch.status === 'library' ? 'var(--color-bone)' : colorOf(stretch),
                }}
              >
                {nameOf(stretch)}
              </b>
              <span className="text-dust">{stretchDays(stretch.days)}</span>
            </span>
          );
        })}
      </div>
      <div className="flex justify-between text-micro text-dust tabular-nums">
        <span>{ribbonDate(ribbon.from)}</span>
        <span>today</span>
      </div>
    </div>
  );
};

export const HistorySection = ({
  game,
  now,
  owned = true,
}: {
  game: GameDetail;
  now: number;
  /**
   * Un juego de la biblioteca (con «Added to Afterplay» y el Journey). Uno
   * del Plan entró por el Plan: lo cuenta «Added to Plan», y no tiene Journey.
   */
  owned?: boolean;
}): React.JSX.Element => (
  <section aria-labelledby="every-change" data-history-section className="min-w-0">
    <div className="mb-4 flex items-baseline justify-between gap-4">
      <SectionTitle id="every-change" className="mb-0">
        History
      </SectionTitle>
      {owned && <SeeInJourneyLink gameId={game.id} />}
    </div>
    <StatusRibbon game={game} now={now} />
    <HistoryList
      stateHistory={game.stateHistory}
      spendHistory={game.spendHistory}
      addedAt={owned ? game.addedAt : undefined}
      planHistory={game.planHistory}
      sessionStarts={measuredSessionStarts(game.iterations.flatMap((it) => it.sessions))}
      label={false}
      variant="rows"
    />
  </section>
);
