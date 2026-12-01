import { playDayMsOf } from '../../../../../shared/playDay';
import { useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import {
  fmtDayKey,
  fmtDuration,
  H2_MIN_SESSIONS,
  recordLine,
  type H2Step,
} from '../../../../../shared/domain/insights/dh';
import { chartGroup, useInView } from '../../fx/chart';
import { ChartTip, ChartTipBody, Crosshair } from '../kit/chartHover';
import { hoverDim, nearestPoint, pointerIn } from '../kit/chartHoverMath';
import { InsightCard } from '../kit/InsightCard';
import { useDrilldown } from '../kit/drilldown';
import { measuredCoverageLabel } from '../kit/format';
import { plural } from '../kit/phrases';
import { type TipAt } from '../kit/chartHoverMath';
import { tipIn } from '../kit/chartHoverDom';
import { drilldownItemsOf } from './yourHistoryAdapter';
import { CoverArt } from './yourHistoryCovers';
import { TemplateSentence } from './YourHistorySentence';
import { type YourHistoryData } from './yourHistoryData';

// H2 «Your records and when you broke them»: escalones de cada récord nuevo
// de sesión más larga (fósforo) y de día con más horas (tube). Solo sesiones
// medidas y cerradas: lleva su cobertura. Ver shared/domain/insights/dh/records.ts.
// Hover común (kit/chartHover): el escalón más cercano al puntero, con su mira
// al eje de fechas y su ficha; el resto se apaga. La lectura de encima es fija
// (el récord vigente). Cada escalón conserva su color de serie.

type Series = 'session' | 'day';

const SERIES_META: Record<Series, { label: string; stroke: string; dot: string; text: string }> = {
  session: {
    label: 'Longest session',
    stroke: 'stroke-phosphor',
    dot: 'bg-phosphor',
    text: 'text-phosphor',
  },
  day: { label: 'Biggest day', stroke: 'stroke-tube', dot: 'bg-tube', text: 'text-tube' },
};

const monthTicks = (from: number, to: number): { at: number; label: string }[] => {
  const start = new Date(from);
  const months =
    (new Date(to).getFullYear() - start.getFullYear()) * 12 +
    new Date(to).getMonth() -
    start.getMonth();
  const yearly = months > 24;
  const step = yearly ? Math.ceil(months / 12 / 6) * 12 : Math.max(1, Math.ceil(months / 6));
  const ticks: { at: number; label: string }[] = [];
  const cursor = yearly
    ? new Date(start.getFullYear() + 1, 0, 1)
    : new Date(start.getFullYear(), start.getMonth() + 1, 1);
  while (cursor.getTime() < to) {
    ticks.push({
      at: cursor.getTime(),
      label: yearly
        ? String(cursor.getFullYear())
        : cursor.toLocaleDateString('en-US', { month: 'short' }),
    });
    cursor.setMonth(cursor.getMonth() + step);
  }
  return ticks;
};

export const H2RecordLine = ({ data }: { data: YourHistoryData }): React.JSX.Element => {
  const drilldown = useDrilldown();
  const { observe, inView } = useInView();
  const result = useMemo(() => recordLine(data.dhSessions), [data.dhSessions]);
  const [hover, setHover] = useState<{
    series: Series;
    index: number;
    tip: TipAt;
    /** El punto y el tamaño de la gráfica, en px, para la mira. */
    at: { x: number; y: number; width: number; height: number };
  } | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const active = hover ? { series: hover.series, index: hover.index } : null;

  const lines: Record<Series, H2Step[]> = {
    session: result.longestSession,
    day: result.biggestDay,
  };
  const allSteps = [...result.longestSession, ...result.biggestDay];
  const from = Math.min(...allSteps.map((s) => s.at.getTime()));
  // Hasta hoy: el último escalón se alarga mientras el récord aguanta.
  const lastSessionAt = Math.max(0, ...data.dhSessions.map((s) => s.startedAt.getTime()));
  const to = Math.max(from + 86_400_000, lastSessionAt, ...allSteps.map((s) => s.at.getTime()));
  const maxSeconds = Math.max(1, ...allSteps.map((s) => s.seconds));
  const x = (ms: number): number => ((ms - from) / (to - from)) * 100;
  const y = (seconds: number): number => 100 - (seconds / maxSeconds) * 92;

  const pathOf = (steps: H2Step[]): string => {
    if (steps.length === 0) return '';
    const parts: string[] = [];
    steps.forEach((step, i) => {
      const px = x(step.at.getTime()).toFixed(2);
      if (i === 0) parts.push(`M${px},${y(step.seconds).toFixed(2)}`);
      else parts.push(`H${px}`, `V${y(step.seconds).toFixed(2)}`);
    });
    parts.push('H100');
    return parts.join(' ');
  };

  const record = result.longestSession[result.longestSession.length - 1];
  // La lectura de encima es FIJA (el récord vigente); el escalón señalado va
  // en la ficha flotante.
  const shown = record ?? undefined;
  const pointed = hover ? lines[hover.series][hover.index] : undefined;

  // Todos los escalones de las dos series, para buscar el más cercano.
  const marks = (['day', 'session'] as const).flatMap((series) =>
    lines[series].map((step, index) => ({ series, index, step })),
  );
  const pointAt = (series: Series, index: number): void => {
    const stage = stageRef.current;
    const step = lines[series][index];
    if (!stage || !step) return;
    if (hover?.series === series && hover.index === index) return;
    const { width, height } = stage.getBoundingClientRect();
    const px = (x(step.at.getTime()) / 100) * width;
    const py = (y(step.seconds) / 100) * height;
    setHover({ series, index, tip: tipIn(stage, px, py), at: { x: px, y: py, width, height } });
  };
  // El escalón más cercano al puntero (no hace falta pisar el punto de 8 px).
  const onMove = (event: React.MouseEvent<HTMLDivElement>): void => {
    const { width, height } = event.currentTarget.getBoundingClientRect();
    const pointer = pointerIn(event);
    const nearest = nearestPoint(
      marks,
      (mark) => ({
        x: (x(mark.step.at.getTime()) / 100) * width,
        y: (y(mark.step.seconds) / 100) * height,
      }),
      pointer.x,
      pointer.y,
      48,
    );
    if (nearest) pointAt(nearest.series, nearest.index);
    else setHover(null);
  };

  const openRecords = (): void => {
    const steps = [...result.longestSession].reverse();
    drilldown.open({
      title: 'Your longest-session records',
      subtitle: 'Each time you beat your longest measured session',
      items: drilldownItemsOf(
        data.games,
        steps.map((step) => ({
          key: step.sessionIds[0],
          gameId: data.sessionGame.get(step.sessionIds[0]) ?? '',
          value: fmtDuration(step.seconds),
          detail: `Record set on ${fmtDayKey(step.dayKey)}`,
          sessions: { day: playDayMsOf(step.at) },
        })),
      ),
    });
  };

  const s = result.sentence;
  const ticks = result.enough ? monthTicks(from, to) : [];

  return (
    <InsightCard
      id="your-history.records"
      title="Your records and when you broke them"
      coverage={measuredCoverageLabel(data.days)}
      conclusion={<TemplateSentence template={s.template} values={s.values} />}
      sample={{ n: result.n, unit: 'measured session', min: H2_MIN_SESSIONS }}
      howCalculated={{
        formula:
          'Walks your measured sessions in order and marks every time one beats the longest so far, and every day whose total beats your biggest day so far.',
        exclusions: [
          'Hours logged by hand and sessions imported from version 1: they have no clock.',
          'Sessions still running.',
        ],
      }}
      onDrilldown={record ? openRecords : undefined}
      drilldownLabel="See the records"
    >
      <div className="flex h-full flex-col">
        <div className="flex min-h-12 flex-wrap items-end justify-between gap-x-4 gap-y-1 border-b border-line pb-2.5">
          {shown && (
            <>
              <div className="flex min-w-0 items-end gap-2.5">
                <CoverArt
                  url={
                    data.games.get(data.sessionGame.get(shown.sessionIds[0] ?? '') ?? '')
                      ?.coverUrl ?? null
                  }
                  title={shown.gameTitles[0] ?? ''}
                  className="h-12 w-8"
                  iconSize={12}
                />
                <div className="min-w-0">
                  <span className="block text-micro font-semibold text-dust">Current record</span>
                  <strong className="block text-small font-semibold break-words text-bone">
                    {shown.gameTitles.slice(0, 2).join(' and ')}
                  </strong>
                </div>
              </div>
              <div className="text-right">
                <strong
                  className={cn(
                    'block font-display text-[20px] leading-none font-bold tabular-nums',
                    SERIES_META.session.text,
                  )}
                >
                  {fmtDuration(shown.seconds)}
                </strong>
                <small className="mt-0.5 block text-micro text-dust">
                  {fmtDayKey(shown.dayKey)}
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
            'afterplay-records-stage relative mt-5 min-h-36 flex-1 border-b border-line-strong',
            chartGroup,
          )}
          onMouseMove={onMove}
          onMouseLeave={() => setHover(null)}
        >
          {/* La mira, en px de la gráfica: baja del escalón al eje de fechas
              y escribe allí su día. */}
          {hover && pointed && (
            <svg
              aria-hidden
              viewBox={`0 0 ${hover.at.width} ${hover.at.height}`}
              className="pointer-events-none absolute inset-0 size-full overflow-visible"
            >
              <Crosshair
                x={hover.at.x}
                y={hover.at.y}
                axisBottom={hover.at.height}
                xLabel={fmtDayKey(pointed.dayKey)}
                xLabelY={hover.at.height + 20}
              />
            </svg>
          )}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 size-full overflow-visible"
            aria-hidden
          >
            {(['day', 'session'] as const).map((series) => (
              <path
                key={series}
                d={pathOf(lines[series])}
                vectorEffect="non-scaling-stroke"
                className={cn(
                  'fill-none stroke-2 opacity-0 transition-opacity duration-500 motion-reduce:transition-none',
                  series === 'session'
                    ? 'group-data-inview/chart:opacity-100 motion-reduce:opacity-100'
                    : 'delay-150 group-data-inview/chart:opacity-70 motion-reduce:opacity-70',
                  SERIES_META[series].stroke,
                )}
                strokeLinejoin="round"
              />
            ))}
          </svg>
          {(['day', 'session'] as const).map((series) =>
            lines[series].map((step, index) => {
              const isActive = active?.series === series && active.index === index;
              const isRecord = series === 'session' && step === record && active === null;
              return (
                <button
                  key={`${series}-${index}`}
                  type="button"
                  onFocus={() => pointAt(series, index)}
                  onBlur={() => setHover(null)}
                  onClick={openRecords}
                  aria-label={`${SERIES_META[series].label}: ${fmtDuration(step.seconds)}, ${step.gameTitles.slice(0, 2).join(' and ')}, ${fmtDayKey(step.dayKey)}`}
                  className={cn(
                    'absolute size-5 -translate-x-1/2 -translate-y-1/2 rounded-full outline-hidden',
                    'flex items-center justify-center',
                    'focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-phosphor',
                  )}
                  style={{ left: `${x(step.at.getTime())}%`, top: `${y(step.seconds)}%` }}
                >
                  <span
                    className={cn(
                      'block size-2 rounded-full transition-[scale,box-shadow,opacity] duration-150 motion-reduce:transition-none',
                      SERIES_META[series].dot,
                      (isActive || isRecord) && 'scale-150 shadow-[0_0_10px_currentColor]',
                      active !== null && !isActive && hoverDim,
                      SERIES_META[series].text,
                    )}
                  />
                </button>
              );
            }),
          )}
          {hover && pointed && (
            <ChartTip left={hover.tip.left} top={hover.tip.top}>
              <ChartTipBody
                cover={{
                  title: pointed.gameTitles[0] ?? '',
                  coverUrl:
                    data.games.get(data.sessionGame.get(pointed.sessionIds[0] ?? '') ?? '')
                      ?.coverUrl ?? null,
                }}
                title={pointed.gameTitles.slice(0, 2).join(' and ')}
                value={fmtDuration(pointed.seconds)}
                detail={`${SERIES_META[hover.series].label} · ${fmtDayKey(pointed.dayKey)}`}
                tone={hover.series === 'session' ? 'phosphor' : 'tube'}
              />
            </ChartTip>
          )}
        </div>

        <div className="relative mt-2 h-4 text-micro text-dust tabular-nums" aria-hidden>
          {ticks.map((tick) => (
            <span
              key={tick.at}
              className="absolute top-0 -translate-x-1/2"
              style={{ left: `${x(tick.at)}%` }}
            >
              {tick.label}
            </span>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-micro text-dust">
          {(['session', 'day'] as const).map((series) => (
            <span key={series} className="inline-flex items-center gap-1.5">
              <i className={cn('h-0.5 w-3 rounded-full', SERIES_META[series].dot)} aria-hidden />
              {SERIES_META[series].label}
              <span className="text-bone tabular-nums">
                {plural(Math.max(0, lines[series].length - 1), 'time')} beaten
              </span>
            </span>
          ))}
        </div>
      </div>
    </InsightCard>
  );
};
