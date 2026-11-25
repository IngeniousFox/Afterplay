import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { SHELF_PX_PER_HOUR } from '../../../../../shared/domain/home/shelf';
import { TOWER_PX_PER_HOUR, type BookcaseBook } from '../../../../../shared/domain/home/bookcase';
import { buttonSize, ghostButtonClass } from '../../shell/controls';
import { SegmentedControl } from '../../ui/segmented-control';
import { BoxDialog } from '../shelf/BoxDialog';
import { EmptyLine } from '../shelf/parts';
import { useBookcase } from '../shelf/useBookcase';
import { BookShelves } from './BookShelves';
import { BookTip } from './BookTip';
import { BookTowers } from './BookTowers';
import {
  bookKey,
  describeBook,
  shelvesCaption,
  towersCaption,
  yearKey,
  yearStatus,
} from './bookcaseWords';
import { useRoving } from './useRoving';

// EL MUEBLE ENTERO («Step back» desde la estantería de Home): todo lo que has
// terminado, en dos disposiciones. En las baldas, una tira de lomos en el
// orden en que se terminaron a la misma escala que Home; en torres, las mismas
// cajas tumbadas, una torre por año. Nada lleva etiqueta: la caja corta y gris
// es un juego emulado, la línea dorada son todos los logros, un juego
// terminado dos veces sale dos veces y los lomos pierden color con los años.
//
// Se carga con import dinámico desde Home: ni su código ni sus datos (los
// hechos de Stats, `useBookcase`) cuentan en el arranque. Cambiar de
// disposición no vuelve a pedir nada.

type Arrangement = 'shelves' | 'towers';

const ARRANGEMENTS = [
  { value: 'shelves', label: 'On the shelves' },
  { value: 'towers', label: 'In towers' },
] as const;

const HINT: Record<Arrangement, string> = {
  shelves: 'Everything you finished, in order. Point at a box, or click one to turn it over.',
  towers: 'One tower a year, one floor a game. Click a year to find it on the shelves.',
};

// La barra de escala: diez horas de ancho en las baldas, veinte de alto en las torres.
const SHELF_SCALE_PX = Math.round(10 * SHELF_PX_PER_HOUR);
const TOWER_SCALE_PX = Math.round(20 * TOWER_PX_PER_HOUR);

const ghostClass = cn(ghostButtonClass, buttonSize.md, 'border border-dashed border-line-strong');

