// HOME 2.0: EL MUEBLE ENTERO («Step back»).
//
// Todas las partidas terminadas, de la más antigua a la más nueva, con lo que
// hace falta para pintarlas como lomos (en las baldas) o como cajas tumbadas
// (en las torres): horas de ESA partida, duración habitual, si fue emulada,
// qué vez se terminaba el juego y los logros cuando una misma fuente los cuadra.
// Y los años, del primero al actual, también los vacíos.
//
// Pura: sin React, sin IPC, con `now` inyectado y en hora LOCAL (una partida
// terminada a las 00:10 del 1 de enero es del año nuevo). El renderer la
// alimenta con los hechos de Stats (`stats:getInsights`), que ya traen la
// plataforma jugada de cada partida, sus eventos y sus horas.

import { isFutureFinish, localDay, type Ms } from './homeCommon';
import { SHELF_PX_PER_HOUR, type ShelfPrecision } from './shelf';

/**
 * La escala de las torres: la mitad que la de las baldas (y la de Home), para
 * que el año con más horas quepa en pantalla. Las baldas siguen a 2.4 px/h.
 */
export const TOWER_PX_PER_HOUR = SHELF_PX_PER_HOUR / 2;

// ── Entrada ─────────────────────────────────────────────────────────────────

export type BookcasePlaythrough = {
  id: string;
  /** La plataforma jugada de la partida (texto libre: Steam, PC, Emulated…). */
  platform: string | null;
  /** Horas de la partida: medidas, importadas y manuales. */
  hours: number;
  events: readonly { type: string; at: Ms; precision: ShelfPrecision }[];
};

export type BookcaseGame = {
  id: string;
  title: string;
  coverUrl: string | null;
  hltbMain: number | null;
  endless: boolean;
  playthroughs: readonly BookcasePlaythrough[];
  /** Desbloqueos por fuente contra el catálogo de ESA fuente. */
  achievements: readonly { unlocked: number; total: number | null }[];
};

export type BookcaseInput = {
  now: Ms;
  games: readonly BookcaseGame[];
};

// ── Salida ──────────────────────────────────────────────────────────────────

export type BookcaseAchievements = {
  unlocked: number;
  total: number;
  /** Todos los del catálogo, contados en la MISMA fuente. */
  all: boolean;
};

export type BookcaseBook = {
  /** El id de la partida. */
  key: string;
  gameId: string;
  title: string;
  coverUrl: string | null;
  /** Medianoche local del día en que se terminó. */
  day: Ms;
  /** La precisión de esa fecha (una «de año» no sabe el día). */
  precision: ShelfPrecision;
  /**
   * El año en que está en el mueble: el de su fecha, salvo que sea posterior a
   * hoy (P3-H12: un «Beaten» tecleado en 2030), que está con el año actual.
   */
  year: number;
  /**
   * Su fecha es posterior a hoy: la que se tecleó, que se sigue diciendo tal
   * cual. No inventa años vacíos entre hoy y ella.
   */
  future: boolean;
  hours: number;
  hltb: number | null;
  emulated: boolean;
  /** Qué vez se terminaba este juego: 2 la segunda. */
  nth: number;
  achievements: BookcaseAchievements | null;
};

export type BookcaseYear = { year: number; count: number; hours: number };

export type Bookcase = {
  books: BookcaseBook[];
  /** Del año del primer terminado al actual, con los vacíos. */
  years: BookcaseYear[];
  hours: number;
  /** Partidas terminadas sin fecha conocida: no tienen sitio en el mueble. */
  undated: number;
};

// ── Reglas ──────────────────────────────────────────────────────────────────

const EMULATED = 'emulated';

export const isEmulatedPlatform = (platform: string | null): boolean =>
  platform !== null && platform.trim().toLowerCase() === EMULATED;

