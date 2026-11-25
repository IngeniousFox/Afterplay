import { cn } from '@/lib/utils';
import type { Bookcase, BookcaseBook } from '../../../../../shared/domain/home/bookcase';
import { useImageSrc } from '../../../hooks/useImageSrc';
import { focusRing } from '../../shell/controls';
import { BookTrigger, type BookTipHandle } from './BookTip';
import {
  ageOf,
  bookKey,
  bookLabel,
  floorHeight,
  floorShift,
  isGold,
  stepMs,
  yearLine,
} from './bookcaseWords';
import type { useRoving } from './useRoving';

// IN TOWERS: las mismas cajas tumbadas, una torre por año, la primera
// terminada abajo y un piso por juego, tan alto como sus horas a media escala
// (TOWER_PX_PER_HOUR). Un año vacío es un solar con contorno discontinuo. Bajo
// cada torre, en la tabla del suelo, el año con sus cajas y sus horas: clic, y
// el año se enseña en las baldas.

type Roving = ReturnType<typeof useRoving>;

const Floor = ({
  book,
  col,
  index,
  handle,
  roving,
  rise,
  onBook,
}: {
  book: BookcaseBook;
  col: number;
  index: number;
  handle: BookTipHandle;
  roving: Roving;
  rise: boolean;
  onBook: (book: BookcaseBook) => void;
}): React.JSX.Element => {
  const art = useImageSrc(book.coverUrl, 'covers');
  const height = floorHeight(book.hours);
  const key = bookKey(book);
  return (
    <BookTrigger handle={handle} book={book}>
      <button
        type="button"
        data-floor={book.key}
        data-col={col}
        data-rove={key}
        tabIndex={roving.tabIndexOf(key)}
        aria-label={bookLabel(book)}
        onClick={() => onBook(book)}
        style={{ height, left: floorShift(index), '--i': index } as React.CSSProperties}
        className={cn(
          'relative mx-auto block w-full max-w-[108px] flex-none border-0 bg-[#232b30] p-0',
          'transition-[translate] duration-160 ease-out hover:z-2 hover:-translate-x-1.5 focus-visible:z-2 focus-visible:-translate-x-1.5 motion-reduce:transition-none',
          'after:pointer-events-none after:absolute after:inset-0',
          height < 3
            ? ''
            : book.emulated
              ? 'after:shadow-[inset_8px_0_0_#58636a,inset_-8px_0_0_#58636a,inset_0_1px_0_rgb(255_255_255/0.22),inset_0_-1px_0_rgb(0_0_0/0.65)]'
              : 'after:shadow-[inset_0_1px_0_rgb(255_255_255/0.22),inset_0_-1px_0_rgb(0_0_0/0.65),inset_5px_0_0_rgb(0_0_0/0.3)]',
          isGold(book) &&
            'before:absolute before:inset-y-0 before:left-0 before:z-1 before:w-1.25 before:bg-[#e3bb62]',
          rise &&
            'motion-safe:animate-[afterplay-bookcase-drop_0.42s_cubic-bezier(.2,.8,.3,1)_backwards] motion-safe:[animation-delay:calc(var(--i)*var(--step))]',
          focusRing,
        )}
      >
        {art && (
          <img
            src={art}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            className="pointer-events-none absolute inset-0 size-full object-cover"
          />
        )}
      </button>
    </BookTrigger>
  );
};

export const BookTowers = ({
  bookcase,
  handle,
  roving,
  rise,
  onBook,
  onYear,
}: {
  bookcase: Bookcase;
  handle: BookTipHandle;
  roving: Roving;
  /** Los pisos caen en orden al abrir la vista. */
  rise: boolean;
  onBook: (book: BookcaseBook) => void;
  onYear: (year: number) => void;
}): React.JSX.Element => {
  const { years, books } = bookcase;
  const columns = { gridTemplateColumns: `repeat(${years.length}, minmax(0, 1fr))` };
  // Con muchos años las columnas no dan para el detalle: el año corto y nada más.
  const compact = years.length > 16;
  const step = stepMs(books.length, 10);
  return (
    <div className="flex flex-col">
      <div
        role="group"
        aria-label="In towers"
        data-lots
        {...roving.containerProps}
        style={{ ...columns, '--step': `${step}ms` } as React.CSSProperties}
        className={cn(
          'relative isolate grid min-h-[180px] items-end gap-x-[clamp(2px,1.1cqw,16px)] px-6.5 pt-5.5',
          'before:pointer-events-none before:absolute before:inset-0 before:-z-1 before:bg-[radial-gradient(52%_78%_at_97%_100%,rgb(255_179_71/0.2),transparent_70%)]',
        )}
      >
        {years.map((year, col) => {
          const floors = books
            .map((book, index) => ({ book, index }))
            .filter(({ book }) => book.year === year.year);
          return floors.length > 0 ? (
            <div
              key={year.year}
              data-lot={year.year}
              style={{ '--age': ageOf(years, year.year).toFixed(2) } as React.CSSProperties}
              className={cn(
                'flex min-w-0 flex-col-reverse transition-[filter] duration-200 ease-out motion-reduce:transition-none',
                'saturate-[calc(1-var(--age)*0.36)] brightness-[calc(1-var(--age)*0.3)] focus-within:filter-none hover:filter-none',
              )}
            >
              {floors.map(({ book, index }) => (
                <Floor
                  key={book.key}
                  book={book}
                  col={col}
                  index={index}
                  handle={handle}
                  roving={roving}
                  rise={rise}
                  onBook={onBook}
                />
              ))}
            </div>
          ) : (
            <div
              key={year.year}
              data-lot={year.year}
              data-empty-lot
              className="h-[9px] min-w-0 border border-b-0 border-dashed border-bone/35"
            />
          );
        })}
      </div>
      <div
        style={columns}
        className={cn(
          // El suelo de tablas en el que se apoyan las torres.
          'relative z-2 grid gap-x-[clamp(2px,1.1cqw,16px)] px-6.5 pt-[11px] pb-[9px]',
          '[background:repeating-linear-gradient(90deg,rgb(0_0_0/0.45)_0_1px,transparent_1px_152px),linear-gradient(180deg,#7a6850_0_1px,#473b2e_1px_4px,#2c251d_4px,#1e1914)]',
        )}
      >
        {years.map((year) => (
          <button
            key={year.year}
            type="button"
            data-lot-label={year.year}
            aria-label={`${year.year}: ${yearLine(year)}. Show it on the shelves`}
            onClick={() => onYear(year.year)}
            className={cn(
              'group flex min-w-0 flex-col items-center gap-0.5 rounded-xs border-0 bg-transparent p-0 text-center text-[12.5px] leading-[1.2] font-medium text-[#c0b39d]',
              focusRing,
            )}
          >
            <b className="font-display text-[21px] leading-none font-bold tracking-[0.03em] text-phosphor group-hover:text-bone group-focus-visible:text-bone">
              {compact ? `’${String(year.year).slice(2)}` : year.year}
            </b>
            {!compact && (
              <>
                <span>
                  {year.count > 0
                    ? `${year.count} ${year.count === 1 ? 'box' : 'boxes'}`
                    : 'nothing'}
                </span>
                <span>{year.count > 0 ? `${Math.round(year.hours)} h` : 'finished'}</span>
              </>
            )}
          </button>
        ))}
      </div>
    </div>
  );
};
