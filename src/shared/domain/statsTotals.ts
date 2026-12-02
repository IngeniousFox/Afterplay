import { countedManualHours, hoursByGameFromTrackedSeconds } from './hours';
import { pendingSecondsIn, trackedSecondsByGameInYear, type SessionStats } from './sessionStats';
import { costPerHourByCurrency, moneyTotalsOf } from './spend';
import { formatHours, type MoneyTotals } from '../format';
import type { StateEventDatePrecision } from '../dateTypes';
import { playDayOf, playYearOf } from '../playDay';
import type { GameListItem, SpendEventSummary, StateEventSummary } from '../types';
import type { EntityId, EntityIdLike, GameId } from '../entityIds';

// Las cifras de cabecera de un año (o de toda la vida), y el reparto de horas
// por juego del que salen. Función suelta y no hook: quien la usa la llama dos
// veces, una para el año elegido y otra para el anterior, y así las dos
// comparten literalmente la misma regla.
//
// Vive en shared/ porque es LA DEFINICIÓN de verdad de las cifras: Stats del
// escritorio, el modo TV y Talk (`my_numbers`, TLK-H4) tienen que dar el
// mismo número o el usuario nos pilla — sobre todo por las horas manuales,
// que son fáciles de olvidar al reimplementar "a ojo". Talk contaba solo lo
// medido y dividía el gasto entre eso: 0.64 por hora frente a los €0.38 de
// Stats. Nació en renderer/src/lib/statsTotals.ts, que la reexporta.
//
// Horas de un juego:
//   · "All Time" -> game.totalHours, la misma fuente que Library y la ficha.
//   · Un año concreto -> las sesiones fechadas ESE año MÁS las horas manuales
//     atribuidas a él (por la fecha de fin de su playthrough, ver
//     manualHoursAnchor). Sin esa segunda parte, un playthrough de 200h
//     terminado en 2019 aportaba 0h a la vista de 2019 aunque su Beaten sí
//     saliera en el desglose de estados.
//
// SUMA las dos partes, igual que resolveIterationHours en el main: las horas
// manuales son lo jugado FUERA del tracking, así que un playthrough con horas
// manuales al que además le cuelgan sesiones aporta ambas.

/** Un año concreto o toda la historia (el selector Year de Stats). */
export type StatsYear = 'all' | number;

type TotalsGame<Id extends EntityIdLike> = Pick<
  GameListItem<Id>,
  'id' | 'totalHours' | 'manualIterations'
>;

export type YearTotals<Id extends EntityIdLike = EntityId> = {
  hoursByGame: Map<GameId<Id>, number>;
  totalGames: number;
  totalHours: number;
  /** The part of `totalHours` not linked to a game yet (`PlayedFigures.pendingHours`). */
  pendingHours: number;
  /** Everything paid in the period, per currency (`spentIn`). */
  spent: MoneyTotals;
  /** Cost per hour per currency over the period's hours, or null. */
  costPerHourBy: MoneyTotals | null;
  /**
   * @deprecated Adds amounts across currencies (P2-H5). Kept only for the
   * playtest generator's cross-check, which sums the SQL rows the same way. No
   * screen may show it: use `spent`.
   */
  totalSpent: number;
  /** @deprecated Same sum across currencies, per hour. Use `costPerHourBy`. */
  costPerHour: number | null;
};