/**
 * Los logros de un juego para su lomo. Cada fuente se compara con SU catálogo
 * (sumar Steam y RetroAchievements puede dar más desbloqueos que logros); de
 * las que cuadran, la que más tiene. Null sin catálogo o si ninguna cuadra.
 */
export const achievementsOf = (
  sources: readonly { unlocked: number; total: number | null }[],
): BookcaseAchievements | null => {
  let best: { unlocked: number; total: number } | null = null;
  for (const source of sources) {
    if (source.total === null || source.total <= 0 || source.unlocked > source.total) continue;
    if (
      !best ||
      source.unlocked > best.unlocked ||
      (source.unlocked === best.unlocked && source.total > best.total)
    ) {
      best = { unlocked: source.unlocked, total: source.total };
    }
  }
  return best === null ? null : { ...best, all: best.unlocked === best.total };
};

/** El último `completed` con fecha; `unknown` no es una fecha. */
const completionOf = (
  events: BookcasePlaythrough['events'],
): { at: Ms; precision: ShelfPrecision } | null => {
  let latest: { at: Ms; precision: ShelfPrecision } | null = null;
  for (const event of events) {
    if (event.type !== 'completed' || event.precision === 'unknown') continue;
    if (!latest || event.at >= latest.at) latest = event;
  }
  return latest;
};

const isCompleted = (events: BookcasePlaythrough['events']): boolean =>
  events.some((event) => event.type === 'completed');

export const buildBookcase = (input: BookcaseInput): Bookcase => {
  const currentYear = new Date(input.now).getFullYear();
  const today = localDay(input.now);
  const drafts: { book: Omit<BookcaseBook, 'nth'>; at: Ms }[] = [];
  let undated = 0;
  for (const game of input.games) {
    // Un infinito no tiene créditos: no ocupa sitio en las baldas.
    if (game.endless) continue;
    const achievements = achievementsOf(game.achievements);
    const hltb = game.hltbMain !== null && game.hltbMain > 0 ? game.hltbMain : null;
    for (const playthrough of game.playthroughs) {
      const completed = completionOf(playthrough.events);
      if (!completed) {
        if (isCompleted(playthrough.events)) undated += 1;
        continue;
      }
      drafts.push({
        book: {
          key: playthrough.id,
          gameId: game.id,
          title: game.title,
          coverUrl: game.coverUrl,
          day: localDay(completed.at),
          precision: completed.precision,
          year: Math.min(new Date(completed.at).getFullYear(), currentYear),
          future: isFutureFinish(completed, today),
          hours: playthrough.hours,
          hltb,
          emulated: isEmulatedPlatform(playthrough.platform),
          achievements,
        },
        at: completed.at,
      });
    }
  }
  drafts.sort(
    (a, b) =>
      a.at - b.at ||
      a.book.title.localeCompare(b.book.title, 'en', { sensitivity: 'base' }) ||
      (a.book.key < b.book.key ? -1 : a.book.key > b.book.key ? 1 : 0),
  );

  const times = new Map<string, number>();
  const books = drafts.map(({ book }): BookcaseBook => {
    const nth = (times.get(book.gameId) ?? 0) + 1;
    times.set(book.gameId, nth);
    return { ...book, nth };
  });

  // Los años llegan hasta el actual y no más (P3-H12): un final con fecha de
  // 2030 pintaba 2027, 2028 y 2029 como años en que no se terminó nada.
  const years: BookcaseYear[] = [];
  const first = books[0];
  if (first) {
    for (let year = first.year; year <= currentYear; year++) {
      // V19-M2-3: a finish dated after today stands in this year's tower with
      // its date said, but counts in no year's figure until it comes.
      const ofYear = books.filter((book) => book.year === year && !book.future);
      years.push({
        year,
        count: ofYear.length,
        hours: ofYear.reduce((sum, book) => sum + book.hours, 0),
      });
    }
  }

  return {
    books,
    years,
    hours: books.reduce((sum, book) => sum + book.hours, 0),
    undated,
  };
};
