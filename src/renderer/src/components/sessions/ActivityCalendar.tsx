import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { SummaryDay } from '../../../../shared/domain/sessionsSummary';
import { addDays, startOfDayMs } from '../../../../shared/dateMath';
import { useImageSrc } from '../../hooks/useImageSrc';
import { formatHours, pluralize } from '../../lib/format';
import { chartGroup, chartPaused, useInView } from '../fx';
import { focusRingInset, iconButtonClass } from '../shell/controls';
import { Tip, TipBody } from '../ui/tip';
import { startOfWeek } from './journalFilters';

// EL CALENDARIO DE ACTIVIDAD: un mes en rejilla (lunes primero). Cada día con
// sesiones se enciende en ámbar según lo que se jugó, relativo al día más
// cargado del mes (los mismos 5 niveles que el heatmap de Stats), y lleva la
// portada pequeña del juego que lo protagonizó. Se navega mes a mes; pulsar
// un día deja el diario en ese día (y pulsarlo otra vez lo suelta).
//
// Los datos son los días del resumen del MES (useSessionsSummary con el rango
// del mes): nunca la historia entera.

const LEVEL_CLASS = [
  'bg-raised/60',
  'bg-[color-mix(in_srgb,var(--color-phosphor)_22%,var(--color-panel))]',
  'bg-[color-mix(in_srgb,var(--color-phosphor)_40%,var(--color-panel))]',
  'bg-[color-mix(in_srgb,var(--color-phosphor)_62%,var(--color-panel))]',
  'bg-phosphor shadow-[0_0_14px_rgb(255_179_71/0.45)]',
] as const;

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const levelOf = (seconds: number, max: number): number => {
  if (seconds <= 0 || max <= 0) return 0;
  const ratio = seconds / max;
  if (ratio > 0.75) return 4;
  if (ratio > 0.5) return 3;
  if (ratio > 0.25) return 2;
  return 1;
};

const DayCover = ({
  url,
  bright,
}: {
  url: string | null;
  bright: boolean;
}): React.JSX.Element | null => {
  const src = useImageSrc(url, 'covers');
  if (!src) return null;
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      className={cn(
        'absolute right-1 bottom-1 h-[42%] max-h-7 w-auto rounded-[2px] border object-cover shadow-[0_2px_6px_rgb(3_6_7/0.6)]',
        'aspect-[3/4]',
        bright ? 'border-ink/40' : 'border-line-strong',
      )}
    />
  );
};