export const Bookcase = ({
  onBack,
  backRef,
}: {
  onBack: () => void;
  backRef?: React.Ref<HTMLButtonElement>;
}): React.JSX.Element => {
  const { bookcase, isLoading } = useBookcase(true);
  const [now] = useState(() => Date.now());
  const [arrangement, setArrangement] = useState<Arrangement>('shelves');
  // Cada vez que se abre una vista (o se pide otra vez), las cajas se encienden
  // o se apilan en orden: `run` remonta la vista y vuelve a lanzar la animación.
  const [run, setRun] = useState(0);
  const [animate, setAnimate] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [out, setOut] = useState<number | null>(null);
  const [box, setBox] = useState<{ book: BookcaseBook; open: boolean } | null>(null);
  const handle = useMemo(() => TooltipPrimitive.createHandle<BookcaseBook>(), []);
  const shelvesRef = useRef<HTMLDivElement>(null);
  const pendingYear = useRef<number | null>(null);

  const books = bookcase?.books ?? [];
  // Un punto de tabulación por vista (cada una recuerda la última caja).
  const firstKey = books[0] ? bookKey(books[0]) : null;
  const shelvesRoving = useRoving('flow', firstKey);
  const towersRoving = useRoving('towers', firstKey);

  const show = (next: Arrangement): void => {
    setArrangement(next);
    setAnimate(true);
    setRun((n) => n + 1);
    setMessage(null);
  };

  // Buscar un año (desde su pestaña o desde la tabla de las torres): se enseña
  // en las baldas, centrado, y sus lomos dan un paso al frente un momento.
  const pickYear = (year: number): void => {
    if (!bookcase) return;
    if (arrangement !== 'shelves') {
      setArrangement('shelves');
      setAnimate(false);
      setRun((n) => n + 1);
    }
    pendingYear.current = year;
    setOut(year);
    setMessage(yearStatus(bookcase, year));
  };

  useEffect(() => {
    const year = pendingYear.current;
    if (year === null || arrangement !== 'shelves') return;
    pendingYear.current = null;
    const tab = shelvesRef.current?.querySelector<HTMLElement>(`[data-year-tab="${year}"]`);
    if (!tab) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    shelvesRoving.focusKey(shelvesRef.current, yearKey(year));
    tab.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
  });

  useEffect(() => {
    if (out === null) return;
    const timer = setTimeout(() => setOut(null), 1_800);
    return () => clearTimeout(timer);
  }, [out]);

  const caption = bookcase
    ? arrangement === 'shelves'
      ? shelvesCaption(bookcase)
      : towersCaption(bookcase)
    : null;
  const empty = bookcase !== null && books.length === 0;
  const told = box ? describeBook(box.book, now) : null;
  const status = isLoading
    ? 'Putting the boxes up…'
    : empty
      ? null
      : (message ?? HINT[arrangement]);

  return (
    <>
      <section
        aria-label="The bookcase"
        data-bookcase
        aria-busy={isLoading || undefined}
        className="@container relative isolate flex min-h-0 flex-[1_0_auto] flex-col bg-[linear-gradient(180deg,#131a1d,#0b0f11)] select-none"
      >
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-6.5 gap-y-3 px-6.5 pt-5 pb-4.5">
          <div>
            <h2 className="font-display text-[32px] leading-none font-bold text-bone">
              The bookcase
            </h2>
            {/* Dos renglones reservados mientras llegan los datos: sin saltos. */}
            <p className="mt-2 min-h-[2.9em] max-w-[92ch] text-[13.5px] leading-[1.45] text-dust">
              {caption && caption.lead && (
                <>
                  <b className="font-semibold text-bone">{caption.lead}</b> {caption.rest}
                </>
              )}
              {empty &&
                'Nothing finished yet. When the credits roll on a game in your hands, its box goes up here.'}
            </p>
            {bookcase && bookcase.undated > 0 && (
              <p data-undated className="mt-1 text-[13.5px] leading-[1.45] text-dust">
                {bookcase.undated === 1
                  ? '1 finished game has no date, so it has no place here.'
                  : `${bookcase.undated} finished games have no date, so they have no place here.`}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2.5">
            {!empty && (
              <SegmentedControl
                aria-label="How the boxes are arranged"
                value={arrangement}
                options={ARRANGEMENTS}
                onChange={(next) => {
                  if (next !== arrangement) show(next);
                }}
              />
            )}
            <button ref={backRef} type="button" onClick={onBack} className={ghostClass}>
              Back to tonight
            </button>
          </div>
        </div>

        {arrangement === 'shelves' && (
          <div className="relative z-2 h-3 bg-[linear-gradient(180deg,#303a40_0_5px,#232b30_5px,#1a2125_100%)]" />
        )}

        {!bookcase ? (
          // Cargando: tres baldas vacías del mismo alto que las de verdad.
          <div
            aria-hidden
            className="h-[573px] bg-[linear-gradient(180deg,rgb(0_0_0/0.45),transparent_24px,transparent_164px,#303a40_164px,#303a40_169px,#232b30_169px,#1a2125_191px)] bg-size-[100%_191px] bg-repeat-y"
          />
        ) : empty ? (
          <div className="flex h-[191px] items-end bg-[linear-gradient(180deg,rgb(0_0_0/0.45),transparent_24px,transparent_164px,#303a40_164px,#303a40_169px,#232b30_169px,#1a2125_191px)] px-6.5 pb-[35px]">
            <EmptyLine className="max-w-none self-auto">
              Finish a game and its spine stands here, as thick as the hours it took.
            </EmptyLine>
          </div>
        ) : arrangement === 'shelves' ? (
          <BookShelves
            key={`shelves-${run}`}
            ref={shelvesRef}
            bookcase={bookcase}
            handle={handle}
            roving={shelvesRoving}
            sweep={animate}
            out={out}
            onBook={(book) => setBox({ book, open: true })}
            onYear={pickYear}
          />
        ) : (
          <BookTowers
            key={`towers-${run}`}
            bookcase={bookcase}
            handle={handle}
            roving={towersRoving}
            rise={animate}
            onBook={(book) => setBox({ book, open: true })}
            onYear={pickYear}
          />
        )}

        {!empty && (
          <div className="flex flex-wrap items-center gap-x-6.5 gap-y-2.5 px-6.5 pt-3.25 pb-3.5">
            <p className="flex items-center gap-2.25 font-osd text-[17px] leading-none text-dust">
              {arrangement === 'shelves' ? (
                <>
                  <i
                    aria-hidden
                    className="h-[18px] border-x border-t-[3px] border-dust"
                    style={{ width: SHELF_SCALE_PX }}
                  />
                  this wide is 10 hours of yours, as on Home
                </>
              ) : (
                <>
                  <i
                    aria-hidden
                    className="w-[18px] border-y border-l-[3px] border-dust"
                    style={{ height: TOWER_SCALE_PX }}
                  />
                  this tall is 20 hours: half the scale of the shelves, so the tallest year fits
                </>
              )}
            </p>
            <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-1.5 p-0 font-osd text-[17px] leading-none text-dust">
              <li className="flex items-end gap-1.75">
                <i
                  aria-hidden
                  className="h-[15px] w-3 rounded-t-[3px] bg-[#323d43] shadow-[inset_0_5px_0_#58636a]"
                />
                emulated
              </li>
              <li className="flex items-end gap-1.75">
                <i
                  aria-hidden
                  className="h-[18px] w-3 bg-[#323d43] shadow-[inset_0_4px_0_#323d43,inset_0_7px_0_#e3bb62]"
                />
                every achievement
              </li>
              <li className="flex items-end gap-1.75">
                <i
                  aria-hidden
                  className="h-[18px] w-3 bg-[#323d43] opacity-45 shadow-[inset_1px_0_0_rgb(255_255_255/0.16)]"
                />
                faded with the years
              </li>
            </ul>
            <button
              type="button"
              data-replay
              disabled={!bookcase}
              onClick={() => {
                setAnimate(true);
                setRun((n) => n + 1);
              }}
              className={cn(ghostClass, 'ml-auto motion-reduce:hidden')}
            >
              {arrangement === 'shelves' ? 'Light it again' : 'Build them again'}
            </button>
          </div>
        )}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 z-5 bg-(image:--grain) bg-size-[160px] opacity-12 mix-blend-overlay"
        />
      </section>
      <p
        data-bookcase-status
        aria-live="polite"
        className="sticky bottom-0 z-10 min-h-[34px] flex-none border-t border-line bg-cabinet px-5 pt-1.75 pb-1.25 font-osd text-[19px] leading-[1.15] text-phosphor"
      >
        {status}
      </p>
      <BookTip handle={handle} />
      {box && told && (
        <BoxDialog
          open={box.open}
          onOpenChange={(open) => {
            if (!open) setBox((current) => (current ? { ...current, open: false } : null));
          }}
          content={{
            coverUrl: box.book.coverUrl,
            where: told.where,
            title: box.book.title,
            blurb: told.blurb,
            specs: told.specs,
            link: told.link,
          }}
        />
      )}
    </>
  );
};

export default Bookcase;
