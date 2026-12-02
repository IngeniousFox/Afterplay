import { hoursByGameFromTrackedSeconds } from './hours';
import { trackedSecondsByGameInYear, type SessionStats } from './sessionStats';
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
  totalSpent: number;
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
export const gamesPlayedIn = <Id extends EntityIdLike = EntityId>(
  games: readonly {
    id: GameId<Id>;
    manualIterations: readonly { hours: number; year: number | null }[];
  }[],
  sessions: Pick<SessionStats<Id>, 'gameYearSeconds'>,
  year: StatsYear,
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
        (manual) => manual.hours > 0 && (year === 'all' || manual.year === year),
      )
    ) {
      played.add(game.id);
    }
  }
  return played;
};

export const yearTotals = <Id extends EntityIdLike = EntityId>(
  games: readonly TotalsGame<Id>[],
  sessions: Pick<SessionStats<Id>, 'gameYearSeconds'>,
  spendEvents: readonly Pick<SpendEventSummary<Id>, 'occurredAt' | 'amount'>[],
  year: StatsYear,
): YearTotals<Id> => {
  // Las horas de un año salen de la regla compartida (hoursByGameInYear, que
  // hoursByGameFromTrackedSeconds comparte con ella), la misma que usa la
  // portada del móvil en el Worker. Los segundos medidos de cada juego en el
  // año los calcula el main (F-41). Sin zona horaria a propósito: el
  // escritorio ya corre en el reloj del que mira.
  const hoursByGame =
    year === 'all'
      ? new Map(games.map((game) => [game.id, game.totalHours]))
      : hoursByGameFromTrackedSeconds(
          games.map((game) => game.id),
          trackedSecondsByGameInYear(sessions, year),
          new Map(games.map((game) => [game.id, game.manualIterations])),
          year,
        );

  // "All Time" cuenta la biblioteca entera; un año concreto, solo los juegos
  // que de verdad se jugaron ese año (de ahí las dos etiquetas distintas del
  // contador: GAMES TRACKED vs GAMES PLAYED), con la regla de gamesPlayedIn.
  const totalGames = year === 'all' ? games.length : gamesPlayedIn(games, sessions, year).size;

  const totalHours = [...hoursByGame.values()].reduce((sum, hours) => sum + hours, 0);
  const totalSpent = spendEvents
    .filter((event) => year === 'all' || event.occurredAt.getFullYear() === year)
    .reduce((sum, event) => sum + event.amount, 0);

  return {
    hoursByGame,
    totalGames,
    totalHours,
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
  sessions: Pick<SessionStats<Id>, 'gameYearSeconds'>,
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
  const totalHours = [...hoursByGame.values()].reduce((sum, hours) => sum + hours, 0);
  return {
    hoursByGame,
    // La regla de gamesPlayedIn sin las horas a mano (no tienen dispositivo).
    totalGames: gamesPlayedIn(
      games.map((game) => ({ id: game.id, manualIterations: [] })),
      sessions,
      year,
    ).size,
    totalHours,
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

/**
 * «Games finished» del periodo (STA-H6): cuántos JUEGOS tienen un final
 * fechado en él, no cuántos finales. Un juego terminado tres veces es uno. La
 * fecha del final es de calendario: la eligió el usuario.
 */
export const finishedGamesIn = (
  events: readonly Pick<
    StateEventSummary<EntityIdLike>,
    'type' | 'datePrecision' | 'occurredAt' | 'gameId'
  >[],
  year: StatsYear,
): number =>
  new Set(
    events
      .filter(
        (event) =>
          event.type === 'completed' &&
          event.datePrecision !== 'unknown' &&
          (year === 'all' || event.occurredAt.getFullYear() === year),
      )
      .map((event) => String(event.gameId)),
  ).size;
