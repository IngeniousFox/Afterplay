import { sessionYearIn } from '../playDay';
import { manualHoursAnchorEvent } from '../playthroughState';
import type { StateEvent } from '../types';

type StateEventType = StateEvent['type'];
import type { EntityId, EntityIdLike, GameId } from '../entityIds';

// LAS HORAS, escritas UNA vez (AFTERPLAY-2.0.md §15.2, F-26).
//
// Vivían en src/main/db/queries/games/iterationHours.ts y el Worker las
// importaba de ahí; las sumas por juego y "las horas de un año" estaban
// repetidas a mano en getGames, getGameById, worker/src/queries/library.ts,
// game.ts y stats.ts. Aquí van solo las reglas: qué cuenta como hora y cómo se
// suman. Funciones puras, sin base, sin drizzle: las usan el escritorio y el
// Worker sobre sus propias filas.

// Horas de una iteración: manualTotalPlayed son las horas jugadas FUERA del
// tracking (antes de usar Afterplay, en otro PC, en consola…) y se SUMAN a lo
// que el watcher haya medido — son tiempos disjuntos por definición, no dos
// versiones del mismo dato.
//
// Antes reemplazaba en vez de sumar, y eso rompía un caso real: un
// playthrough con horas manuales que sigue activo y al que el watcher le
// cuelga sesiones nuevas se quedaba clavado en el número manual para siempre
// (las sesiones se guardaban, se veían en el Session History, pero el total
// las ignoraba). El bug histórico que motivó el "reemplaza" era otro: contar
// dos veces la MISMA sesión por tenerla duplicada en dos sitios, no esto.
export const resolveIterationHours = (
  manualTotalPlayed: number | null,
  trackedSeconds: number,
): number => countedManualHours(manualTotalPlayed) + trackedSeconds / 3600;

// LAS HORAS A MANO QUE CUENTAN (V14-2). Edit ya no deja guardar un número
// negativo, pero datos viejos lo tienen (Outer Wilds con -10): Overview lo
// restaba de los totales mientras «Where you play», «Playtime by game age» y
// el Journey lo contaban como 0. Una sola regla para todas las sumas: un valor
// negativo, NaN o infinito cuenta como 0. El valor CRUDO se queda en la fila
// (`manualTotalPlayed`) para que Edit lo enseñe y se pueda corregir.
export const countedManualHours = (manualTotalPlayed: number | null | undefined): number =>
  typeof manualTotalPlayed === 'number' &&
  Number.isFinite(manualTotalPlayed) &&
  manualTotalPlayed > 0
    ? manualTotalPlayed
    : 0;

// HAND-LOGGED HOURS THAT HAVE A DAY (V18-1, SES-H12). A playthrough's hours
// typed in Edit are hung from its end (or else its start) with
// `manualHoursAnchor`, the date Stats and the Journey give them. With a day
// (or a time: then its play day, 06:00 to 06:00) they belong to that day, as
// the desktop diary paints them; dated by the month or the year alone, or not
// dated, or of an endless game, they belong to no day. Returned in the shape
// of a session (`startedAt`, `datePrecision`, `durationSec`) so a day's total
// adds them with the same bucket rule as the sessions (`shared/sessionGroups`).
export const handLoggedHoursOnDays = <
  Event extends {
    iterationId: string;
    type: StateEventType;
    occurredAt: Date;
    datePrecision?: string | null;
  },
>(
  games: readonly {
    id: string;
    endless: boolean;
    addedAt?: Date | null;
    promotedAt?: Date | null;
    manualIterations: readonly { iterationId: string; hours: number }[];
  }[],
  events: readonly Event[],
): {
  gameId: string;
  startedAt: Date;
  datePrecision: 'datetime' | 'day';
  durationSec: number;
}[] => {
  const byIteration = new Map<string, Event[]>();
  for (const event of events) {
    const list = byIteration.get(String(event.iterationId)) ?? [];
    list.push(event);
    byIteration.set(String(event.iterationId), list);
  }
  const placed: ReturnType<typeof handLoggedHoursOnDays> = [];
  for (const game of games) {
    if (game.endless) continue;
    for (const manual of game.manualIterations) {
      const hours = countedManualHours(manual.hours);
      if (hours <= 0) continue;
      const anchor = manualHoursAnchorEvent(
        byIteration.get(String(manual.iterationId)) ?? [],
        game.addedAt,
        game.promotedAt,
        'datePrecision',
      );
      const precision = anchor?.datePrecision;
      if (!anchor || (precision !== 'datetime' && precision !== 'day')) continue;
      placed.push({
        gameId: String(game.id),
        startedAt: anchor.occurredAt,
        datePrecision: precision,
        durationSec: Math.round(hours * 3600),
      });
    }
  }
  return placed;
};

