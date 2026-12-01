import { hoursByGameFromTrackedSeconds } from '../../../shared/domain/hours';
import { trackedSecondsByGameInYear, type SessionStats } from '../../../shared/domain/sessionStats';
import type { GameListItem, SpendEventSummary, StateEventSummary } from '../../../shared/types';
import type { Year } from '../components/stats/YearPicker';
import type { GameId } from '../../../shared/entityIds';

// Las cifras de cabecera de un año (o de toda la vida), y el reparto de horas
// por juego del que salen. Función suelta y no hook: quien la usa la llama dos
// veces, una para el año elegido y otra para el anterior, y así las dos
// comparten literalmente la misma regla.
//
// Vive en lib/ (y no dentro de Stats.tsx, donde nació) porque es LA DEFINICIÓN
// de verdad de las cifras: la pantalla de escritorio y la del modo TV tienen
// que dar el mismo número o el usuario nos pilla — sobre todo por las horas
// manuales, que son fáciles de olvidar al reimplementar "a ojo".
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
export const yearTotals = (
  games: GameListItem[],
  sessions: Pick<SessionStats, 'gameYearSeconds'>,
  spendEvents: SpendEventSummary[],
  year: Year,
): {
  hoursByGame: Map<GameId, number>;
  totalGames: number;
  totalHours: number;
  totalSpent: number;
  costPerHour: number | null;
} => {
  // Las horas de un año salen de la regla compartida (hoursByGameInYear, que
  // hoursByGameFromTrackedSeconds comparte con ella), la misma que usa la
  // portada del móvil en el Worker: aquí había una copia a mano. Los segundos
  // medidos de cada juego en el año los calcula el main (F-41) en vez de
  // sumarse aquí sobre todas las sesiones. Sin zona horaria a propósito: el escritorio ya corre en el reloj del
  // que mira, y yearOf sin zona es exactamente el getFullYear() local de antes.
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
  // que de verdad se tocaron ese año (de ahí las dos etiquetas distintas del
  // contador: GAMES TRACKED vs GAMES PLAYED).
  const totalGames =
    year === 'all'
      ? games.length
      : games.filter((game) => (hoursByGame.get(game.id) ?? 0) > 0).length;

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
export const deviceYearTotals = (
  games: GameListItem[],
  sessions: Pick<SessionStats, 'gameYearSeconds'>,
  year: Year,
): ReturnType<typeof yearTotals> => {
  const secondsByGame = new Map<GameId, number>();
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
    totalGames: [...hoursByGame.values()].filter((hours) => hours > 0).length,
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
export const measuredHoursIn = (sessions: Pick<SessionStats, 'days'>, year: Year): number =>
  sessions.days
    .filter((day) => year === 'all' || new Date(day.dayMs).getFullYear() === year)
    .reduce((sum, day) => sum + day.seconds, 0) / 3600;

/**
 * «Games finished» del periodo (STA-H6): cuántos JUEGOS tienen un final
 * fechado en él, no cuántos finales. Un juego terminado tres veces es uno. La
 * fecha del final es de calendario: la eligió el usuario.
 */
export const finishedGamesIn = (
  events: readonly Pick<StateEventSummary, 'type' | 'datePrecision' | 'occurredAt' | 'gameId'>[],
  year: Year,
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
