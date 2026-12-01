import { useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { focusRing } from '../../shell/controls';
import type {
  ShelfCartridge,
  ShelfFinished,
  ShelfYear,
} from '../../../../../shared/domain/home/shelf';
import { EmptyLine, PieceTip, PlaceLabel, whenLoadedClass } from './parts';
import { artStyle, pieceProps, useArt, zoneClass, type PieceHandlers } from './pieces';
import { Spine } from './Spine';
import { dayMonth, hm } from './words';

// LA BALDA DEL AÑO, bajo el alféizar: lo terminado este año, un lomo por
// partida y en orden, el hueco de los días que quedan y, al final, lo
// enchufado en su base (los infinitos, que no tienen créditos que alcanzar).
// En el canto, «Finished in <año>» con «Step back», y «Plugged in».

// Las alturas de los lomos varían un poco, como en una balda de verdad.
const spineHeight = (index: number): number => 150 - ((index * 7) % 4) * 6;

/** «Step back: all N»: cambia la escena por el mueble entero. */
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
        'pointer-events-auto ml-3 rounded-[3px] border border-bone/30 bg-[rgb(10_13_15/0.6)] px-2.25 pt-[3px] pb-1 text-[12.5px] leading-none font-semibold text-bone',
        'hover:border-phosphor hover:text-phosphor focus-visible:border-phosphor focus-visible:text-phosphor',
        focusRing,
      )}
    >
      Step back: all {total}
    </button>
  );
};

const Cartridge = ({
  cart,
  handlers,
}: {
  cart: ShelfCartridge;
  handlers: PieceHandlers;
}): React.JSX.Element => {
  const art = useArt(cart.coverUrl);
  const piece = { place: 'plugged', item: cart } as const;
  return (
    <PieceTip piece={piece} shelf={handlers.shelf}>
      <button
        type="button"
        aria-label={`${cart.title}, plugged in`}
        {...pieceProps(piece, handlers)}
        className={cn(
          'aspect-[78/96] w-[clamp(50px,6cqw,78px)] rounded-[7px_7px_2px_2px] border-0 px-1.75 pt-2.5 pb-4',
          'bg-[repeating-linear-gradient(180deg,rgb(0_0_0/0.3)_0_2px,transparent_2px_5px),linear-gradient(#4a555c,#343d43)] [background-size:100%_9px,auto] [background-position:top,0_0] bg-no-repeat',
          'shadow-[inset_0_1px_0_rgb(255_255_255/0.2),inset_0_-12px_0_#252c30] transition-[translate] duration-180 ease-out',
          'hover:-translate-y-1.25 focus-visible:-translate-y-1.25 motion-reduce:transition-none',
          focusRing,
        )}
      >
        <i
          className="block h-full w-full rounded-[2px] bg-[#111] bg-cover bg-center bg-no-repeat shadow-[inset_0_0_0_1px_rgb(0_0_0/0.45)]"
          style={artStyle(art)}
        />
      </button>
    </PieceTip>
  );
};

/** Lo enchufado, en su base al final de la balda del año. */
const Dock = ({
  plugged,
  handlers,
}: {
  plugged: ShelfCartridge[];
  handlers: PieceHandlers;
}): React.JSX.Element | null => {
  if (plugged.length === 0) return null;
  return (
    <div data-dock className="relative flex-none">
      <div className="flex items-end gap-1.5 px-2">
        {plugged.map((cart) => (
          <Cartridge key={cart.id} cart={cart} handlers={handlers} />
        ))}
      </div>
      <div className="relative -mt-2.5 flex gap-1.5 rounded-t-[4px] bg-[linear-gradient(#2c363b,#1b2125)] px-2 py-1.5 shadow-[inset_0_1px_0_rgb(255_255_255/0.1),6px_2px_8px_rgb(0_0_0/0.5)]">
        {/* Cada placa mide lo que su cartucho (el mismo `clamp`), y la
            duración de la casa («under 1m», «2h 30m») parte en dos renglones
            si no cabe, en vez de empujar los cartuchos. */}
        {plugged.map((cart) => (
          <span
            key={cart.id}
            className="w-[clamp(50px,6cqw,78px)] flex-none text-center text-[12.5px] leading-[1.15] font-semibold text-balance text-[#b4bbbd] tabular-nums"
          >
            <span
              aria-hidden
              className={cn(
                'mr-1.25 inline-block size-1.5 rounded-full align-[1px]',
                cart.light === 'lit'
                  ? 'bg-phosphor shadow-[0_0_7px_var(--color-phosphor)]'
                  : cart.light === 'warm'
                    ? 'bg-[#8a6a37]'
                    : 'bg-[#39444a]',
              )}
            />
            {hm(cart.hours)}
          </span>
        ))}
      </div>
      <PlaceLabel right sub="no credits to reach">
        Plugged in
      </PlaceLabel>
    </div>
  );
};

/** El hueco del resto del año, solo si cabe en una o dos líneas. */
const Room = ({ finished }: { finished: ShelfFinished }): React.JSX.Element => {
  const room = useRef<HTMLSpanElement>(null);
  const [fits, setFits] = useState(true);
  useLayoutEffect(() => {
    const element = room.current;
    if (!element) return;
    const check = (): void => {
      const lineHeight = parseFloat(getComputedStyle(element).lineHeight) || 17;
      const next = element.clientWidth >= 60 && element.scrollHeight <= lineHeight * 2 + 9 + 2;
      setFits((previous) => (previous === next ? previous : next));
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <span
      ref={room}
      aria-hidden={!fits || undefined}
      className={cn(
        'min-w-0 flex-1 pb-2.25 text-[13.5px] leading-[1.25] text-[#85796a] italic',
        !fits && 'invisible',
      )}
    >
      {finished.daysLeft > 0
        ? `room for the ${finished.daysLeft} days left in ${finished.year}`
        : `room for the last day of ${finished.year}`}
    </span>
  );
};

export const YearRow = ({
  finished,
  plugged,
  years,
  handlers,
  onStepBack,
  stepBackRef,
}: {
  finished: ShelfFinished;
  plugged: ShelfCartridge[];
  years: ShelfYear[];
  handlers: PieceHandlers;
  onStepBack: () => void;
  stepBackRef?: React.Ref<HTMLButtonElement>;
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
    <div className="flex h-full min-h-[176px] min-w-0 items-end gap-6.5 pt-4">
      <div
        data-zone="shelf"
        className={cn('relative flex min-w-0 flex-1 items-end gap-4 self-stretch', zoneClass)}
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
          <EmptyLine className="self-end pb-2.25">
            Nothing finished yet this year. Drag a game from your hands onto this shelf when the
            credits roll.
          </EmptyLine>
        )}
        {count > 0 && <Room finished={finished} />}
        <PlaceLabel
          sub={
            <span className={count === 0 ? whenLoadedClass : undefined}>
              {count} {count === 1 ? 'game' : 'games'}, {Math.round(finished.hours)} hours
            </span>
          }
          after={<StepBack ref={stepBackRef} years={years} onClick={onStepBack} />}
        >
          Finished in {finished.year}
        </PlaceLabel>
      </div>
      <Dock plugged={plugged} handlers={handlers} />
    </div>
  );
};
