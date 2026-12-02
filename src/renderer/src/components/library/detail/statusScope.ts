import type { IterationId } from '../../../../../shared/entityIds';
import { measuredSessionStarts, writtenBySession } from '../../../../../shared/eventDay';
import { playDayMsOf } from '../../../../../shared/playDay';
import { latestRealStateEvent } from '../../../../../shared/playthroughState';
import type { GameDetail, IterationDetail } from '../../../../../shared/types';
import { activeOrLastIteration } from '../../../lib/iterations';
import { STATUS_META, type PastStatusKey } from '../../../lib/gameStatus';

// Puros, para el estado de la ficha (StatusCard, PlaythroughPanel).

// Por qué «Save status» está apagado: «It’s already Playing — add a note to
// log it again.» (BIB-H5: antes «Already mark as playing», pegando la etiqueta
// del botón, que es un verbo, detrás de «Already»).
export const alreadyStatusTip = (status: PastStatusKey): string =>
  `It’s already ${STATUS_META[status].label} — add a note to log it again.`;

// ¿Es este el playthrough en el que cae un cambio de estado de la ficha? El
// control apunta un cambio que pasa AHORA, y va al activo o, sin activo, al
// último (lib/statusChange.ts). Con otro elegido en «Which» del panel, el
// control mentía: enseñaba las fechas del #1 y el estado del juego, y el cambio
// caía en el #2 (BIB-H6). Para ese otro, el panel dice su estado sin control:
// corregir un playthrough pasado es cosa de Edit game.
export const isStatusTarget = (
  iterations: IterationDetail[],
  selected: IterationDetail,
): boolean => {
  const target = activeOrLastIteration(iterations);
  return target === null || target.id === selected.id;
};

/**
 * El día con el que la ficha dice «Started» de un playthrough (REC-H1): el de
 * juego (de 06:00 a 06:00) si lo marcó una sesión medida, ya sea porque la
 * sesión va antes que el evento o porque el `started` lo escribió la propia
 * sesión al arrancar (mismo instante: `writtenBySession`); el del calendario si
 * es una fecha tecleada. Antes solo miraba lo primero, y una primera partida a
 * las 05:29 del 2 decía «Started 2 Dec» mientras su sesión era del 1.
 */
export const startedDayOf = (
  iteration: Pick<IterationDetail, 'startedAt' | 'startedBySession' | 'startEvent' | 'sessions'>,
): { at: number; bySession: boolean } | null => {
  if (!iteration.startedAt) return null;
  const bySession =
    iteration.startedBySession ||
    (iteration.startEvent !== null &&
      writtenBySession(
        {
          type: 'started',
          occurredAt: iteration.startEvent.occurredAt,
          datePrecision: iteration.startEvent.datePrecision,
        },
        measuredSessionStarts(iteration.sessions),
      ));
  return {
    at: bySession ? playDayMsOf(iteration.startedAt) : iteration.startedAt.getTime(),
    bySession,
  };
};

/**
 * La nota del evento que dejó un playthrough en su estado de ahora (su último
 * evento real), o null si no la tiene. REC-H7: la ficha la enseña junto al
 * estado; antes solo se leía en el historial.
 */
export const statusNoteOf = (
  game: Pick<GameDetail, 'stateHistory'>,
  iterationId: IterationId,
): string | null => {
  const latest = latestRealStateEvent(
    game.stateHistory.filter((event) => event.iterationId === iterationId),
  );
  const note = latest?.note?.trim();
  return note ? note : null;
};
