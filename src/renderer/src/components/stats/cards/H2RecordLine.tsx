import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import {
  fmtDayKey,
  fmtDuration,
  H2_MIN_SESSIONS,
  recordLine,
  type H2Step,
} from '../../../../../shared/domain/insights/dh';
import { chartGroup, useInView } from '../../fx/chart';
import { InsightCard } from '../kit/InsightCard';
import { useDrilldown } from '../kit/drilldown';
import { measuredCoverageLabel } from '../kit/format';
import { plural } from '../kit/phrases';
import { drilldownItemsOf } from './yourHistoryAdapter';
import { CoverArt } from './yourHistoryCovers';
import { TemplateSentence } from './YourHistorySentence';
import { type YourHistoryData } from './yourHistoryData';

// H2 «Your records and when you broke them»: escalones de cada récord nuevo
// de sesión más larga (fósforo) y de día con más horas (tube). Solo sesiones
// medidas y cerradas: lleva su cobertura. Ver shared/domain/insights/dh/records.ts.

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
  const [active, setActive] = useState<{ series: Series; index: number } | null>(null);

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
  const shown = active !== null ? lines[active.series][active.index] : (record ?? undefined);
  const shownSeries: Series = active?.series ?? 'session';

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
          sessions: { day: step.at.getTime() },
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
        <div
          className="flex min-h-12 flex-wrap items-end justify-between gap-x-4 gap-y-1 border-b border-line pb-2.5"
          aria-live="polite"
        >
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
                  <span className="block text-micro font-semibold text-dust">
                    {active === null ? 'Current record' : SERIES_META[shownSeries].label}
                  </span>
                  <strong className="block text-small font-semibold break-words text-bone">
                    {shown.gameTitles.slice(0, 2).join(' and ')}
                  </strong>
                </div>
              </div>
              <div className="text-right">
                <strong
                  className={cn(
                    'block font-display text-[20px] leading-none font-bold tabular-nums',
                    SERIES_META[shownSeries].text,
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
          ref={observe}
          data-inview={inView || undefined}
          className={cn('relative mt-5 min-h-36 flex-1 border-b border-line-strong', chartGroup)}
          onMouseLeave={() => setActive(null)}
        >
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
                  onMouseEnter={() => setActive({ series, index })}
                  onFocus={() => setActive({ series, index })}
                  onBlur={() => setActive(null)}
                  onClick={openRecords}
                  aria-label={`${SERIES_META[series].label}: ${fmtDuration(step.seconds)}, ${step.gameTitles.slice(0, 2).join(' and ')}, ${fmtDayKey(step.dayKey)}`}
                  className={cn(
                    'absolute size-5 -translate-x-1/2 -translate-y-1/2 rounded-full outline-hidden',
                    'flex items-center justify-center',
                    'focus-visible:outline-2 focus-visible:outline-phosphor',
                  )}
                  style={{ left: `${x(step.at.getTime())}%`, top: `${y(step.seconds)}%` }}
                >
                  <span
                    className={cn(
                      'block size-2 rounded-full transition-[scale,box-shadow] duration-150 motion-reduce:transition-none',
                      SERIES_META[series].dot,
                      (isActive || isRecord) && 'scale-150 shadow-[0_0_10px_currentColor]',
                      SERIES_META[series].text,
                    )}
                  />
                </button>
              );
            }),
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
