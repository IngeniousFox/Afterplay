// QUÉ BLINDA: el mueble entero de Home. Las pestañas de año (también las de los
// años vacíos) van pegadas al primer lomo que las sigue y las de después del
// último, al hueco del final, así que ninguna se queda sola al final de una
// balda; la caja dada la vuelta dice el día, hace cuánto, las horas frente a lo
// habitual, la segunda vez, el emulador y los logros con los textos de la
// maqueta; las cabeceras cuentan bien los singulares, los solares y el año más
// alto; y las animaciones caben en un segundo y medio.
//
// QUÉ ES REAL Y QUÉ ES DOBLE: todo es real (funciones puras); el mueble sale de
// `buildBookcase` con una biblioteca sintética.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildBookcase,
  TOWER_PX_PER_HOUR,
  type Bookcase,
  type BookcaseGame,
} from '../../../../../../shared/domain/home/bookcase';
import { SHELF_PX_PER_HOUR } from '../../../../../../shared/domain/home/shelf';
import {
  agoWord,
  ageOf,
  bookLabel,
  bookTipLine,
  describeBook,
  floorHeight,
  shelfRun,
  shelvesCaption,
  stepMs,
  towersCaption,
  yearStatus,
} from '../bookcaseWords';

const at = (year: number, month: number, day: number): number =>
  new Date(year, month, day, 20).getTime();
const NOW = at(2026, 10, 25);

const game = (
  id: string,
  finished: { at: number; hours: number; platform?: string }[],
  patch: Partial<BookcaseGame> = {},
): BookcaseGame => ({
  id,
  title: id,
  coverUrl: null,
  hltbMain: 10,
  endless: false,
  achievements: [],
  playthroughs: finished.map((f, index) => ({
    id: `${id}-${index}`,
    platform: f.platform ?? 'PC',
    hours: f.hours,
    events: [{ type: 'completed', at: f.at, precision: 'datetime' }],
  })),
  ...patch,
});

// 2021 con dos, 2022 vacío, 2023 con uno emulado, 2024 con la segunda vez de
// «Echo» y todos sus logros, 2025 y 2026 vacíos.
const library = (): Bookcase =>
  buildBookcase({
    now: NOW,
    games: [
      game(
        'Echo',
        [
          { at: at(2021, 2, 4), hours: 12 },
          { at: at(2024, 8, 4), hours: 30 },
        ],
        { achievements: [{ unlocked: 20, total: 20 }] },
      ),
      game('Brine', [{ at: at(2021, 5, 1), hours: 4 }]),
      game('Cask', [{ at: at(2023, 1, 9), hours: 8, platform: 'Emulated' }], { hltbMain: 9 }),
    ],
  });

describe('mueble entero: la tira de las baldas', () => {
  it('las pestañas van con el primer lomo que las sigue; las del final, con el hueco', () => {
    const bookcase = library();
    const { items, trailing } = shelfRun(bookcase);
    assert.deepEqual(
      items.map((item) => [item.book.key, item.tabs.map((tab) => tab.year)]),
      [
        ['Echo-0', [2021]],
        ['Brine-0', []],
        ['Cask-0', [2022, 2023]],
        ['Echo-1', [2024]],
      ],
    );
    assert.deepEqual(
      trailing.map((tab) => tab.year),
      [2025, 2026],
    );
  });

  it('los años pierden color hacia atrás; las torres van a media escala', () => {
    const { years } = library();
    assert.equal(ageOf(years, 2026), 0);
    assert.equal(ageOf(years, 2021), 1);
    assert.equal(ageOf(years, 2024), 0.4);
    assert.equal(TOWER_PX_PER_HOUR, SHELF_PX_PER_HOUR / 2);
    assert.equal(floorHeight(20), 24);
    assert.equal(floorHeight(0.1), 1);
  });

  it('encender todo el mueble cabe en un segundo y medio', () => {
    assert.equal(stepMs(40, 9), 9);
    assert.equal(stepMs(400, 9), 2.5);
    assert.equal(stepMs(1, 9), 0);
  });
});

