import { formatMonthYear } from '../../../../../shared/format';
import type { JourneyEra } from '../../../../../shared/memory/journeyMonths';
import { cn } from '../../../lib/utils';
import { ChartTip, ChartTipBody } from '../kit/chartHover';
import { hoverDim } from '../kit/chartHoverMath';
import { tipBeside } from '../kit/chartHoverMath';
import { useHoverMarks } from '../kit/useHoverMarks';
import { monthLong, monthNodeKey, monthShort, plural } from './format';

// El índice del margen derecho (J5): una tira de calor con un mes por celda,
// un año por fila, y debajo de cada fila la cinta de eras (partidas largas con
// inicio y fin). Pulsar una celda o un año salta ahí con la misma navegación
// de siempre (navigateJourney).
//
// Cada año es un botón con el año exacto como nombre y cada mes con página,
// un botón «Mmm AAAA»: son los nombres que leen los e2e.
//
// El hover común de Stats (kit/chartHover): la celda o la era más cercana al
// puntero se señala, el resto se apaga y una ficha dice qué mes o qué era es
// (antes era un `title`, el cartel gris del sistema).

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

const HEAT_WORD = [
  'No activity',
  'A light month',
  'Some activity',
  'A busy month',
  'One of your busiest months',
] as const;

/** La ficha del índice: el margen mide 12.5rem, la ficha cabe dentro. */
const TIP_SIZE = { width: 192, height: 76 };

const ERA_DAY = { format: (at: Date | number): string => formatMonthYear(new Date(at)) };

type Pointed =
  | { kind: 'month'; year: number; month: number; entry: IndexMonth }
  | { kind: 'era'; era: JourneyEra };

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
}): React.JSX.Element => {
  const hover = useHoverMarks('xy', 14);
  // Lo que se puede señalar, por índice: cada mes con página y cada era.
  const pointed: Pointed[] = [];
  const markOf = (item: Pointed): number => pointed.push(item) - 1;

  const rows = years.map(({ year, months }) => {
    const byMonth = new Map(months.map((entry) => [entry.month, entry]));
    const yearStart = new Date(year, 0, 1).getTime();
    const yearEnd = new Date(year + 1, 0, 1).getTime();
    const yearEras = eras
      .filter((era) => era.start.getTime() < yearEnd && era.end.getTime() > yearStart)
      .map((era) => ({ era, mark: markOf({ kind: 'era', era }) }));
    const cells = Array.from({ length: 12 }, (_, month) => {
      const entry = byMonth.get(month);
      return { month, entry, mark: entry ? markOf({ kind: 'month', year, month, entry }) : null };
    });
    return { year, yearStart, yearEnd, yearEras, cells };
  });
  const hovered = hover.index !== null ? pointed[hover.index] : undefined;

  return (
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
      <div {...hover.bind} className="relative">
        <ol className="flex flex-col gap-1.5">
          {rows.map(({ year, yearStart, yearEnd, yearEras, cells }) => {
            const active = activeYear === year;
            return (
              <li key={year}>
                <div className="grid grid-cols-[2.6rem_repeat(12,minmax(0,1fr))] items-center gap-px">
                  <button
                    type="button"
                    aria-current={active ? 'true' : undefined}
                    onClick={() => onYear(year)}
                    className={cn(
                      'relative pl-1.5 text-left font-display text-[16px] leading-tight font-bold tabular-nums transition-colors duration-150',
                      'outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-phosphor',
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
                  {cells.map(({ month, entry, mark }) => {
                    if (!entry || mark === null) {
                      return (
                        <span
                          key={month}
                          aria-hidden
                          className="h-3.5 rounded-[2px] bg-bone/[0.03]"
                        />
                      );
                    }
                    const key = monthNodeKey(year, month);
                    const isCurrent = activeMonth === key;
                    const isHovered = hover.index === mark;
                    return (
                      <button
                        key={month}
                        type="button"
                        data-hover-mark={mark}
                        aria-label={`${monthShort(month)} ${year}`}
                        aria-current={isCurrent ? 'true' : undefined}
                        onClick={() => onMonth(year, month)}
                        onFocus={() => hover.focus(mark)}
                        onBlur={hover.clear}
                        className={cn(
                          'h-3.5 rounded-[2px] transition-[outline-color,scale,opacity] duration-150 motion-reduce:transition-none',
                          'outline-1 outline-offset-1 outline-transparent focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-phosphor',
                          isHovered
                            ? 'scale-125 bg-phosphor shadow-glow-bar'
                            : HEAT_CLASS[entry.heat],
                          !isHovered &&
                            entry.quiet &&
                            'bg-[repeating-linear-gradient(135deg,transparent_0_2px,rgb(233_228_216/0.18)_2px_3px)]',
                          isCurrent && 'outline-2 outline-bone',
                          hover.index !== null && !isHovered && hoverDim,
                        )}
                      />
                    );
                  })}
                </div>
                {yearEras.length > 0 && (
                  <div className="relative mt-0.5 ml-[2.6rem] h-1" aria-hidden>
                    {yearEras.map(({ era, mark }) => {
                      const start = Math.max(era.start.getTime(), yearStart);
                      const end = Math.min(era.end.getTime(), yearEnd);
                      const span = yearEnd - yearStart;
                      const isHovered = hover.index === mark;
                      return (
                        <span
                          key={`${era.gameId}-${era.start.getTime()}`}
                          data-hover-mark={mark}
                          className={cn(
                            'absolute top-0 h-1 rounded-full transition-opacity duration-150 motion-reduce:transition-none',
                            isHovered
                              ? 'opacity-100 shadow-glow-bar'
                              : hover.index !== null
                                ? hoverDim
                                : 'opacity-80',
                          )}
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
        {hovered && hover.mark && (
          <ChartTip
            {...tipBeside(
              hover.mark,
              hover.mark.x + hover.mark.width / 2,
              { width: hover.box.width, top: 0, bottom: hover.box.height },
              TIP_SIZE,
              6,
            )}
            width={TIP_SIZE.width}
            minHeight={TIP_SIZE.height}
          >
            {hovered.kind === 'month' ? (
              <ChartTipBody
                title={`${monthLong(hovered.month)} ${hovered.year}`}
                value={plural(hovered.entry.count, 'playthrough')}
                detail={hovered.entry.quiet ? 'A quiet month' : HEAT_WORD[hovered.entry.heat]}
              />
            ) : (
              <ChartTipBody
                title={hovered.era.title}
                value={hovered.era.outcome === 'finished' ? 'Finished' : 'Dropped'}
                tone={hovered.era.outcome === 'finished' ? 'success' : 'live'}
                detail={`${ERA_DAY.format(hovered.era.start)} – ${ERA_DAY.format(hovered.era.end)}`}
              />
            )}
          </ChartTip>
        )}
      </div>
      <div className="mt-3 flex flex-col gap-1 border-t border-line pt-2 text-micro text-dust">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-5 rounded-[2px] bg-[linear-gradient(90deg,rgb(255_179_71/0.2),var(--color-phosphor))]" />
          Activity
        </span>
        {eras.length > 0 && (
          <span className="flex items-center gap-1.5">
            <span className="h-1 w-5 rounded-full bg-st-beaten" />
            Long playthroughs, start to finish
          </span>
        )}
      </div>
    </nav>
  );
};
