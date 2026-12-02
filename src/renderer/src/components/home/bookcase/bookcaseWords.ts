import {
  TOWER_PX_PER_HOUR,
  type Bookcase,
  type BookcaseBook,
  type BookcaseYear,
} from '../../../../../shared/domain/home/bookcase';
import { versusUsual } from '../shelf/describe';
import { formatDayMonthYear, formatMonthYear } from '../../../../../shared/format';
import { hm, listWords, num, ordinal, usualWord } from '../shelf/words';

// LO QUE SE DICE Y CÓMO SE COLOCA EN EL MUEBLE ENTERO. Puro (sin React), para
// probarlo sin pintar nada: las frases de la maqueta (cabeceras, Tip, la caja
// dada la vuelta, la línea de estado) y la tira de las baldas con sus pestañas
// de año, que nunca se quedan solas al final de una balda.

const DAY_MS = 86_400_000;

// ── Fechas ───────────────────────────────────────────────────────────────────

/** «4 Sep 2024»; «Sep 2024» o «2024» si la fecha no sabe más (la fecha de la casa). */
export const bookDay = (book: Pick<BookcaseBook, 'day' | 'precision'>): string => {
  const date = new Date(book.day);
  if (book.precision === 'year') return String(date.getFullYear());
  if (book.precision === 'month') return formatMonthYear(date);
  return formatDayMonthYear(date);
};

/** «today», «12 days ago», «five months ago», «a year ago», «two years ago». */
export const agoWord = (day: number, now: number): string => {
  const days = Math.max(0, Math.round((now - day) / DAY_MS));
  if (days === 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 60) return `${days} days ago`;
  if (days < 365) return `${num(Math.round(days / 30.44))} months ago`;
  const years = Math.floor(days / 365.25);
  return years <= 1 ? 'a year ago' : `${num(years)} years ago`;
};

/** Las claves del foco itinerante (useRoving). */
export const bookKey = (book: BookcaseBook): string => `book:${book.key}`;
export const yearKey = (year: number): string => `year:${year}`;

// ── Cada caja ────────────────────────────────────────────────────────────────

/** El nombre accesible de una caja: «Night Ferry, finished 4 September 2024». */
export const bookLabel = (book: BookcaseBook): string => `${book.title}, finished ${bookDay(book)}`;

/** La segunda línea del Tip: «8h, finished 4 September 2024». */
export const bookTipLine = (book: BookcaseBook): string =>
  book.hours > 0 ? `${hm(book.hours)}, finished ${bookDay(book)}` : `finished ${bookDay(book)}`;

export const isGold = (book: BookcaseBook): boolean => book.achievements?.all === true;

/** La cara trasera de la caja (lo que el diálogo enseña). */
export const describeBook = (
  book: BookcaseBook,
  now: number,
): {
  where: string;
  blurb: string[];
  specs: { label: string; value: string }[];
  link: { label: string; to: string };
} => {
  // Una fecha posterior a hoy (P3-H12) se dice tal cual se tecleó, y por qué
  // está con este año; ni «today» ni un año suyo vacío por delante.
  const when = book.future
    ? `Finished ${book.precision === 'day' || book.precision === 'datetime' ? 'on' : 'in'} ${bookDay(book)}, as it was typed: a date still to come, so it stands with ${book.year}.`
    : book.precision === 'year'
      ? `Finished in ${book.year}.`
      : `Finished ${book.precision === 'month' ? 'in' : 'on'} ${bookDay(book)}, ${agoWord(book.day, now)}.`;
  const blurb = [
    book.hours > 0
      ? `${when} It took you ${hm(book.hours)}${versusUsual(book.hours, book.hltb, true)}.`
      : `${when} No hours were recorded for this playthrough.`,
  ];
  if (book.nth > 1) {
    blurb.push(
      `This is the ${ordinal(book.nth)} time you finished it. The first box is further back on the shelf.`,
    );
  }
  if (book.emulated) {
    blurb.push('You played it on an emulator, which is why it stands in a short grey case.');
  }
  if (isGold(book)) blurb.push('Every achievement unlocked: that is the gold line on its spine.');

  const specs: { label: string; value: string }[] = [];
  if (book.hours > 0) specs.push({ label: 'Played', value: hm(book.hours) });
  if (book.hltb !== null) specs.push({ label: 'Usual length', value: usualWord(book.hltb) });
  if (book.achievements) {
    specs.push({
      label: 'Achievements',
      value: `${book.achievements.unlocked} of ${book.achievements.total}`,
    });
  }
  return {
    where: `On the bookcase, ${book.year}`,
    blurb,
    specs,
    link: { label: 'Open game', to: `/games/${book.gameId}` },
  };
};

// ── Los años ─────────────────────────────────────────────────────────────────

/** «7 finished, 211 hours» o «nothing finished». */
export const yearLine = (year: BookcaseYear): string =>
  year.count > 0
    ? `${year.count} finished, ${Math.round(year.hours)} ${Math.round(year.hours) === 1 ? 'hour' : 'hours'}`
    : 'nothing finished';

