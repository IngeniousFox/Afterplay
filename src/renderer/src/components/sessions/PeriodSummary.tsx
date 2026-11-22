import { Flame } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { SessionsSummary } from '../../../../shared/domain/sessionsSummary';
import { formatHours, pluralize } from '../../lib/format';
import { GlowText, ScanLines, Ticker } from '../fx';
import { Figure } from './Figure';

// EL MARCADOR DEL PERIODO, al lado de la cabecera viva: horas en grande (con
// bloom), y sesiones, juegos, la sesión más larga y la racha, todo entrando
// con Ticker. Cambiar de periodo o de filtro vuelve a contar desde lo que se
// veía (from="previous"): el marcador se pone al día, no se reinicia.

const Stat = ({
  label,
  value,
  format,
  detail,
  className,
}: {
  label: string;
  value: number;
  format: (value: number) => string;
  detail?: React.ReactNode;
  className?: string;
}): React.JSX.Element => (
  <div className="flex min-w-0 flex-col-reverse justify-end">
    <dt className="mt-1.5 text-small text-dust">
      {label}
      {detail && <span className="block text-micro text-dust/80">{detail}</span>}
    </dt>
    <dd>
      <Ticker
        value={value}
        format={format}
        from="previous"
        render={(shown) => (
          <Figure value={format(shown)} className={cn('text-[34px] text-bone', className)} />
        )}
      />
    </dd>
  </div>
);

const count = (value: number): string => String(Math.round(value));

export const PeriodSummary = ({
  title,
  caption,
  summary,
}: {
  title: string;
  caption: string;
  summary: SessionsSummary;
}): React.JSX.Element => (
  <section
    aria-label="Period summary"
    className="@container relative isolate flex min-w-0 flex-col justify-between gap-5 overflow-hidden rounded-md border border-line bg-panel px-6 py-5"
  >
    <ScanLines className="-z-10 opacity-60" />
    <span
      aria-hidden
      className="absolute -top-24 -right-16 -z-10 size-72 rounded-full bg-phosphor/7 blur-3xl"
    />
    <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 className="text-lead font-semibold text-bone">{title}</h2>
      <span className="text-small text-dust">{caption}</span>
    </header>

    <div className="flex flex-col-reverse">
      <span className="mt-1 text-small text-dust">played</span>
      <GlowText className="text-phosphor">
        <Ticker
          value={summary.seconds / 3600}
          format={formatHours}
          from="previous"
          render={(hours) => (
            <Figure
              value={formatHours(hours)}
              className="text-[56px] text-phosphor @lg:text-[64px]"
              unitClassName="text-phosphor/60"
            />
          )}
        />
      </GlowText>
    </div>

    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 @lg:grid-cols-4">
      <Stat label="Sessions" value={summary.sessions} format={count} />
      <Stat label="Games" value={summary.games} format={count} />
      <Stat
        label="Longest"
        value={(summary.longest?.durationSec ?? 0) / 3600}
        format={formatHours}
        detail={summary.longest?.gameTitle}
      />
      <Stat
        label="Best streak"
        value={summary.streak.longest}
        format={(days) => `${Math.round(days)}d`}
        detail={
          summary.streak.current > 0 ? (
            <span className="inline-flex items-center gap-1 text-phosphor">
              <Flame aria-hidden size={11} className="flex-none" />
              {pluralize(summary.streak.current, 'day')} running
            </span>
          ) : undefined
        }
      />
    </dl>
  </section>
);
