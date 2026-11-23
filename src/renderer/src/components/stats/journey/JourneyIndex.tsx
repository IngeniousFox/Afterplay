import type { JourneyEra } from '../../../../../shared/memory/journeyMonths';
import { cn } from '../../../lib/utils';
import { monthLong, monthNodeKey, monthShort } from './format';

// El índice del margen derecho (J5): una tira de calor con un mes por celda,
// un año por fila, y debajo de cada fila la cinta de eras (partidas largas con
// inicio y fin). Pulsar una celda o un año salta ahí con la misma navegación
// de siempre (navigateJourney).
//
// Cada año es un botón con el año exacto como nombre y cada mes con página,
// un botón «Mmm AAAA»: son los nombres que leen los e2e.

export type IndexMonth = { month: number; heat: 0 | 1 | 2 | 3 | 4; quiet: boolean; count: number };
export type IndexYear = { year: number; months: IndexMonth[] };

const HEAT_CLASS = [
  'bg-bone/[0.05]',
  'bg-phosphor/20',
  'bg-phosphor/40',
  'bg-phosphor/65',
  'bg-phosphor shadow-[0_0_6px_rgb(255_179_71/0.45)]',
] as const;

const ERA_COLOR = {
  finished: 'var(--color-st-beaten)',
  dropped: 'var(--color-st-dropped)',
} as const;

export const JourneyIndex = ({
  years,
  eras,
  activeYear,
  activeMonth,
  onYear,
  onMonth,
}: {
  years: IndexYear[];
  eras: JourneyEra[];
  activeYear: number | null;
  activeMonth: string | null;
  onYear: (year: number) => void;
  onMonth: (year: number, month: number) => void;
}): React.JSX.Element => (
  <nav
    aria-label="Journey date navigation"
    className="sticky top-21 max-h-[calc(100vh-7rem)] overflow-y-auto py-1 pr-1 [scrollbar-width:thin]"
  >
    <div
      className="mb-2 grid grid-cols-[2.6rem_repeat(12,minmax(0,1fr))] gap-px pl-0.5 text-micro leading-none text-dust"
      aria-hidden
    >
      <span />
      {Array.from({ length: 12 }, (_, month) => (
        <span key={month} className="text-center">
          {monthShort(month).charAt(0)}
        </span>
      ))}
    </div>
    <ol className="flex flex-col gap-1.5">
      {years.map(({ year, months }) => {
        const active = activeYear === year;
        const byMonth = new Map(months.map((entry) => [entry.month, entry]));
        const yearStart = new Date(year, 0, 1).getTime();
        const yearEnd = new Date(year + 1, 0, 1).getTime();
        const yearEras = eras.filter(
          (era) => era.start.getTime() < yearEnd && era.end.getTime() > yearStart,
        );
        return (
          <li key={year}>
            <div className="grid grid-cols-[2.6rem_repeat(12,minmax(0,1fr))] items-center gap-px">
              <button
                type="button"
                aria-current={active ? 'true' : undefined}
                onClick={() => onYear(year)}
                className={cn(
                  'relative pl-1.5 text-left font-display text-[16px] leading-tight font-bold tabular-nums transition-colors duration-150',
                  'outline-hidden focus-visible:outline-2 focus-visible:outline-phosphor',
                  active ? 'text-bone' : 'text-dust hover:text-bone',
                )}
              >
                {active && (
                  <span
                    aria-hidden
                    className="absolute inset-y-0.5 left-0 w-0.75 rounded-full bg-phosphor shadow-glow-bar"
                  />
                )}
                {year}
              </button>
              {Array.from({ length: 12 }, (_, month) => {
                const entry = byMonth.get(month);
                if (!entry) {
                  return (
                    <span key={month} aria-hidden className="h-3.5 rounded-[2px] bg-bone/[0.03]" />
                  );
                }
                const key = monthNodeKey(year, month);
                const current = activeMonth === key;
                return (
                  <button
                    key={month}
                    type="button"
                    aria-label={`${monthShort(month)} ${year}`}
                    aria-current={current ? 'true' : undefined}
                    title={`${monthLong(month)} ${year}${entry.quiet ? ' · quiet month' : ''}`}
                    onClick={() => onMonth(year, month)}
                    className={cn(
                      'h-3.5 rounded-[2px] transition-[outline-color,scale] duration-150 hover:scale-125 motion-reduce:transition-none',
                      'outline-1 outline-offset-1 outline-transparent focus-visible:outline-2 focus-visible:outline-phosphor',
                      HEAT_CLASS[entry.heat],
                      entry.quiet &&
                        'bg-[repeating-linear-gradient(135deg,transparent_0_2px,rgb(233_228_216/0.18)_2px_3px)]',
                      current && 'outline-2 outline-bone',
                    )}
                  />
                );
              })}
            </div>
            {yearEras.length > 0 && (
              <div className="relative mt-0.5 ml-[2.6rem] h-1" aria-hidden>
                {yearEras.map((era) => {
                  const start = Math.max(era.start.getTime(), yearStart);
                  const end = Math.min(era.end.getTime(), yearEnd);
                  const span = yearEnd - yearStart;
                  return (
                    <span
                      key={`${era.gameId}-${era.start.getTime()}`}
                      title={`${era.title}: ${era.outcome}`}
                      className="absolute top-0 h-1 rounded-full opacity-80"
                      style={{
                        left: `${((start - yearStart) / span) * 100}%`,
                        width: `${Math.max(2, ((end - start) / span) * 100)}%`,
                        background: ERA_COLOR[era.outcome],
                      }}
                    />
                  );
                })}
              </div>
            )}
          </li>
        );
      })}
    </ol>
    <div className="mt-3 flex flex-col gap-1 border-t border-line pt-2 text-micro text-dust">
      <span className="flex items-center gap-1.5">
        <span className="h-2 w-5 rounded-[2px] bg-[linear-gradient(90deg,rgb(255_179_71/0.2),var(--color-phosphor))]" />
        Activity
      </span>
      {eras.length > 0 && (
        <span className="flex items-center gap-1.5">
          <span className="h-1 w-5 rounded-full bg-st-beaten" />
          Long runs, start to finish
        </span>
      )}
    </div>
  </nav>
);
