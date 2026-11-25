import { useLayoutEffect, useRef } from 'react';
import { cn } from '@/lib/utils';
import { focusRing } from '../../shell/controls';
import {
  SHELF_PX_PER_HOUR,
  type ShelfDust,
  type ShelfFinished,
  type ShelfYear,
} from '../../../../../shared/domain/home/shelf';
import { EmptyLine, PieceTip } from './parts';
import { artStyle, pieceProps, useArt, zoneClass, type PieceHandlers } from './pieces';
import { Spine } from './Spine';
import { dayMonth, hm } from './words';

// LA BALDA DEL MEDIO: a la izquierda lo terminado este año (un lomo por
// partida, en orden, con el hueco de los días que quedan), a la derecha lo
// que coge polvo (losas tumbadas con la tira discontinua de lo que faltaba).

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

const COBWEB = (
  <svg
    viewBox="0 0 74 74"
    fill="none"
    stroke="#e9e4d8"
    strokeWidth="1"
    aria-hidden
    className="pointer-events-none absolute top-0 -right-6.5 size-[74px] opacity-20"
  >
    <path d="M74 0 L0 22 M74 0 L18 48 M74 0 L44 70 M74 0 L68 74" />
    <path d="M52 7 Q52 18 60 22 Q64 30 72 30 M30 13 Q34 30 46 36 Q52 50 70 52 M10 19 Q18 42 32 50 Q42 66 67 70" />
  </svg>
);

// El polvo: un ruido claro que se posa encima, como en la maqueta.
const dustNoise =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='140' height='90'><filter id='d'><feTurbulence type='fractalNoise' baseFrequency='.75' numOctaves='1' seed='7'/><feColorMatrix values='0 0 0 0 .92  0 0 0 0 .9  0 0 0 0 .85  0 0 0 7 -4.2'/></filter><rect width='140' height='90' filter='url(%23d)'/></svg>\")";

const DustSlab = ({
  dust,
  handlers,
}: {
  dust: ShelfDust;
  handlers: PieceHandlers;
}): React.JSX.Element => {
  const art = useArt(dust.coverUrl);
  const piece = { place: 'dust', item: dust } as const;
  const sliver = dust.missing > 0 ? Math.max(2, Math.round(dust.missing * SHELF_PX_PER_HOUR)) : 0;
  return (
    <PieceTip piece={piece} shelf={handlers.shelf}>
      <button
        type="button"
        aria-label={`${dust.title}, gathering dust`}
        {...pieceProps(piece, handlers)}
        className={cn(
          'relative flex flex-none flex-col justify-center gap-px overflow-visible rounded-[2px] border-0 bg-[#1b2226] px-2.5 text-left text-bone',
          'shadow-[inset_0_0_0_1px_rgb(233_228_216/0.1),inset_0_2px_0_rgb(233_228_216/0.2)] transition-[translate] duration-160 ease-out',
          'hover:-translate-x-1.5 focus-visible:-translate-x-1.5 motion-reduce:transition-none',
          focusRing,
        )}
        style={{
          height: Math.max(30, Math.round(dust.hours * SHELF_PX_PER_HOUR)),
          marginTop: sliver + 5,
        }}
      >
        <i
          aria-hidden
          className="absolute inset-0 rounded-[inherit] bg-cover bg-center bg-no-repeat brightness-[.42] saturate-[.25]"
          style={artStyle(art)}
        />
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            backgroundImage: `linear-gradient(180deg, rgb(233 228 216 / 0.16), rgb(233 228 216 / 0.03) 55%), ${dustNoise}`,
          }}
        />
        {sliver > 0 && (
          <u
            aria-hidden
            className="absolute right-0 bottom-full left-0 rounded-t-[2px] border border-b-0 border-dashed border-bone/50"
            style={{ height: sliver }}
          />
        )}
        <b className="relative z-1 text-[13px] leading-[1.15] font-semibold">{dust.title}</b>
        <em className="relative z-1 font-osd text-[16px] leading-none text-phosphor not-italic">
          {dust.missing > 0 ? `${hm(dust.missing)} from the credits` : 'set down'}
        </em>
      </button>
    </PieceTip>
  );
};

const DustCorner = ({
  dust,
  handlers,
}: {
  dust: ShelfDust[];
  handlers: PieceHandlers;
}): React.JSX.Element => (
  <div
    data-zone="dust"
    className={cn(
      'relative flex w-[clamp(176px,23cqw,232px)] flex-none flex-col justify-end self-stretch pt-3.5',
      zoneClass,
    )}
  >
    {COBWEB}
    {dust.length > 0 ? (
      dust.map((item) => <DustSlab key={item.id} dust={item} handlers={handlers} />)
    ) : (
      <EmptyLine className="self-auto pb-2 text-small">
        No dust. What you set down near the credits waits here.
      </EmptyLine>
    )}
  </div>
);

export const YearRow = ({
  finished,
  dust,
  handlers,
}: {
  finished: ShelfFinished;
  dust: ShelfDust[];
  handlers: PieceHandlers;
}): React.JSX.Element => (
  <div className="@container relative isolate flex min-h-[180px] min-w-0 items-end gap-6.5 px-6.5 pt-4 before:pointer-events-none before:absolute before:inset-0 before:-z-1 before:bg-[linear-gradient(180deg,rgb(0_0_0/0.16),rgb(0_0_0/0.36))]">
    <FinishedRun finished={finished} handlers={handlers} />
    <DustCorner dust={dust} handlers={handlers} />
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
