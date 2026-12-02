// QUÉ BLINDA: el mueble entero de Home. Una partida terminada es un libro, en
// orden de terminado; un juego terminado dos veces sale dos veces (la segunda,
// `nth: 2`); el año sale de la fecha LOCAL (00:10 del 1 de enero es del año
// nuevo); los años vacíos están; «emulado» sale de la plataforma jugada; los
// logros solo dicen «todos» cuando una MISMA fuente cuadra.
//
// QUÉ ES REAL Y QUÉ ES DOBLE: todo es real; `buildBookcase` es pura. Fechas en
// hora local, datos sintéticos.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  achievementsOf,
  buildBookcase,
  type BookcaseGame,
  type BookcasePlaythrough,
} from '../bookcase';

const at = (year: number, month: number, day: number, hour = 20, minute = 0): number =>
  new Date(year, month, day, hour, minute).getTime();
const dayStart = (ms: number): number => {
  const date = new Date(ms);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
};
const NOW = at(2026, 10, 25, 19, 37);

const playthrough = (
  id: string,
  completedAt: number | null,
  patch: Partial<BookcasePlaythrough> = {},
): BookcasePlaythrough => ({
  id,
  platform: 'PC',
  hours: 10,
  events:
    completedAt === null
      ? [{ type: 'started', at: at(2020, 0, 1), precision: 'day' }]
      : [
          { type: 'started', at: completedAt - 86_400_000 * 10, precision: 'day' },
          { type: 'completed', at: completedAt, precision: 'datetime' },
        ],
  ...patch,
});

const game = (patch: Partial<BookcaseGame> & { id: string }): BookcaseGame => ({
  title: patch.id,
  coverUrl: null,
  hltbMain: 8,
  endless: false,
  playthroughs: [],
  achievements: [],
  ...patch,
});

