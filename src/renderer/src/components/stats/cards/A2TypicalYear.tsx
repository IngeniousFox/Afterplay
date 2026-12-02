import { useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import {
  A2_MIN_YEARS,
  activityMonths,
  MONTHS,
  typicalYear,
} from '../../../../../shared/domain/insights';
import { chartGroup, growY, useInView } from '../../fx/chart';
import { ChartTip, ChartTipBody } from '../kit/chartHover';
import { hoverDim, nearestIndex, pointerIn } from '../kit/chartHoverMath';
import { InsightCard } from '../kit/InsightCard';
import { useDrilldown } from '../kit/drilldown';
import { useDayNow } from '../../../hooks/useDayNow';
import { playMonthKeyOf, playYearOf } from '../../../../../shared/playDay';
import { formatHours, formatNumber, measuredCoverageLabel } from '../kit/format';
import { plural } from '../kit/phrases';
import { type TipAt } from '../kit/chartHoverMath';
import { tipIn } from '../kit/chartHoverDom';
import { drilldownItemsOf } from './yourHistoryAdapter';
import { type YourHistoryData } from './yourHistoryData';

// A2 «Your typical year»: la media de cada mes del calendario sobre los demás
// años (barras) con el año en curso encima (línea). Con años de sesiones usa
// horas medidas; si no, la actividad reconstruida de A9, y lo dice.
// Ver shared/domain/insights/typicalYear.ts.
// Hover común (kit/chartHover): la columna del mes más cercano al puntero se
// enciende, el resto se apaga y el mes va en una ficha flotante. La lectura de
// encima es fija (tu mes).

const MONTH_SHORT = MONTHS.map((m) => m.slice(0, 3));
const STAGE_PX = 132;
// Si un mes del año en curso pasa de este múltiplo de la barra media más
// alta, la escala se corta ahí y ese punto sale arriba con su cifra: si no,
// un mes desbordado (una importación, un mes de vacaciones) aplasta las doce
// barras de la media, que son lo que cuenta la tarjeta.
const SCALE_CAP = 2.5;

export const A2TypicalYear = ({ data }: { data: YourHistoryData }): React.JSX.Element => {
  const drilldown = useDrilldown();
  const { observe, inView } = useInView();
  // El año de juego de ahora: cambia el 1 de enero a las 06:00 con Stats abierta.
  const dayNow = useDayNow('play');
  const year = playYearOf(dayNow);
  const untilMonth = playMonthKeyOf(dayNow);
  const result = useMemo(() => {
    const activity = activityMonths(data.playthroughs, data.unlocks, untilMonth);
    return typicalYear(data.sessions, activity, year);
  }, [data.playthroughs, data.unlocks, data.sessions, year, untilMonth]);
  const [hover, setHover] = useState<{ month: number; tip: TipAt } | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const hovered = hover?.month ?? null;

  const isHours = result.unit === 'hours';
  // La actividad media de un mes es pequeña (1,3 eventos): con un decimal.
  const fmt = (v: number): string =>
    isHours ? formatHours(v) : v < 10 ? v.toFixed(1).replace(/\.0$/, '') : formatNumber(v);
  const averageMax = Math.max(0, ...result.average.map((v) => v ?? 0));
  const selectedMax = Math.max(0, ...result.selected.map((v) => v ?? 0));
  const capped = averageMax > 0 && selectedMax > averageMax * SCALE_CAP;
  const max = capped ? averageMax * SCALE_CAP : Math.max(averageMax, selectedMax);
  const y = (v: number): number => (max > 0 ? 100 - Math.min(1, v / max) * 100 : 100);
  const peak = result.peak;
  // Lo encendido: el mes señalado o, en reposo, tu mes. La lectura de encima
  // es FIJA (tu mes): el señalado va en la ficha flotante.
  const active = hovered ?? peak?.month ?? null;
  const readout = peak?.month ?? null;

  // La ficha, sobre la columna del mes (a la altura de la barra o del punto,
  // lo que quede más arriba).
  const pointAt = (m: number): void => {
    const stage = stageRef.current;
    if (!stage) return;
    if (hover?.month === m) return;
    const { width, height } = stage.getBoundingClientRect();
    const top = Math.min(
      y(result.average[m] ?? 0),
      result.selected[m] !== null ? y(result.selected[m] ?? 0) : 100,
    );
    setHover({ month: m, tip: tipIn(stage, ((m + 0.5) / 12) * width, (top / 100) * height) });
  };
  // Toda la franja del mes lo señala (las columnas ya ocupan todo el alto).
  const onMove = (event: React.MouseEvent<HTMLDivElement>): void => {
    const { width } = event.currentTarget.getBoundingClientRect();
    const centers = MONTH_SHORT.map((_, m) => ((m + 0.5) / 12) * width);
    const m = nearestIndex(centers, pointerIn(event).x);
    if (m !== null) pointAt(m);
  };

  const linePoints = result.selected
    .map((v, m) =>
      v === null ? null : { x: ((m + 0.5) / 12) * 100, y: y(v), m, v, over: v > max },
    )
    .filter((p): p is { x: number; y: number; m: number; v: number; over: boolean } => p !== null);
  // El mes más alto del año en curso, para decirlo junto a la leyenda.
  const yearPeak = linePoints.reduce<(typeof linePoints)[number] | null>(
    (best, p) => (p.v > 0 && (!best || p.v > best.v) ? p : best),
    null,
  );

  const firstYear = result.averageYears[0];
  const lastYear = result.averageYears[result.averageYears.length - 1];
  const averageLabel =
    firstYear === undefined
      ? 'Your average'
      : firstYear === lastYear
        ? `Your ${firstYear}`
        : `Your average, ${firstYear}–${lastYear}`;
  const averageRange =
    firstYear === undefined
      ? 'Average'
      : firstYear === lastYear
        ? `In ${firstYear}`
        : `Average ${firstYear}–${lastYear}`;

  const openMonth = (m: number): void => {
    const ids = result.ids[m] ?? [];
    const gameIds = isHours ? ids.map((id) => data.sessionGame.get(id) ?? '') : ids;
    drilldown.open({
      title: `Your ${MONTHS[m]}s`,
      subtitle: isHours
        ? `Games with measured sessions in ${MONTHS[m]}, any year`
        : `Games with dated activity in ${MONTHS[m]}, any year`,
      items: drilldownItemsOf(
        data.games,
        gameIds.map((gameId) => ({ gameId })),
        isHours ? true : undefined,
      ),
    });
  };

  const what = isHours ? 'measured hours' : 'activity';

  return (
    <InsightCard
      id="your-history.typical-year"
      title="Your typical year"
      coverage={
        isHours
          ? measuredCoverageLabel(data.days)
          : 'Activity, not hours: dated state changes, purchases and achievement days'
      }
      headline={
        peak ? (
          <>
            <b>{MONTHS[peak.month]}</b> is your month
          </>
        ) : undefined
      }
      conclusion={
        peak ? (
          <>
            <b>+{Math.round(peak.aboveMean * 100)}%</b> {what} over your monthly average.
          </>
        ) : undefined
      }
      sample={{
        n: result.sample.n,
        unit: 'year of history',
        unitPlural: 'years of history',
        min: A2_MIN_YEARS,
      }}
      empty={!peak}
      howCalculated={{
        formula: `The average of each calendar month over your other years (bars), with ${year} on top (line). A month only averages the years in which it falls inside your history, so a half year does not drag it down.`,
        sample: `${plural(result.averageYears.length, 'year')} in the average.`,
        exclusions: isHours
          ? ['Hours logged by hand: they have no month you can trust.']
          : [
              `Measured sessions start too recently for ${A2_MIN_YEARS} years of hours, so this uses dated activity instead.`,
              'Hours of any kind: activity counts state changes, purchases and achievement days.',
            ],
      }}
      onDrilldown={peak ? () => openMonth(peak.month) : undefined}
      drilldownLabel={peak ? `See ${MONTHS[peak.month]} games` : undefined}
    >
      <div className="flex h-full flex-col">
        <div className="flex min-h-12 flex-wrap items-end justify-between gap-x-4 gap-y-1 border-b border-line pb-2.5">
          {readout !== null && (
            <>
              <div>
                <span className="block text-micro font-semibold text-dust">Your month</span>
                <strong className="block text-small font-semibold text-bone">
                  {MONTHS[readout]}
                </strong>
              </div>
              <div className="text-right">
                <strong className="block font-display text-[20px] leading-none font-bold text-bone tabular-nums">
                  {fmt(result.average[readout] ?? 0)}
                </strong>
                <small className="mt-0.5 block text-micro text-dust">
                  average
                  {result.selected[readout] !== null && (
                    <>
                      {' · '}
                      <span className="font-semibold text-phosphor">
                        {(result.selected[readout] ?? 0) > 0
                          ? `${fmt(result.selected[readout] ?? 0)} in ${year}`
                          : `nothing yet in ${year}`}
                      </span>
                    </>
                  )}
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
          className={cn(
            'afterplay-typical-year-stage relative mt-6 flex-1 border-b border-line-strong',
            chartGroup,
          )}
          style={{ minHeight: STAGE_PX }}
          onMouseMove={onMove}
          onMouseLeave={() => setHover(null)}
        >
          <div className="absolute inset-0 flex items-stretch gap-1">
            {result.average.map((v, m) => (
              <button
                key={m}
                type="button"
                onFocus={() => pointAt(m)}
                onBlur={() => setHover(null)}
                onClick={() => openMonth(m)}
                aria-label={`${MONTHS[m]}: average ${fmt(v ?? 0)}${result.selected[m] !== null ? `, ${fmt(result.selected[m] ?? 0)} in ${year}` : ''}. See the games`}
                className={cn(
                  'relative h-full min-w-0 flex-1 rounded-t-xs outline-hidden',
                  'transition-[background-color,opacity] duration-150 motion-reduce:transition-none',
                  hovered === m && 'bg-raised/60',
                  hovered !== null && hovered !== m && hoverDim,
                  'focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-phosphor',
                )}
              >
                {v !== null && v > 0 && (
                  <span
                    className={cn(
                      'absolute bottom-0 left-1/2 w-[78%] max-w-9 -translate-x-1/2 rounded-t-[2px]',
                      'transition-colors duration-150 motion-reduce:transition-none',
                      hovered === m ? 'bg-phosphor/45' : active === m ? 'bg-bone/35' : 'bg-bone/16',
                      growY,
                    )}
                    style={{ height: `${100 - y(v)}%`, animationDelay: `${m * 40}ms` }}
                  />
                )}
              </button>
            ))}
          </div>
          {linePoints.length > 1 && (
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 size-full overflow-visible"
              aria-hidden
            >
              <polyline
                points={linePoints.map((p) => `${p.x},${p.y}`).join(' ')}
                vectorEffect="non-scaling-stroke"
                className={cn(
                  'fill-none stroke-phosphor stroke-2 opacity-0 transition-opacity delay-300 duration-500',
                  'group-data-inview/chart:opacity-100 motion-reduce:opacity-100 motion-reduce:transition-none',
                )}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </svg>
          )}
          {linePoints.map((p) => (
            <span
              key={p.m}
              aria-hidden
              className={cn(
                'pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-phosphor',
                'transition-opacity duration-150 motion-reduce:transition-none',
                hovered !== null && hovered !== p.m && hoverDim,
                active === p.m && 'size-2.5 shadow-[0_0_10px_var(--color-phosphor)]',
                p.over && 'size-2.5 ring-2 ring-phosphor/40',
              )}
              style={{ left: `${p.x}%`, top: `${p.y}%` }}
            />
          ))}
          {/* Los meses que se salen de la escala llevan su cifra encima. */}
          {linePoints
            .filter((p) => p.over)
            .map((p) => (
              <span
                key={`over-${p.m}`}
                aria-hidden
                className="pointer-events-none absolute -top-1.5 -translate-x-1/2 -translate-y-full text-micro font-semibold whitespace-nowrap text-phosphor tabular-nums"
                style={{ left: `${p.x}%` }}
              >
                ▲ {fmt(p.v)}
              </span>
            ))}
          {hover && (
            <ChartTip left={hover.tip.left} top={hover.tip.top}>
              <ChartTipBody
                title={MONTHS[hover.month]}
                value={fmt(result.average[hover.month] ?? 0)}
                unit={isHours ? undefined : ' on average'}
                detail={`${averageRange} · ${
                  result.selected[hover.month] === null
                    ? `${year} not there yet`
                    : (result.selected[hover.month] ?? 0) > 0
                      ? `${fmt(result.selected[hover.month] ?? 0)} in ${year}`
                      : `nothing yet in ${year}`
                }`}
              />
            </ChartTip>
          )}
        </div>

        <div className="mt-2 flex gap-1" aria-hidden>
          {MONTH_SHORT.map((label, m) => (
            <span
              key={m}
              className={cn(
                'min-w-0 flex-1 text-center text-micro text-dust',
                active === m && 'font-semibold text-bone',
              )}
            >
              {label}
            </span>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-micro text-dust">
          <span className="inline-flex items-center gap-1.5">
            <i className="size-2.5 rounded-xs bg-bone/25" aria-hidden />
            {averageLabel}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i className="h-0.5 w-3 rounded-full bg-phosphor" aria-hidden />
            {yearPeak
              ? `${year} so far: most in ${MONTHS[yearPeak.m]} (${fmt(yearPeak.v)})`
              : `${year}: nothing yet`}
          </span>
          {capped && <span>▲ off the scale: {SCALE_CAP}× your biggest average month</span>}
        </div>
      </div>
    </InsightCard>
  );
};