// «GAMES PLAYED» DE UN AÑO, una sola regla para Overview, el Journey (su año y
// su cabecera), el modo TV y Talk (V13-6: Overview decía 18 y el Journey 19 en
// el mismo minuto). Un juego se jugó en un año si:
//   · tiene alguna sesión cuyo día (`sessionDayOf`: el de juego, de 06:00 a
//     06:00, si lleva hora; su fecha si es manual sin hora) cae en ese año, la
//     abierta y la de unos segundos incluidas: sentarse a jugarlo es jugarlo; o
//   · tiene horas escritas a mano atribuidas a ese año (manualHoursAnchor).
// Un cambio de estado solo (pasarlo del Plan a Playing sin una sesión) NO es
// haberlo jugado. El Journey contaba sus carátulas, y una carátula nace también
// de un evento del log: «A Short Hike», movido hoy a Playing sin sesiones,
// sumaba un juego jugado. Para «all», cualquier sesión o cualquier hora a mano.
//
// `sessions.gameYearSeconds` trae una fila por juego y año con CUALQUIER sesión
// (también de 0 s): es la presencia, no solo el tiempo.
//
// `dated` (P2-H6) is for the TIMELINES — the Journey and Sessions — that can
// only place time that has a date: hand-logged hours with no date at all are
// in no month and on no floor, so they leave both the hours AND the games of an
// all-time figure. Overview's All time counts them. A single year never counts
// them (they belong to no year).
export type PlayedOptions = { dated?: boolean };

type PlayedGame<Id extends EntityIdLike> = {
  id: GameId<Id>;
  manualIterations: readonly { hours: number; year: number | null }[];
};

const countsManual = (
  manual: { hours: number; year: number | null },
  year: StatsYear,
  options: PlayedOptions,
): boolean => (year === 'all' ? !options.dated || manual.year !== null : manual.year === year);

export const gamesPlayedIn = <Id extends EntityIdLike = EntityId>(
  games: readonly PlayedGame<Id>[],
  sessions: Pick<SessionStats<Id>, 'gameYearSeconds'>,
  year: StatsYear,
  options: PlayedOptions = {},
): Set<GameId<Id>> => {
  const withSessions = new Set<GameId<Id>>();
  for (const entry of sessions.gameYearSeconds) {
    if (year === 'all' || entry.year === year) withSessions.add(entry.gameId);
  }
  const played = new Set<GameId<Id>>();
  for (const game of games) {
    if (
      withSessions.has(game.id) ||
      game.manualIterations.some(
        (manual) => countedManualHours(manual.hours) > 0 && countsManual(manual, year, options),
      )
    ) {
      played.add(game.id);
    }
  }
  return played;
};

// LO JUGADO EN UN PERIODO, UNA SOLA VEZ (P2-H15, P2-H6): horas, cuánto de eso
// se escribió a mano, juegos jugados y el más jugado. Overview, el Journey de
// escritorio (cabecera y años), el Journey de TV (cubierta y años), Talk
// (`my_numbers`) y la guarda de las cifras llaman aquí. El TV sumaba las horas
// de cada playthrough en el año en que ACABÓ (un playthrough de 2021 a 2022
// ponía sus 473 h en 2022 y se las quitaba a 2021) y su «Most played» eran las
// horas de toda la vida del juego.
export type PlayedFigures<Id extends EntityIdLike = EntityId> = {
  /** Hours of every game in the period (0 included), in `games` order. */
  hoursByGame: Map<GameId<Id>, number>;
  hours: number;
  /** The part of `hours` logged by hand (playthrough hours, not sessions). */
  handLoggedHours: number;
  /** Hand-logged hours with no date. In `hours` only for all time without `dated`. */
  undatedHours: number;
  /**
   * The part of `hours` from emulator sessions not linked to a game yet (P3-H4):
   * it was played, so it counts in the period's time, but in no game's
   * (`hoursByGame`, `mostPlayed` and `games` leave it out). Say it where a
   * total includes it (`notLinkedNote`).
   */
  pendingHours: number;
  /** Games played (gamesPlayedIn), with the same options. */
  games: number;
  /** The game with the most hours in the period; ties go to the first in `games`. */
  mostPlayed: { gameId: GameId<Id>; hours: number } | null;
};

/** The session summary the period figures read: per game, and the not-linked time. */
type PlayedSessions<Id extends EntityIdLike> = Pick<SessionStats<Id>, 'gameYearSeconds'> &
  Partial<Pick<SessionStats<Id>, 'pendingDays'>>;