export const ActivityCalendar = ({
  month,
  days,
  selectedDay,
  onSelectDay,
  onMonthChange,
  loading,
}: {
  /** Día 1 del mes que se pinta, a medianoche. */
  month: Date;
  days: readonly SummaryDay[];
  selectedDay: Date | null;
  onSelectDay: (day: Date | null) => void;
  onMonthChange: (month: Date) => void;
  loading: boolean;
}): React.JSX.Element => {
  const { observe, inView } = useInView();
  const byDay = new Map(days.map((day) => [day.dayMs, day]));
  const max = days.reduce((top, day) => Math.max(top, day.seconds), 0);
  const monthSeconds = days.reduce((sum, day) => sum + day.seconds, 0);
  const todayMs = startOfDayMs(new Date());
  const selectedMs = selectedDay ? selectedDay.getTime() : null;

  const first = startOfWeek(month);
  const nextMonth = new Date(month.getFullYear(), month.getMonth() + 1, 1);
  const cells: Date[] = [];
  for (
    let cursor = first;
    cursor < nextMonth || cells.length % 7 !== 0;
    cursor = addDays(cursor, 1)
  ) {
    cells.push(cursor);
  }
  const isCurrentMonth =
    month.getFullYear() === new Date().getFullYear() && month.getMonth() === new Date().getMonth();
  const title = month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  return (
    <section
      aria-label="Activity calendar"
      className="flex flex-col gap-3 rounded-md border border-line bg-panel p-4"
    >
      <header className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-lead font-semibold text-bone">{title}</h2>
          <p className="text-micro text-dust tabular-nums">
            {days.length > 0
              ? `${formatHours(monthSeconds / 3600)} across ${pluralize(days.length, 'day')}`
              : loading
                ? 'Loading…'
                : 'No sessions this month'}
          </p>
        </div>
        <Tip label="Previous month">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => onMonthChange(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
            className={iconButtonClass}
          >
            <ChevronLeft aria-hidden size={17} />
          </button>
        </Tip>
        <Tip label="Next month">
          <button
            type="button"
            aria-label="Next month"
            disabled={isCurrentMonth}
            onClick={() => onMonthChange(nextMonth)}
            className={iconButtonClass}
          >
            <ChevronRight aria-hidden size={17} />
          </button>
        </Tip>
      </header>

      <div
        ref={observe}
        data-inview={inView || undefined}
        className={cn(chartGroup, 'grid grid-cols-7 gap-1')}
      >
        {WEEKDAYS.map((weekday) => (
          <span key={weekday} aria-hidden className="pb-0.5 text-center text-micro text-dust">
            {weekday}
          </span>
        ))}
        {cells.map((date, index) => {
          const ms = date.getTime();
          const inMonth = date.getMonth() === month.getMonth();
          const day = inMonth ? byDay.get(ms) : undefined;
          const level = day ? levelOf(day.seconds, max) : 0;
          const selected = ms === selectedMs;
          const isToday = ms === todayMs;
          const dateLabel = date.toLocaleDateString('en-US', {
            weekday: 'long',
            month: 'long',
            day: 'numeric',
          });
          const label = `${dateLabel}${day ? `: ${formatHours(day.seconds / 3600)}, ${pluralize(day.sessions, 'session')}, mostly ${day.top.gameTitle}` : ''}`;
          if (!inMonth) return <span key={ms} aria-hidden className="aspect-square" />;
          return (
            <Tip
              key={ms}
              label={
                day && (
                  <TipBody
                    title={isToday ? `${dateLabel} · Today` : dateLabel}
                    detail={`${pluralize(day.sessions, 'session')}, mostly ${day.top.gameTitle}`}
                    value={formatHours(day.seconds / 3600)}
                    tone="phosphor"
                  />
                )
              }
            >
              <button
                type="button"
                disabled={!day}
                aria-pressed={selected}
                aria-label={label}
                onClick={() => onSelectDay(selected ? null : date)}
                className={cn(
                  'relative aspect-square min-h-9 overflow-hidden rounded-sm text-left',
                  'transition-[scale,box-shadow,background-color] duration-150 ease-out',
                  'enabled:hover:scale-[1.06] enabled:hover:ring-1 enabled:hover:ring-bone/40 motion-reduce:enabled:hover:scale-100',
                  'disabled:cursor-default',
                  'animate-[afterplay-heat-on_380ms_var(--ease-out)_backwards]',
                  chartPaused,
                  LEVEL_CLASS[level],
                  isToday && 'outline-1 -outline-offset-1 outline-phosphor',
                  selected && 'ring-2 ring-bone ring-offset-2 ring-offset-panel',
                  focusRingInset,
                )}
                style={{ animationDelay: `${index * 10}ms` }}
              >
                <span
                  className={cn(
                    'absolute top-1 left-1.5 text-micro font-semibold tabular-nums',
                    level === 4 ? 'text-ink' : day ? 'text-bone' : 'text-dust/70',
                  )}
                >
                  {date.getDate()}
                </span>
                {day && <DayCover url={day.top.coverUrl} bright={level === 4} />}
              </button>
            </Tip>
          );
        })}
      </div>

      <div aria-hidden className="flex items-center justify-end gap-1 text-micro text-dust">
        Less
        {LEVEL_CLASS.map((className, index) => (
          <span key={index} className={cn('size-2.5 rounded-[2px] shadow-none', className)} />
        ))}
        More
      </div>
    </section>
  );
};