describe('buildBookcase', () => {
  it('un libro por partida terminada, de la más antigua a la más nueva, con su vez', () => {
    const bookcase = buildBookcase({
      now: NOW,
      games: [
        game({
          id: 'twice',
          playthroughs: [
            playthrough('twice:2', at(2023, 4, 2), { hours: 6 }),
            playthrough('twice:1', at(2021, 2, 1), { hours: 9 }),
          ],
        }),
        game({ id: 'once', playthroughs: [playthrough('once:1', at(2022, 6, 1), { hours: 4 })] }),
        game({ id: 'ongoing', playthroughs: [playthrough('ongoing:1', null)] }),
        game({ id: 'endless', endless: true, playthroughs: [playthrough('e:1', at(2022, 1, 1))] }),
      ],
    });
    assert.deepEqual(
      bookcase.books.map((book) => [book.key, book.nth, book.hours]),
      [
        ['twice:1', 1, 9],
        ['once:1', 1, 4],
        ['twice:2', 2, 6],
      ],
    );
    assert.equal(bookcase.hours, 19);
  });

  it('los años van del primero al actual, también los vacíos', () => {
    const bookcase = buildBookcase({
      now: NOW,
      games: [
        game({
          id: 'a',
          playthroughs: [
            playthrough('a:1', at(2022, 3, 3), { hours: 5 }),
            playthrough('a:2', at(2022, 8, 3), { hours: 7 }),
          ],
        }),
        game({ id: 'b', playthroughs: [playthrough('b:1', at(2024, 0, 3), { hours: 2 })] }),
      ],
    });
    assert.deepEqual(bookcase.years, [
      { year: 2022, count: 2, hours: 12 },
      { year: 2023, count: 0, hours: 0 },
      { year: 2024, count: 1, hours: 2 },
      { year: 2025, count: 0, hours: 0 },
      { year: 2026, count: 0, hours: 0 },
    ]);
  });

  // P3-H12: un «Beaten» tecleado el 1 de enero de 2030 pintaba 2027, 2028 y
  // 2029 como años vacíos y una torre de 2030. Los años llegan hasta hoy; el
  // final futuro está con este año y conserva su fecha tecleada.
  it('a finish dated in the future stands with this year and adds no empty years', () => {
    const typed = new Date(2030, 0, 1).getTime();
    const bookcase = buildBookcase({
      now: NOW,
      games: [
        game({ id: 'past', playthroughs: [playthrough('past:1', at(2025, 5, 1), { hours: 3 })] }),
        game({
          id: 'future',
          playthroughs: [
            playthrough('future:1', null, {
              hours: 1,
              events: [{ type: 'completed', at: typed, precision: 'day' }],
            }),
          ],
        }),
      ],
    });
    // V19-M2-3: it stands in this year's tower but is not counted in it.
    assert.deepEqual(
      bookcase.years.map((year) => [year.year, year.count, year.hours]),
      [
        [2025, 1, 3],
        [2026, 0, 0],
      ],
    );
    const future = bookcase.books.find((book) => book.key === 'future:1');
    assert.equal(future?.year, 2026);
    assert.equal(future?.future, true);
    assert.equal(future?.day, typed);
    assert.equal(bookcase.books.find((book) => book.key === 'past:1')?.future, false);
  });

  it('el día y el año son los LOCALES: el cruce de medianoche cambia de año', () => {
    const late = at(2024, 11, 31, 23, 50);
    const early = at(2025, 0, 1, 0, 10);
    const bookcase = buildBookcase({
      now: NOW,
      games: [
        game({ id: 'late', playthroughs: [playthrough('late:1', late)] }),
        game({ id: 'early', playthroughs: [playthrough('early:1', early)] }),
      ],
    });
    assert.deepEqual(
      bookcase.books.map((book) => [book.key, book.year, book.day]),
      [
        ['late:1', 2024, dayStart(late)],
        ['early:1', 2025, dayStart(early)],
      ],
    );
    assert.deepEqual(
      bookcase.years.slice(0, 2).map((year) => [year.year, year.count]),
      [
        [2024, 1],
        [2025, 1],
      ],
    );
  });

  it('una terminada sin fecha no tiene sitio: se cuenta aparte', () => {
    const bookcase = buildBookcase({
      now: NOW,
      games: [
        game({
          id: 'a',
          playthroughs: [
            playthrough('a:1', null, {
              events: [{ type: 'completed', at: at(2026, 0, 1), precision: 'unknown' }],
            }),
          ],
        }),
      ],
    });
    assert.deepEqual(bookcase.books, []);
    assert.deepEqual(bookcase.years, []);
    assert.equal(bookcase.undated, 1);
  });

  it('emulado sale de la plataforma jugada de la partida', () => {
    const bookcase = buildBookcase({
      now: NOW,
      games: [
        game({
          id: 'a',
          playthroughs: [
            playthrough('a:1', at(2024, 6, 1), { platform: 'Emulated' }),
            playthrough('a:2', at(2025, 6, 1), { platform: 'Steam' }),
          ],
        }),
      ],
    });
    assert.deepEqual(
      bookcase.books.map((book) => book.emulated),
      [true, false],
    );
  });

  it('la duración habitual y los logros del juego van en cada libro', () => {
    const bookcase = buildBookcase({
      now: NOW,
      games: [
        game({
          id: 'a',
          hltbMain: null,
          playthroughs: [playthrough('a:1', at(2024, 6, 1))],
          achievements: [{ unlocked: 12, total: 12 }],
        }),
      ],
    });
    assert.equal(bookcase.books[0]?.hltb, null);
    assert.deepEqual(bookcase.books[0]?.achievements, { unlocked: 12, total: 12, all: true });
  });
});

describe('achievementsOf', () => {
  it('cada fuente contra su catálogo; «todos» solo si una cuadra entera', () => {
    assert.equal(achievementsOf([]), null);
    assert.equal(achievementsOf([{ unlocked: 5, total: null }]), null);
    assert.deepEqual(achievementsOf([{ unlocked: 5, total: 20 }]), {
      unlocked: 5,
      total: 20,
      all: false,
    });
    // Dos fuentes: sumadas darían 30 de 25. Se queda la que más tiene, sin «todos».
    assert.deepEqual(
      achievementsOf([
        { unlocked: 10, total: 10 },
        { unlocked: 20, total: 15 },
      ]),
      { unlocked: 10, total: 10, all: true },
    );
    assert.deepEqual(
      achievementsOf([
        { unlocked: 4, total: 4 },
        { unlocked: 9, total: 30 },
      ]),
      { unlocked: 9, total: 30, all: false },
    );
  });
});