describe('mueble entero: lo que se dice', () => {
  it('cada caja se nombra con su título y su día', () => {
    const cask = library().books[2];
    assert.equal(bookLabel(cask), 'Cask, finished 9 Feb 2023');
    assert.equal(bookTipLine(cask), '8h, finished 9 Feb 2023');
  });

  it('la caja dada la vuelta: día, hace cuánto, horas, segunda vez, logros', () => {
    const echo = library().books[3];
    const told = describeBook(echo, NOW);
    assert.equal(told.where, 'On the bookcase, 2024');
    assert.deepEqual(told.blurb, [
      'Finished on 4 Sep 2024, two years ago. It took you 30h, about three times the usual 10.',
      'This is the second time you finished it. The first box is further back on the shelf.',
      'Every achievement unlocked: that is the gold line on its spine.',
    ]);
    assert.deepEqual(told.specs, [
      { label: 'Played', value: '30h' },
      { label: 'Usual length', value: '10 hours' },
      { label: 'Achievements', value: '20 of 20' },
    ]);
    assert.deepEqual(told.link, { label: 'Open game', to: '/games/Echo' });
  });

  it('emulado, y cerca de lo habitual', () => {
    const cask = library().books[2];
    assert.deepEqual(describeBook(cask, NOW).blurb, [
      'Finished on 9 Feb 2023, three years ago. It took you 8h, close to the usual 9.',
      'You played it on an emulator, which is why it stands in a short grey case.',
    ]);
  });

  it('hace cuánto: días, meses, años', () => {
    assert.equal(agoWord(NOW, NOW), 'today');
    assert.equal(agoWord(NOW - 86_400_000, NOW), 'yesterday');
    assert.equal(agoWord(NOW - 12 * 86_400_000, NOW), '12 days ago');
    assert.equal(agoWord(NOW - 150 * 86_400_000, NOW), 'five months ago');
    assert.equal(agoWord(NOW - 400 * 86_400_000, NOW), 'a year ago');
  });

  it('las cabeceras de las baldas y de las torres', () => {
    const bookcase = library();
    assert.deepEqual(shelvesCaption(bookcase), {
      lead: '4 boxes since March 2021.',
      rest: '54 hours in the order you finished them, on the same scale as Home, so what you played back to back stands together. The short grey case is the one you emulated, and a gold line means every achievement.',
    });
    assert.deepEqual(towersCaption(bookcase), {
      lead: 'The same boxes laid flat, one tower a year.',
      rest: 'The first you finished is at the bottom and every floor is one game, as tall as the hours it took. 2024 is the tallest at 30 hours; 2021 has the most floors, 2. Nothing went up in 2022, 2025 and 2026.',
    });
  });

  it('buscar un año: el más gordo, o que no hubo nada', () => {
    const bookcase = library();
    assert.equal(
      yearStatus(bookcase, 2021),
      '2021: 2 finished, 16 hours. The thickest is Echo, 12h.',
    );
    assert.equal(yearStatus(bookcase, 2023), '2023: 1 finished, 8 hours. Cask, 8h.');
    assert.equal(yearStatus(bookcase, 2022), '2022: nothing finished.');
  });

  // P3-H12: un final tecleado en 2030 no dice «today» ni inventa años vacíos.
  it('a finish dated in the future says its typed date and why it stands with this year', () => {
    const bookcase = buildBookcase({
      now: NOW,
      games: [
        game('Brine', [{ at: at(2025, 5, 1), hours: 4 }]),
        game('Later', [{ at: at(2030, 0, 1), hours: 1 }]),
      ],
    });
    const later = bookcase.books.find((book) => book.gameId === 'Later');
    assert.ok(later);
    assert.match(
      describeBook(later, NOW).blurb[0] ?? '',
      /^Finished on 1 Jan 2030, as it was typed: a date still to come, so it stands with 2026\. /,
    );
    assert.doesNotMatch(towersCaption(bookcase).rest, /Nothing went up/);
  });
});