/** «incl. 45m not linked to a game yet» when a total holds such time; else null. */
export const notLinkedNote = (pendingHours: number): string | null =>
  pendingHours * 3600 >= 1 ? `incl. ${formatHours(pendingHours)} not linked to a game yet` : null;

export const playedIn = <Id extends EntityIdLike = EntityId>(
  games: readonly TotalsGame<Id>[],
  sessions: PlayedSessions<Id>,
  period: StatsYear,
  options: PlayedOptions = {},
): PlayedFigures<Id> => {
  const undatedOf = (game: TotalsGame<Id>): number =>
    game.manualIterations.reduce(
      (sum, manual) => sum + (manual.year === null ? countedManualHours(manual.hours) : 0),
      0,
    );
  // Las horas de un año salen de la regla compartida (hoursByGameInYear, que
  // hoursByGameFromTrackedSeconds comparte con ella), la misma que usa la
  // portada del móvil en el Worker. Los segundos medidos de cada juego en el
  // año los calcula el main (F-41). Sin zona horaria a propósito: el
  // escritorio ya corre en el reloj del que mira. «All time» es game.totalHours,
  // la misma fuente que Library y la ficha.
  const hoursByGame =
    period === 'all'
      ? new Map(
          games.map((game) => [game.id, game.totalHours - (options.dated ? undatedOf(game) : 0)]),
        )
      : hoursByGameFromTrackedSeconds(
          games.map((game) => game.id),
          trackedSecondsByGameInYear(sessions, period),
          new Map(games.map((game) => [game.id, game.manualIterations])),
          period,
        );
  let hours = 0;
  let mostPlayed: PlayedFigures<Id>['mostPlayed'] = null;
  for (const [gameId, gameHours] of hoursByGame) {
    hours += gameHours;
    if (gameHours > 0 && (!mostPlayed || gameHours > mostPlayed.hours))
      mostPlayed = { gameId, hours: gameHours };
  }
  let handLoggedHours = 0;
  let undatedHours = 0;
  for (const game of games) {
    for (const manual of game.manualIterations) {
      const counted = countedManualHours(manual.hours);
      if (manual.year === null) undatedHours += counted;
      if (countsManual(manual, period, options)) handLoggedHours += counted;
    }
  }
  // P3-H4: an emulator session not linked to a game yet was played; its time is
  // in the period's hours (as Sessions counts it), in no game's.
  const pendingHours = pendingSecondsIn(sessions, period) / 3600;
  hours += pendingHours;
  return {
    hoursByGame,
    hours,
    handLoggedHours,
    undatedHours,
    pendingHours,
    games: gamesPlayedIn(games, sessions, period, options).size,
    mostPlayed,
  };
};

/** Spend events of a period (calendar year: the date was typed), every type. */
const spendOfPeriod = <Row extends { occurredAt: Date }>(
  events: readonly Row[],
  period: StatsYear,
): Row[] => events.filter((event) => period === 'all' || event.occurredAt.getFullYear() === period);

/** «Spent» in a period: everything paid, per currency (`shared/domain/spend`). */
export const spentIn = (
  events: readonly Pick<SpendEventSummary<EntityIdLike>, 'occurredAt' | 'amount' | 'currency'>[],
  period: StatsYear,
): MoneyTotals => moneyTotalsOf(spendOfPeriod(events, period));