// Segundos medidos de un grupo de sesiones. Una sesión ABIERTA (durationSec
// null) existe y cuenta como sesión, pero todavía no aporta tiempo: su
// duración solo se conoce al cerrarla. Es lo mismo que hace el `sum()` de SQL
// de la biblioteca, que ignora los NULL.
export const trackedSecondsOf = (sessions: readonly { durationSec: number | null }[]): number => {
  let total = 0;
  for (const session of sessions) total += session.durationSec ?? 0;
  return total;
};

// ── LAS HORAS DE UN AÑO ────────────────────────────────────────────────────
//
// horas de un juego en un año = sesiones que ARRANCARON ese año
//                              + horas manuales atribuidas a ese año
//
// Es la regla de Stats del escritorio (renderer/src/lib/statsTotals.ts,
// yearTotals) y la de la portada del móvil (worker/src/queries/stats.ts). La
// segunda mitad es fácil de olvidar al reimplementar: un playthrough de 200 h
// terminado en 2019 aporta 0 h a 2019 si solo se miran sesiones. El año de
// cada bloque manual ya viene resuelto (manualHoursAnchor + yearOf, ver
// library.ts); el de cada sesión se decide aquí con su año de juego (`playDay`) y la zona del que
// mira, porque un Worker no tiene zona y su getFullYear() es UTC.
//
// Devuelve un mapa SOLO con los juegos de `gameIds` (la población la decide
// quien llama: una sesión de un juego que no está en la lista no suma), en el
// orden de `gameIds`, para que la suma total recorra los juegos en el mismo
// orden en los dos lados.
export type YearSession<Id extends EntityIdLike = EntityId> = {
  gameId: GameId<Id>;
  startedAt: Date;
  durationSec: number | null;
  /** Con hora ('datetime'), la sesión va por su año de juego (`shared/playDay`). */
  datePrecision?: string | null;
  isManual?: boolean;
};
export type YearManualHours = { hours: number; year: number | null };

export const hoursByGameInYear = <Id extends EntityIdLike>(
  gameIds: readonly GameId<Id>[],
  sessions: readonly YearSession<Id>[],
  manualByGame: ReadonlyMap<GameId<Id>, readonly YearManualHours[]>,
  year: number,
  timeZone?: string | null,
): Map<GameId<Id>, number> => {
  const trackedSecondsByGame = new Map<GameId<Id>, number>();
  for (const session of sessions) {
    // El año de juego: una noche de Nochevieja que pasa de medianoche es del año viejo.
    if (sessionYearIn(session, timeZone) !== year) continue;
    trackedSecondsByGame.set(
      session.gameId,
      (trackedSecondsByGame.get(session.gameId) ?? 0) + (session.durationSec ?? 0),
    );
  }
  return hoursByGameFromTrackedSeconds(gameIds, trackedSecondsByGame, manualByGame, year);
};

// La segunda mitad de la regla, para quien ya tiene los segundos medidos del
// año por juego (el resumen de sesiones que arma el main, sessionStats.ts):
// la misma suma de horas medidas y manuales, sin pasar por las sesiones.
export const hoursByGameFromTrackedSeconds = <Id extends EntityIdLike>(
  gameIds: readonly GameId<Id>[],
  trackedSecondsByGame: ReadonlyMap<GameId<Id>, number>,
  manualByGame: ReadonlyMap<GameId<Id>, readonly YearManualHours[]>,
  year: number,
): Map<GameId<Id>, number> => {
  const hoursByGame = new Map<GameId<Id>, number>();
  for (const gameId of gameIds) {
    let manualHours = 0;
    for (const manual of manualByGame.get(gameId) ?? []) {
      if (manual.year === year) manualHours += countedManualHours(manual.hours);
    }
    hoursByGame.set(gameId, (trackedSecondsByGame.get(gameId) ?? 0) / 3600 + manualHours);
  }
  return hoursByGame;
};
