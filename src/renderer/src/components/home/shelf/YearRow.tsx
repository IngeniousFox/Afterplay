import { useLayoutEffect, useRef } from 'react';
import { cn } from '@/lib/utils';
import { focusRing } from '../../shell/controls';
import type { ShelfFinished, ShelfYear } from '../../../../../shared/domain/home/shelf';
import { EmptyLine, PieceTip } from './parts';
import { pieceProps, zoneClass, type PieceHandlers } from './pieces';
import { Spine } from './Spine';
import { dayMonth } from './words';

// LA BALDA DEL MEDIO: lo terminado este año, un lomo por partida, en orden,
// con el hueco de los días que quedan.

// Las alturas de los lomos varían un poco, como en una balda de verdad.
const spineHeight = (index: number): number => 150 - ((index * 7) % 4) * 6;

const FinishedRun = ({
  finished,
  handlers,
}: {
  finished: ShelfFinished;
  handlers: PieceHandlers;
}): React.JSX.Element => {
  const run = useRef<HTMLDivElement>(null);
  const count = finished.spines.length;
  // Si no cabe, scroll horizontal dentro de la balda, empezando por el final:
  // lo último que terminaste es lo que está a mano.
  useLayoutEffect(() => {
    const element = run.current;
    if (element) element.scrollLeft = element.scrollWidth;
  }, [count]);

  return (
    <div
      data-zone="shelf"
      className={cn('flex min-w-0 flex-1 items-end gap-4 self-stretch', zoneClass)}
    >
      {count > 0 ? (
        <div
          ref={run}
          data-finished-run
          className="flex max-w-full flex-none items-end gap-px overflow-x-auto overflow-y-hidden pt-3 [scrollbar-width:thin]"
        >
          {finished.spines.map((spine, index) => {
            const piece = { place: 'shelf', item: spine } as const;
            return (
              <PieceTip key={spine.key} piece={piece} shelf={handlers.shelf}>
                <Spine
                  title={spine.title}
                  coverUrl={spine.coverUrl}
                  hours={spine.hours}
                  height={spineHeight(index)}
                  aria-label={`${spine.title}, finished ${dayMonth(spine.day)}`}
                  {...pieceProps(piece, handlers)}
                />
              </PieceTip>
            );
          })}
        </div>
      ) : (
        <EmptyLine className="self-end pb-2">
          Nothing finished yet this year. Drag a game from your hands onto this shelf when the
          credits roll.
        </EmptyLine>
      )}
      <span className="min-w-0 flex-1 pb-2 font-osd text-[17px] leading-[1.1] text-[#5f676b]">
        {finished.daysLeft > 0
          ? `room for the ${finished.daysLeft} days left in ${finished.year}`
          : `room for the last day of ${finished.year}`}
      </span>
    </div>
  );
};

export const YearRow = ({
  finished,
  handlers,
}: {
  finished: ShelfFinished;
  handlers: PieceHandlers;
}): React.JSX.Element => (
  <div className="@container relative isolate flex min-h-[180px] min-w-0 items-end gap-6.5 px-6.5 pt-4 before:pointer-events-none before:absolute before:inset-0 before:-z-1 before:bg-[linear-gradient(180deg,rgb(0_0_0/0.16),rgb(0_0_0/0.36))]">
    <FinishedRun finished={finished} handlers={handlers} />
  </div>
);

// ── «Step back»: la silueta del mueble entero, una barra por año ─────────────

export const Skyline = ({ years }: { years: ShelfYear[] }): React.JSX.Element => {
  const max = Math.max(1, ...years.map((year) => year.hours));
  const width = Math.max(3, years.length * 4 - 1);
  return (
    <svg
      viewBox={`0 0 ${width} 16`}
      width={width}
      height={16}
      aria-hidden
      className="block flex-none"
    >
      {years.map((year, index) => {
        const tall = year.hours > 0 ? Math.max(1.5, (year.hours / max) * 16) : 0.75;
        const now = index === years.length - 1;
        return (
          <rect
            key={year.year}
            x={index * 4}
            y={(16 - tall).toFixed(2)}
            width={3}
            height={tall.toFixed(2)}
            fill={now ? '#ffb347' : '#e9e4d8'}
            opacity={now ? 1 : 0.55}
          />
        );
      })}
    </svg>
  );
};

export const StepBack = ({
  years,
  onClick,
  ref,
}: {
  years: ShelfYear[];
  onClick: () => void;
  ref?: React.Ref<HTMLButtonElement>;
}): React.JSX.Element | null => {
  const total = years.reduce((sum, year) => sum + year.finished, 0);
  if (total === 0) return null;
  const first = years[0]?.year;
  return (
    <button
      ref={ref}
      type="button"
      data-step-back
      onClick={onClick}
      aria-label={`Step back to see the whole bookcase: all ${total} games finished since ${first}`}
      className={cn(
        'inline-flex items-end gap-2 rounded-[2px] border border-[#8a6a37] bg-[#090c0e] pt-0.5 pr-2.25 pb-0.5 pl-1.75 font-osd text-[18px] leading-none text-bone',
        'hover:border-phosphor hover:text-phosphor focus-visible:border-phosphor focus-visible:text-phosphor',
        focusRing,
      )}
    >
      <Skyline years={years} />
      <span>Step back: all {total}</span>
    </button>
  );
};