export const yearTotals = <Id extends EntityIdLike = EntityId>(
  games: readonly TotalsGame<Id>[],
  sessions: PlayedSessions<Id>,
  spendEvents: readonly Pick<SpendEventSummary<Id>, 'occurredAt' | 'amount' | 'currency'>[],
  year: StatsYear,
): YearTotals<Id> => {
  const played = playedIn(games, sessions, year);

  // "All Time" cuenta la biblioteca entera; un año concreto, solo los juegos
  // que de verdad se jugaron ese año (de ahí las dos etiquetas distintas del
  // contador: GAMES TRACKED vs GAMES PLAYED), con la regla de gamesPlayedIn.
  const totalGames = year === 'all' ? games.length : played.games;

  const totalHours = played.hours;
  const spent = spentIn(spendEvents, year);
  const totalSpent = spendOfPeriod(spendEvents, year).reduce((sum, event) => sum + event.amount, 0);

  return {
    hoursByGame: played.hoursByGame,
    totalGames,
    totalHours,
    pendingHours: played.pendingHours,
    spent,
    costPerHourBy: costPerHourByCurrency(spent, totalHours),
    totalSpent,
    costPerHour: totalHours > 0 ? totalSpent / totalHours : null,
  };
};

/**
 * Las mismas cifras con el filtro Device: solo lo MEDIDO en ese dispositivo
 * (`sessions` ya viene filtrado por él, ver useSessionStatsFor). Las horas
 * manuales y el gasto no tienen dispositivo, así que no entran: gasto 0 y
 * coste por hora null (el hero no los enseña con un dispositivo elegido).
 */
export const deviceYearTotals = <Id extends EntityIdLike = EntityId>(
  games: readonly TotalsGame<Id>[],
  sessions: PlayedSessions<Id>,
  year: StatsYear,
): YearTotals<Id> => {
  const secondsByGame = new Map<GameId<Id>, number>();
  for (const entry of sessions.gameYearSeconds) {
    if (year !== 'all' && entry.year !== year) continue;
    secondsByGame.set(entry.gameId, (secondsByGame.get(entry.gameId) ?? 0) + entry.seconds);
  }
  const hoursByGame = new Map(
    games.map((game) => [game.id, (secondsByGame.get(game.id) ?? 0) / 3600]),
  );
  // Lo de emulador sin juego medido en ese dispositivo también se jugó allí (P3-H4).
  const pendingHours = pendingSecondsIn(sessions, year) / 3600;
  const totalHours =
    [...hoursByGame.values()].reduce((sum, hours) => sum + hours, 0) + pendingHours;
  return {
    hoursByGame,
    // La regla de gamesPlayedIn sin las horas a mano (no tienen dispositivo).
    totalGames: gamesPlayedIn(
      games.map((game) => ({ id: game.id, manualIterations: [] })),
      sessions,
      year,
    ).size,
    totalHours,
    pendingHours,
    spent: [],
    costPerHourBy: null,
    totalSpent: 0,
    costPerHour: null,
  };
};

/**
 * Horas MEDIDAS (sesiones con reloj, cerradas) de un año o de toda la
 * historia: la parte «measured» de la barra del hero. Sale de `days`, que
 * solo cuenta sesiones medidas (sessionStats.ts).
 */
export const measuredHoursIn = (
  sessions: Pick<SessionStats<EntityIdLike>, 'days'>,
  year: StatsYear,
): number =>
  sessions.days
    .filter((day) => year === 'all' || new Date(day.dayMs).getFullYear() === year)
    .reduce((sum, day) => sum + day.seconds, 0) / 3600;

// ── WHICH PERIOD A TYPED EVENT BELONGS TO (P3-H12, P3-H13, candidate C.6) ────
//
// A state event's date is a CALENDAR date the person typed (or the app wrote),
// as precise as they said it: a day, a month or only a year. Its year is that
// calendar year. Two dates open no period:
//   · `unknown` precision (a game added «Beaten» without a date: the app stores
//     the day it was added, which nobody said). It is a finish of All time,
//     shown with no date, and belongs to no year.
//   · a date after the current play day (a «Beaten» typed on 1 Jan 2030). It has
//     not happened: it opens no year tab, no Compare pair, no row of «years at a
//     glance» and leads no «latest finished». Its game's page shows it as typed.
// Every Stats figure that counts state events by year (Overview's header and
// «Status changes», «Finished», Compare, the Journey) goes through here.