/** La línea de estado al buscar un año: el más gordo de ese año, o que no hubo nada. */
export const yearStatus = (bookcase: Bookcase, year: number): string => {
  const ofYear = bookcase.books.filter((book) => book.year === year);
  const entry = bookcase.years.find((y) => y.year === year);
  if (!entry || ofYear.length === 0) return `${year}: nothing finished.`;
  const thickest = ofYear.reduce((a, b) => (b.hours > a.hours ? b : a));
  return ofYear.length === 1
    ? `${year}: ${yearLine(entry)}. ${thickest.title}, ${hm(thickest.hours)}.`
    : `${year}: ${yearLine(entry)}. The thickest is ${thickest.title}, ${hm(thickest.hours)}.`;
};

/** Cuánto ha perdido el color un año: 0 el último, 1 el primero. */
export const ageOf = (years: readonly BookcaseYear[], year: number): number => {
  const first = years[0]?.year ?? year;
  const last = years[years.length - 1]?.year ?? year;
  return last === first ? 0 : (last - year) / (last - first);
};

// ── Las cabeceras ────────────────────────────────────────────────────────────

const MONTH = (at: number): string => new Date(at).toLocaleDateString('en-GB', { month: 'long' });

/** La cabecera de las baldas: lo gordo en negrita y el resto detrás. */
export const shelvesCaption = (bookcase: Bookcase): { lead: string; rest: string } => {
  const { books } = bookcase;
  const first = books[0];
  if (!first) return { lead: '', rest: '' };
  const since =
    first.precision === 'year' ? String(first.year) : `${MONTH(first.day)} ${first.year}`;
  const lead = `${books.length} ${books.length === 1 ? 'box' : 'boxes'} since ${since}.`;
  const hours = Math.round(bookcase.hours);
  const parts = [
    `${hours.toLocaleString('en-US')} ${hours === 1 ? 'hour' : 'hours'} in the order you finished them, on the same scale as Home, so what you played back to back stands together.`,
  ];
  const emulated = books.filter((book) => book.emulated).length;
  const marks: string[] = [];
  if (emulated === 1) marks.push('The short grey case is the one you emulated');
  else if (emulated > 1) marks.push(`The short grey cases are the ${emulated} you emulated`);
  if (books.some(isGold)) {
    marks.push(
      marks.length ? 'a gold line means every achievement' : 'A gold line means every achievement',
    );
  }
  if (marks.length) parts.push(`${marks.join(', and ')}.`);
  return { lead, rest: parts.join(' ') };
};

/** La cabecera de las torres: el año más alto, el de más pisos y los solares. */
export const towersCaption = (bookcase: Bookcase): { lead: string; rest: string } => {
  const lead = 'The same boxes laid flat, one tower a year.';
  const parts = [
    'The first you finished is at the bottom and every floor is one game, as tall as the hours it took.',
  ];
  const full = bookcase.years.filter((year) => year.count > 0);
  if (full.length > 1) {
    const tallest = full.reduce((a, b) => (b.hours > a.hours ? b : a));
    const most = full.reduce((a, b) => (b.count > a.count ? b : a));
    parts.push(
      tallest.year === most.year
        ? `${tallest.year} is the tallest, at ${Math.round(tallest.hours)} hours and ${most.count} floors.`
        : `${tallest.year} is the tallest at ${Math.round(tallest.hours)} hours; ${most.year} has the most floors, ${most.count}.`,
    );
  }
  // A year whose tower holds only a finish dated later (V19-M2-3) is not empty:
  // that box stands there, it just does not count yet.
  const gaps = bookcase.years
    .filter((year) => !bookcase.books.some((book) => book.year === year.year))
    .map((year) => String(year.year));
  if (gaps.length) parts.push(`Nothing went up in ${listWords(gaps)}.`);
  return { lead, rest: parts.join(' ') };
};

// ── La tira de las baldas ────────────────────────────────────────────────────

/**
 * Una pieza de la tira: las pestañas de año que tocan antes (las de los años
 * vacíos también) van pegadas al primer lomo que las sigue, para que ninguna
 * se quede sola al final de una balda. Las de después del último lomo van con
 * el hueco del final.
 */
export type ShelfRunItem = { tabs: BookcaseYear[]; book: BookcaseBook; index: number };

export const shelfRun = (
  bookcase: Bookcase,
): { items: ShelfRunItem[]; trailing: BookcaseYear[] } => {
  const items: ShelfRunItem[] = [];
  let next = 0;
  bookcase.books.forEach((book, index) => {
    const tabs: BookcaseYear[] = [];
    while (next < bookcase.years.length && bookcase.years[next].year <= book.year) {
      tabs.push(bookcase.years[next]);
      next += 1;
    }
    items.push({ tabs, book, index });
  });
  return { items, trailing: bookcase.years.slice(next) };
};

// ── Las torres ───────────────────────────────────────────────────────────────

/** El alto de un piso: las horas a media escala, con un píxel para verlo. */
export const floorHeight = (hours: number): number =>
  Math.max(1, Math.round(hours * TOWER_PX_PER_HOUR));

// Cada piso un poco descolocado, como una pila de cajas de verdad.
const OFFSET = [0, 5, -3, 2, -2, 4, -4, 6, 0, -5, 3, -2, 4, -6, 2, -3, 5, 0, -4, 3];
export const floorShift = (index: number): number => OFFSET[index % OFFSET.length] / 2;

/**
 * El paso entre una caja y la siguiente al encenderlas o apilarlas, para que
 * todo el mueble tarde un segundo y medio como mucho (contando la última).
 */
export const stepMs = (count: number, each: number, fit = 1_000): number =>
  count <= 1 ? 0 : Math.min(each, fit / count);
