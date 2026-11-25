import { cn } from '@/lib/utils';
import type {
  Bookcase,
  BookcaseBook,
  BookcaseYear,
} from '../../../../../shared/domain/home/bookcase';
import { focusRing } from '../../shell/controls';
import { Spine } from '../shelf/Spine';
import { BookTrigger, type BookTipHandle } from './BookTip';
import {
  ageOf,
  bookKey,
  bookLabel,
  isGold,
  shelfRun,
  stepMs,
  yearKey,
  yearLine,
} from './bookcaseWords';
import type { useRoving } from './useRoving';

// ON THE SHELVES: una sola tira de lomos en el orden en que se terminaron, a la
// misma escala que Home, que salta de balda cuando no cabe. Cada pieza mide
// una balda exacta de alto (`ROW`), así que las baldas son un fondo que se
// repite cada ROW + BOARD píxeles. Una pestaña vertical por año (los vacíos en
// gris) pegada al primer lomo que la sigue, y al final, el hueco de lo próximo.

// La balda: 164 px de hueco y 27 de tabla. Los números del fondo (164, 169,
// 191) salen de aquí; si cambian, cambia también la clase del fondo.
const ROW = 164;
const SPINE_HEIGHT = Math.round(ROW * 0.915);
const EMULATED_HEIGHT = Math.round(ROW * 0.74);

type Roving = ReturnType<typeof useRoving>;

const YearTab = ({
  year,
  roving,
  onYear,
}: {
  year: BookcaseYear;
  roving: Roving;
  onYear: (year: number) => void;
}): React.JSX.Element => (
  <button
    type="button"
    data-year-tab={year.year}
    data-rove={yearKey(year.year)}
    tabIndex={roving.tabIndexOf(yearKey(year.year))}
    aria-label={`${year.year}: ${yearLine(year)}`}
    onClick={() => onYear(year.year)}
    className={cn(
      'relative mx-0.75 h-[164px] w-[21px] flex-none rounded-t-[3px] border-0 pt-1.75 text-left',
      'bg-[linear-gradient(90deg,#0a0d0f,#141a1d)] shadow-[inset_0_0_0_1px_rgb(233_228_216/0.18)]',
      'font-osd text-[19px] leading-[21px] [writing-mode:vertical-rl]',
      year.count > 0 ? 'text-phosphor' : 'text-[#7d8589]',
      'hover:text-bone focus-visible:text-bone',
      focusRing,
    )}
  >
    {year.year}
  </button>
);

export const BookShelves = ({
  bookcase,
  handle,
  roving,
  sweep,
  out,
  onBook,
  onYear,
  ref,
}: {
  bookcase: Bookcase;
  handle: BookTipHandle;
  roving: Roving;
  /** Los lomos «cogen la luz» en orden al abrir la vista. */
  sweep: boolean;
  /** El año que se buscó: sus lomos dan un paso al frente un momento. */
  out: number | null;
  onBook: (book: BookcaseBook) => void;
  onYear: (year: number) => void;
  ref?: React.Ref<HTMLDivElement>;
}): React.JSX.Element => {
  const { items, trailing } = shelfRun(bookcase);
  const step = stepMs(bookcase.books.length, 9);

  const spine = (book: BookcaseBook, index: number): React.JSX.Element => {
    const key = bookKey(book);
    return (
      <BookTrigger key={key} handle={handle} book={book}>
        <Spine
          title={book.title}
          coverUrl={book.coverUrl}
          hours={book.hours}
          height={book.emulated ? EMULATED_HEIGHT : SPINE_HEIGHT}
          emulated={book.emulated}
          data-book={book.key}
          data-year={book.year}
          data-out={out === book.year ? '' : undefined}
          data-rove={key}
          tabIndex={roving.tabIndexOf(key)}
          aria-label={bookLabel(book)}
          onClick={() => onBook(book)}
          className={cn(
            // Los lomos pierden color con los años; señalarlos se lo devuelve.
            'saturate-[calc(1-var(--age)*0.34)] brightness-[calc(1-var(--age)*0.26)]',
            'hover:filter-none focus-visible:filter-none data-out:-translate-y-2 data-out:filter-none',
            isGold(book) &&
              'before:absolute before:inset-x-0 before:top-2.25 before:z-1 before:h-0.75 before:bg-[linear-gradient(90deg,#f3d488,#c9973a)]',
            sweep &&
              'motion-safe:animate-[afterplay-bookcase-catch_0.55s_ease-out_backwards] motion-safe:[animation-delay:calc(var(--i)*var(--step))]',
          )}
          style={
            {
              marginTop: ROW - (book.emulated ? EMULATED_HEIGHT : SPINE_HEIGHT),
              '--age': ageOf(bookcase.years, book.year).toFixed(2),
              '--i': index,
            } as React.CSSProperties
          }
        />
      </BookTrigger>
    );
  };

  return (
    <div
      ref={ref}
      role="group"
      aria-label="On the shelves"
      data-cases
      {...roving.containerProps}
      style={{ '--step': `${step}ms` } as React.CSSProperties}
      className={cn(
        'relative flex flex-wrap items-end gap-x-px gap-y-[27px] px-6.5 pb-[27px]',
        'bg-[linear-gradient(180deg,rgb(0_0_0/0.45),transparent_24px,transparent_164px,#303a40_164px,#303a40_169px,#232b30_169px,#1a2125_191px)] bg-size-[100%_191px] bg-repeat-y',
        'before:pointer-events-none before:absolute before:inset-0 before:bg-[radial-gradient(34%_44%_at_92%_100%,rgb(255_179_71/0.1),transparent_72%)]',
      )}
    >
      {items.map(({ tabs, book, index }) =>
        tabs.length > 0 ? (
          <span key={bookKey(book)} className="flex flex-none items-end gap-px">
            {tabs.map((year) => (
              <YearTab key={year.year} year={year} roving={roving} onYear={onYear} />
            ))}
            {spine(book, index)}
          </span>
        ) : (
          spine(book, index)
        ),
      )}
      <span className="flex min-w-[150px] flex-[1_1_150px] items-end">
        {trailing.map((year) => (
          <YearTab key={year.year} year={year} roving={roving} onYear={onYear} />
        ))}
        <span className="flex h-[164px] min-w-0 flex-1 items-end pb-2 pl-3.5 font-osd text-[17px] leading-[1.1] text-[#7d8589]">
          room for whatever comes off the pile next
        </span>
      </span>
    </div>
  );
};
