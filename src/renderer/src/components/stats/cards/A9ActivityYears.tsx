import { useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import {
  A9_MIN_ACTIVE_MONTHS,
  activityMonths,
  MONTHS,
  type ActivityMonth,
} from '../../../../../shared/domain/insights';
import { chartGroup, growX, useInView } from '../../fx/chart';
import { focusRing } from '../../shell/controls';
import { ChartTip, ChartTipBody } from '../kit/chartHover';
import { hoverDim } from '../kit/chartHoverMath';
import { InsightCard } from '../kit/InsightCard';
import { useDrilldown } from '../kit/drilldown';
import { formatNumber } from '../kit/format';
import { listPhrase, plural } from '../kit/phrases';
import { type TipAt } from '../kit/chartHoverMath';
import { boxIn, tipIn } from '../kit/chartHoverDom';
import { drilldownItemsOf } from './yourHistoryAdapter';
import { useDayNow } from '../../../hooks/useDayNow';
import { playMonthKeyOf } from '../../../../../shared/playDay';
import { type YourHistoryData } from './yourHistoryData';

// A9 «Years at a glance»: una celda por mes con la ACTIVIDAD reconstruida
// (cambios de estado, compras y días con logro). Es actividad, no horas:
// nunca se mezcla con lo medido. A la derecha, la barra de cada año.
// Hover común (kit/chartHover): la celda o el año señalado, en una ficha
// flotante; el resto se apaga. La lectura de encima es fija (el mes más movido).
// Ver shared/domain/insights/activityMonths.ts.

const MONTH_INITIALS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

// Cinco tonos de fósforo, literales para Tailwind.
const HEAT = [
  'bg-phosphor/15',
  'bg-phosphor/30',
  'bg-phosphor/50',
  'bg-phosphor/75',
  'bg-phosphor',
] as const;

const heatClass = (score: number, max: number): string => {
  if (score <= 0 || max <= 0) return 'bg-inset';
  // Raíz: un mes de 40 eventos no apaga todos los de 3.
  const level = Math.min(HEAT.length - 1, Math.floor(Math.sqrt(score / max) * HEAT.length));
  return HEAT[level];
};

const monthBreakdown = (m: ActivityMonth): string => {
  const parts = [
    m.stateEvents > 0 ? plural(m.stateEvents, 'state change') : null,
    m.purchases > 0 ? plural(m.purchases, 'purchase') : null,
    m.unlockDays > 0 ? plural(m.unlockDays, 'achievement day') : null,
  ].filter((p): p is string => p !== null);
  return parts.length > 0 ? listPhrase(parts) : 'Nothing dated';
};

export const A9ActivityYears = ({ data }: { data: YourHistoryData }): React.JSX.Element => {
  const drilldown = useDrilldown();
  const { observe, inView } = useInView();
  // Up to the current play month: a date typed in the future adds no rows (P3-H12).
  const untilMonth = playMonthKeyOf(useDayNow('play'));
  const result = useMemo(
    () => activityMonths(data.playthroughs, data.unlocks, untilMonth),
    [data.playthroughs, data.unlocks, untilMonth],
  );
  const [hover, setHover] = useState<
    | { kind: 'month'; month: ActivityMonth; tip: TipAt }
    | { kind: 'year'; year: number; tip: TipAt }
    | null
  >(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const yearTotals = result.grid.map((row) => row.reduce((sum, m) => sum + m.score, 0));
  const maxYear = Math.max(0, ...yearTotals);
  const busiest = result.busiestMonth;

  // La ficha, junto a la celda (o al rótulo del año) señalada.
  const tipBeside = (target: Element): TipAt | null => {
    const stage = stageRef.current;
    if (!stage) return null;
    const box = boxIn(target, stage);
    return tipIn(stage, box.right - 4, box.cy);
  };
  const pointMonth = (month: ActivityMonth, target: Element): void => {
    if (hover?.kind === 'month' && hover.month.monthKey === month.monthKey) return;
    const tip = tipBeside(target);
    if (tip) setHover({ kind: 'month', month, tip });
  };
  const pointYear = (year: number, target: Element): void => {
    if (hover?.kind === 'year' && hover.year === year) return;
    const tip = tipBeside(target);
    if (tip) setHover({ kind: 'year', year, tip });
  };

  const openMonth = (m: ActivityMonth): void =>
    drilldown.open({
      title: `${MONTHS[m.month]} ${m.year}`,
      subtitle: `${monthBreakdown(m)} · activity, not hours`,
      items: drilldownItemsOf(
        data.games,
        m.gameIds.map((gameId) => ({ gameId })),
      ),
    });

  const openYear = (year: number): void => {
    const row = result.grid[result.years.indexOf(year)] ?? [];
    const counts = new Map<string, number>();
    for (const m of row) for (const id of m.gameIds) counts.set(id, (counts.get(id) ?? 0) + 1);
    drilldown.open({
      title: `Your ${year}`,
      subtitle: 'Games with a dated state change, purchase or achievement that year',
      items: drilldownItemsOf(
        data.games,
        [...counts.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([gameId, months]) => ({ gameId, value: plural(months, 'active month') })),
      ),
    });
  };

  // La lectura de encima es FIJA (el mes más movido): lo señalado va en la
  // ficha flotante, así nada cambia de alto al pasar el ratón.
  const readout = busiest
    ? {
        title: `${MONTHS[busiest.month]} ${busiest.year}`,
        value: formatNumber(busiest.score),
        note: monthBreakdown(busiest),
      }
    : null;
  const tipBody = (() => {
    if (hover?.kind === 'year') {
      const i = result.years.indexOf(hover.year);
      return {
        title: String(hover.year),
        value: formatNumber(yearTotals[i] ?? 0),
        detail: 'Activity that year',
      };
    }
    if (hover?.kind === 'month')
      return {
        title: `${MONTHS[hover.month.month]} ${hover.month.year}`,
        value: formatNumber(hover.month.score),
        detail: monthBreakdown(hover.month),
      };
    return null;
  })();

  return (
    <InsightCard
      id="your-history.activity-years"
      title={
        result.sample.enough
          ? `${plural(result.years.length, 'year')} at a glance`
          : 'Your years at a glance'
      }
      coverage="Activity, not hours: dated state changes, purchases and achievement days"
      headline={
        result.busiestYear ? (
          <>
            <b>{result.busiestYear.year}</b>, the busiest year
          </>
        ) : undefined
      }
      conclusion={
        result.busiestYear && busiest ? (
          <>
            Busiest month:{' '}
            <b>
              {MONTHS[busiest.month]} {busiest.year}
            </b>
            .
          </>
        ) : undefined
      }
      sample={{
        n: result.sample.n,
        unit: 'month with activity',
        unitPlural: 'months with activity',
        min: A9_MIN_ACTIVE_MONTHS,
      }}
      howCalculated={{
        formula:
          'Each month adds up its dated state changes (started, finished, dropped, paused), its purchases and its achievement days (one per game and day, so a 40-achievement evening counts once).',
        exclusions: [
          'Hours of any kind: measured sessions and logged hours never enter this grid.',
          `State changes dated only to the year, or with no real date (${formatNumber(result.skippedImprecise)}).`,
          'Achievements whose date came from a bulk import rather than the unlock.',
        ],
      }}
      onDrilldown={result.busiestYear ? () => openYear(result.busiestYear!.year) : undefined}
      drilldownLabel="See the busiest year"
    >
      <div className="flex min-h-12 flex-wrap items-end justify-between gap-x-4 gap-y-1 border-b border-line pb-2.5">
        {readout && (
          <>
            <div className="min-w-0">
              <span className="block text-micro font-semibold text-dust">Busiest month</span>
              <strong className="block text-small font-semibold text-bone">{readout.title}</strong>
            </div>
            <div className="min-w-0 text-right">
              <strong className="block font-display text-[20px] leading-none font-bold text-phosphor tabular-nums">
                {readout.value}
              </strong>
              <small className="mt-0.5 block text-micro break-words text-dust">
                {readout.note}
              </small>
            </div>
          </>
        )}
      </div>

      <div
        ref={(node) => {
          stageRef.current = node;
          return observe(node);
        }}
        data-inview={inView || undefined}
        className={cn('afterplay-activity-grid relative mt-4 flex flex-col gap-[3px]', chartGroup)}
        onMouseLeave={() => setHover(null)}
      >
        {result.grid.map((row, rowIndex) => {
          const year = result.years[rowIndex];
          const total = yearTotals[rowIndex] ?? 0;
          const isBusiest = result.busiestYear?.year === year;
          const yearMarked = hover?.kind === 'year' && hover.year === year;
          return (
            <div key={year} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openYear(year)}
                onFocus={(event) => pointYear(year, event.currentTarget)}
                onBlur={() => setHover(null)}
                onMouseEnter={(event) => pointYear(year, event.currentTarget)}
                aria-label={`${year}: ${formatNumber(total)} activity. See the games`}
                className={cn(
                  'w-10 flex-none rounded-xs text-left text-micro tabular-nums',
                  'transition-colors duration-150 hover:text-bone',
                  isBusiest || yearMarked ? 'font-semibold text-phosphor' : 'text-dust',
                  focusRing,
                )}
              >
                {year}
              </button>
              <div className="grid min-w-0 flex-1 grid-cols-12 gap-[3px]">
                {row.map((m) => {
                  const marked =
                    (hover?.kind === 'month' && hover.month.monthKey === m.monthKey) || yearMarked;
                  return (
                    <span
                      key={m.monthKey}
                      role="presentation"
                      data-score={m.score}
                      onMouseEnter={(event) => pointMonth(m, event.currentTarget)}
                      onClick={m.score > 0 ? () => openMonth(m) : undefined}
                      className={cn(
                        'h-3.5 rounded-[2px] transition-[filter,box-shadow,opacity] duration-150 motion-reduce:transition-none',
                        heatClass(m.score, result.maxScore),
                        m.score > 0 && 'cursor-pointer',
                        // Con algo señalado, el resto se apaga; lo señalado,
                        // con su aro de fósforo.
                        hover && !marked && hoverDim,
                        hover?.kind === 'month' &&
                          marked &&
                          'shadow-[0_0_0_1.5px_var(--color-phosphor),0_0_8px_var(--color-phosphor)] brightness-125',
                      )}
                    />
                  );
                })}
              </div>
              <div className="h-2 w-16 flex-none overflow-hidden rounded-full bg-inset min-[1180px]:w-20">
                <span
                  className={cn(
                    'block h-full rounded-full',
                    isBusiest ? 'bg-phosphor shadow-glow-bar' : 'bg-phosphor/45',
                    growX,
                  )}
                  style={{
                    width: `${maxYear > 0 ? Math.max(4, (total / maxYear) * 100) : 0}%`,
                    animationDelay: `${rowIndex * 30}ms`,
                  }}
                />
              </div>
            </div>
          );
        })}
        <div className="flex items-center gap-2" aria-hidden>
          <span className="w-10 flex-none" />
          <div className="grid min-w-0 flex-1 grid-cols-12 gap-[3px] text-center text-micro text-dust">
            {MONTH_INITIALS.map((initial, i) => (
              <span key={i}>{initial}</span>
            ))}
          </div>
          <span className="w-16 flex-none text-right text-micro text-dust min-[1180px]:w-20">
            Year
          </span>
        </div>
        {hover && tipBody && (
          <ChartTip left={hover.tip.left} top={hover.tip.top}>
            <ChartTipBody title={tipBody.title} value={tipBody.value} detail={tipBody.detail} />
          </ChartTip>
        )}
      </div>

      <div className="mt-3 flex items-center gap-1.5 text-micro text-dust" aria-hidden>
        <span>Quiet</span>
        <i className="size-2.5 rounded-[2px] bg-inset" />
        {HEAT.map((cls) => (
          <i key={cls} className={cn('size-2.5 rounded-[2px]', cls)} />
        ))}
        <span>Busy</span>
      </div>
    </InsightCard>
  );
};
