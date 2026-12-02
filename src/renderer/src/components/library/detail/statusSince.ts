import type { GameDetail } from '../../../../../shared/types';
import { measuredSessionStarts, stateEventDayOf } from '../../../../../shared/eventDay';
import { dateByPrecision, dayMonthShort } from './elevation/words';

// DESDE CUÁNDO ESTÁ EN SU ESTADO, para el control de estado de la ficha:
// «since 22 Oct» mientras dura, «on 24 Nov» si lo terminaste o lo dejaste, con
// la precisión que de verdad se sabe. Puro.
//
// El día de un `started` que escribió la primera sesión al arrancar es el de
// juego, de 06:00 a 06:00, como la sesión (`shared/eventDay`): una partida
// empezada a las 00:27 del día 2 dice «since 1 Dec».

/** «since 22 Oct», «on 24 Nov», «since October 2025», o null sin evento con fecha. */
export const statusSince = (
  game: Pick<GameDetail, 'stateHistory' | 'iterations'>,
  now: number,
): string | null => {
  const last = game.stateHistory
    .filter((event) => event.type !== 'plan_to_play')
    .reduce<GameDetail['stateHistory'][number] | null>(
      (latest, event) =>
        latest === null || event.occurredAt.getTime() > latest.occurredAt.getTime()
          ? event
          : latest,
      null,
    );
  if (!last || last.datePrecision === 'unknown') return null;
  const exact = last.datePrecision === 'datetime' || last.datePrecision === 'day';
  const starts = measuredSessionStarts(game.iterations.flatMap((iteration) => iteration.sessions));
  const at = exact ? stateEventDayOf(last, starts).getTime() : last.occurredAt.getTime();
  const said = exact ? dayMonthShort(at, now) : dateByPrecision(at, last.datePrecision, now);
  if (!said) return null;
  if (last.type === 'completed' || last.type === 'dropped')
    return exact ? `on ${said}` : `in ${said}`;
  return `since ${said}`;
};
