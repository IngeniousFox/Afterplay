import { latestRealStateEvent } from '../../../../../shared/playthroughState';
import type { GameDetail } from '../../../../../shared/types';
import type { IterationId } from '../../../../../shared/entityIds';
import { finishedBeforeStarted, parseIsoDate, toPickerValue } from '../add-game/precisionDate';
import type { PrecisionDateValue } from '../add-game/precisionDate';
import { statusLeavesEndDate } from './types';
import type { EditGameFormValues } from './types';

// LO QUE EDIT GAME NO DEJA GUARDAR, dicho junto a su campo. Puros: quien los
// usa pinta el aviso y apaga «Save changes» mientras haya alguno.

/** BIB-H2: un juego sin título no se guarda (antes se cerraba sin decir nada). */
export const titleProblem = (title: string): string | null =>
  title.trim() === '' ? 'Give the game a title.' : null;

// El evento que deja el playthrough en su estado de ahora ANTES del que se
// escribe o corrige como «Finished / left»: si el playthrough tiene ya un fin,
// el evento anterior a ese fin; si no, el último (el `started`, casi siempre).
const eventBeforeFinish = (
  game: GameDetail,
  iterationId: IterationId,
): GameDetail['stateHistory'][number] | null => {
  const iteration = game.iterations.find((it) => it.id === iterationId);
  const events = game.stateHistory.filter(
    (event) => event.iterationId === iterationId && event.id !== iteration?.endEvent?.id,
  );
  return latestRealStateEvent(events) ?? null;
};

/**
 * BIB-H3: el fin que se va a guardar no puede caer antes del inicio ni antes
 * del último cambio de estado del playthrough. Con un fin anterior, el evento
 * nuevo quedaba detrás del `started` en el log, el estado del juego seguía
 * siendo el de antes y el que eligió la persona no se veía en ningún sitio.
 */
export const finishedProblem = (
  game: GameDetail,
  values: Pick<EditGameFormValues, 'status' | 'started' | 'finished' | 'selectedIterationId'>,
): string | null => {
  if (!values.finished || !statusLeavesEndDate(values.status)) return null;
  const iteration = game.iterations.find((it) => it.id === values.selectedIterationId);
  // El inicio tal y como queda: el del formulario o, si sale de una sesión
  // medida (no está en el formulario), el de esa sesión.
  const started =
    values.started ??
    (iteration?.startedAt ? toPickerValue(iteration.startedAt, 'datetime') : null);
  if (finishedBeforeStarted(started, values.finished)) {
    return '“Finished / left” can’t be before “Started”.';
  }
  if (!iteration) return null;
  const previous = eventBeforeFinish(game, iteration.id);
  const previousDay = previous ? toPickerValue(previous.occurredAt, previous.datePrecision) : null;
  if (previousDay && finishedBeforeStarted(previousDay, values.finished)) {
    return '“Finished / left” can’t be before the playthrough’s last status change.';
  }
  return null;
};

/**
 * El instante con el que se guarda un «Finished / left» elegido a mano. El
 * picker solo sabe de días: el 1 de diciembre es las 00:00, y un `started`
 * de ese mismo día a las 19:00 quedaba DESPUÉS del fin, así que el estado
 * elegido no se aplicaba (BIB-H3). Si el día elegido es el del último cambio
 * de estado, el fin se pone justo en ese instante: a igual hora gana el
 * evento escrito después, que es este.
 */
export const finishedInstant = (
  game: GameDetail,
  iterationId: IterationId,
  finished: PrecisionDateValue,
): Date => {
  const chosen = parseIsoDate(finished.isoDate);
  const previous = eventBeforeFinish(game, iterationId);
  // Un evento sin fecha ('unknown') no dice cuándo pasó: no empuja nada.
  if (!previous || previous.datePrecision === 'unknown') return chosen;
  if (previous.occurredAt.getTime() <= chosen.getTime()) return chosen;
  return new Date(previous.occurredAt.getTime());
};