type PeriodEvent = { occurredAt: Date; datePrecision?: StateEventDatePrecision | null };

/** The year of a typed event, or null when its date was never said (`unknown`). */
export const eventYearOf = (event: PeriodEvent): number | null =>
  event.datePrecision === 'unknown' ? null : event.occurredAt.getFullYear();

/** Whether a typed event belongs to a period: All time takes them all; a year, its own. */
export const eventInPeriod = (event: PeriodEvent, period: StatsYear): boolean =>
  period === 'all' || eventYearOf(event) === period;

/** The last year Stats offers: the current play year (days run 06:00 to 06:00). */
export const latestStatsYear = (now: Date): number => playYearOf(now);

/** Whether a calendar date lies after the current play day (it has not happened yet). */
export const isAfterToday = (date: Date, now: Date): boolean => {
  const today = playDayOf(now);
  return (
    date.getTime() >= new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).getTime()
  );
};

/**
 * The years Stats offers (its year tabs and Compare), newest first: any year
 * with a session, a payment, a state change with a said date or hand-logged
 * hours attributed to it, never after the current play year.
 */
export const statsYearsOf = (
  input: {
    sessionYears: readonly number[];
    spendEvents: readonly { occurredAt: Date }[];
    stateEvents: readonly PeriodEvent[];
    games: readonly { manualIterations: readonly { year: number | null }[] }[];
  },
  now: Date,
): number[] => {
  const latest = latestStatsYear(now);
  const years = new Set<number>(input.sessionYears);
  for (const event of input.spendEvents) years.add(event.occurredAt.getFullYear());
  for (const event of input.stateEvents) {
    const year = eventYearOf(event);
    if (year !== null) years.add(year);
  }
  for (const game of input.games)
    for (const manual of game.manualIterations) if (manual.year !== null) years.add(manual.year);
  return [...years].filter((year) => year <= latest).sort((a, b) => b - a);
};

type FinishEvent = Pick<
  StateEventSummary<EntityIdLike>,
  'type' | 'datePrecision' | 'occurredAt' | 'gameId'
>;

/** A finish that counts: a `completed` with a real date (not the `unknown` paperwork). */
const isDatedFinish = (event: Omit<FinishEvent, 'gameId'>): boolean =>
  event.type === 'completed' && eventYearOf(event) !== null;

/**
 * «Games finished» del periodo (STA-H6, P2-H1): cuántos JUEGOS tienen un final
 * fechado en él, no cuántos finales. Un juego terminado tres veces es uno. La
 * fecha del final es de calendario: la eligió el usuario. Un juego endless
 * marcado Beaten cuenta (es un final que el usuario apuntó); dejarlo (dropped)
 * no. Es LA regla de «games finished»: la tarjeta de Overview, sus titulares,
 * Compare, el Journey y el total de Home. Lo que cuenta finales (una caja por
 * partida terminada, «3 finishes» de un mes) lo dice con esa palabra.
 */
export const finishedGamesIn = (events: readonly FinishEvent[], year: StatsYear): number =>
  new Set(
    events
      .filter(
        (event) =>
          isDatedFinish(event) && (year === 'all' || event.occurredAt.getFullYear() === year),
      )
      .map((event) => String(event.gameId)),
  ).size;

/** `finishedGamesIn` for every year with a finish, for «your best year» comparisons. */
export const finishedGamesByYear = (events: readonly FinishEvent[]): Map<number, number> => {
  const gamesByYear = new Map<number, Set<string>>();
  for (const event of events) {
    if (!isDatedFinish(event)) continue;
    const year = event.occurredAt.getFullYear();
    const set = gamesByYear.get(year) ?? new Set<string>();
    set.add(String(event.gameId));
    gamesByYear.set(year, set);
  }
  return new Map([...gamesByYear].map(([year, set]) => [year, set.size]));
};
