import { lazy, Suspense, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { focusRing } from '../../shell/controls';
import {
  PLUGGED_WINDOW_DAYS,
  type ShelfCartridge,
  type ShelfFinished,
  type ShelfUnplugged,
} from '../../../../../shared/domain/home/shelf';
import { EmptyLine, PieceTip, PlaceLabel, whenLoadedClass } from './parts';
import { artStyle, pieceProps, useArt, zoneClass, type PieceHandlers } from './pieces';
import { Spine } from './Spine';
import { finishedWhen, hm } from './words';

/** «3 Feb 2020». */
const dayMonthYear = (at: number): string =>
  new Date(at)
    .toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    .replace('Sept', 'Sep');

// LA BALDA DEL AÑO, bajo el alféizar: lo terminado este año, un lomo por
// partida y en orden, el hueco de los días que quedan y, al final, lo
// enchufado en su base (los infinitos, que no tienen créditos que alcanzar).
// En el canto, «Finished in <año>» y «Plugged in». El paso atrás al mueble
// entero es el mando fijo de Home (StepDial).

// Las alturas de los lomos varían un poco, como en una balda de verdad.
const spineHeight = (index: number): number => 150 - ((index * 7) % 4) * 6;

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

// La lista de los infinitos sin enchufar, aparte del arranque de Home (la
// misma pieza que el «+N» de las manos, que HandsBay ya pide al cargarse).
const PieceList = lazy(() =>
  import('./HandsMore').then((module) => ({ default: module.PieceList })),
);

/** «last on 3 Feb 2020», o que no tiene ninguna sesión medida. */
const lastPlayedDetail = (at: number | null): string =>
  at === null ? 'no timed session yet' : `last on ${dayMonthYear(at)}`;

/**
 * Los infinitos en curso que no están enchufados (P2-I1): solo se enchufan los
 * jugados hace poco, y los demás no salían en ninguna parte de Home. Un «+N»
 * a la vista los lista, y cada uno lleva a su ficha.
 */
const Unplugged = ({ unplugged }: { unplugged: ShelfUnplugged[] }): React.JSX.Element => {
  const navigate = useNavigate();
  return (
    <Suspense fallback={null}>
      <PieceList
        data-unplugged
        trigger={`+${unplugged.length}`}
        triggerLabel={`${unplugged.length} more endless games, not played lately`}
        triggerClassName={cn(
          'pointer-events-auto mb-2 ml-1 flex h-11 w-12 flex-none items-center justify-center self-end rounded-sm border border-line-strong bg-overlay/80 font-display text-lead font-bold text-bone hover:border-line-hover',
          focusRing,
        )}
        heading={`Endless, not played in the last ${PLUGGED_WINDOW_DAYS} days`}
        findLabel="Find an endless game"
        entries={unplugged.map((game) => ({
          id: game.id,
          title: game.title,
          detail: lastPlayedDetail(game.lastSessionAt),
        }))}
        onPick={(id) => navigate(`/games/${id}`)}
      />
    </Suspense>
  );
};

/** Lo enchufado, en su base al final de la balda del año. */
const Dock = ({
  plugged,
  unplugged,
  handlers,
}: {
  plugged: ShelfCartridge[];
  unplugged: ShelfUnplugged[];
  handlers: PieceHandlers;
}): React.JSX.Element | null => {
  if (plugged.length === 0 && unplugged.length === 0) return null;
  if (plugged.length === 0) {
    return (
      <div data-dock className="relative flex flex-none items-end">
        <Unplugged unplugged={unplugged} />
        <PlaceLabel right sub="none played lately">
          Plugged in
        </PlaceLabel>
      </div>
    );
  }
  return (
    <div data-dock className="relative flex flex-none items-end">
      <div className="relative">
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
      </div>
      {unplugged.length > 0 && <Unplugged unplugged={unplugged} />}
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
  // #958977 y no el #85796a de antes (TRA-H5): sobre el fondo del hueco
  // (--color-shelf-back #182124 → -lo #0e1416, oscurecido) daba 4.41:1; este,
  // el mismo tono un poco más claro, da 5.46:1 ahí y 4.78:1 aun sobre
  // --color-shelf-back sin oscurecer.
  return (
    <span
      ref={room}
      aria-hidden={!fits || undefined}
      className={cn(
        'min-w-0 flex-1 pb-2.25 text-[13.5px] leading-[1.25] text-[#958977] italic',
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
  unplugged = [],
  handlers,
}: {
  finished: ShelfFinished;
  plugged: ShelfCartridge[];
  unplugged?: ShelfUnplugged[];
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
                    aria-label={`${spine.title}, finished ${finishedWhen(spine.day, spine.precision)}`}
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
              {/* V19-M2-3: a finish dated after today stands here with its
                  date, but is not counted until it comes. */}
              {finished.finished} {finished.finished === 1 ? 'game' : 'games'},{' '}
              {Math.round(finished.hours)} hours
              {count > finished.finished && `, plus ${count - finished.finished} dated later`}
            </span>
          }
        >
          Finished in {finished.year}
        </PlaceLabel>
      </div>
      <Dock plugged={plugged} unplugged={unplugged} handlers={handlers} />
    </div>
  );
};
