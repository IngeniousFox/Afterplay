import { parseLaunchOptions } from '../../../../../shared/linuxLaunch';
import { closesOpenSession, latestRealStateEvent } from '../../../../../shared/playthroughState';
import { STATE_TO_STATUS_KEY, STATUS_TO_STATE_TYPE } from '../../../../../shared/gameStatus';
import type { GameDetail } from '../../../../../shared/types';
import { GAME_TITLE_MAX } from '../../../../../shared/gameTitle';
import type { IterationId } from '../../../../../shared/entityIds';
import { countedManualHours } from '../../../../../shared/domain/hours';
import { measuredSessionStarts, stateEventDayOf } from '../../../../../shared/eventDay';
import { playDayOf } from '../../../../../shared/playDay';
import { hoursProblem } from '../add-game/fieldChecks';
import { finishedBeforeStarted, parseIsoDate, toPickerValue } from '../add-game/precisionDate';
import type { PrecisionDateValue } from '../add-game/precisionDate';
import { statusLeavesEndDate, statusToWrite } from './types';
import type { EditGameFormValues } from './types';

// LO QUE EDIT GAME NO DEJA GUARDAR, dicho junto a su campo. Puros: quien los
// usa pinta el aviso y apaga «Save changes» mientras haya alguno.

/**
 * BIB-H2: un juego sin título no se guarda (antes se cerraba sin decir nada).
 * DAT-H2: ni uno de más de GAME_TITLE_MAX caracteres (uno guardado antes del
 * tope se dice al abrir Edit, con lo que sobra, y se acorta ahí).
 */
export const titleProblem = (title: string): string | null => {
  if (title.trim() === '') return 'Give the game a title.';
  const extra = title.trim().length - GAME_TITLE_MAX;
  return extra > 0
    ? `A title can have up to ${GAME_TITLE_MAX} characters. Remove ${extra} to save.`
    : null;
};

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
  // medida (no está en el formulario), el día de juego de esa sesión, el que
  // enseña el campo.
  const started =
    values.started ??
    (iteration?.startedAt
      ? toPickerValue(
          iteration.startedBySession ? playDayOf(iteration.startedAt) : iteration.startedAt,
          'datetime',
        )
      : null);
  if (finishedBeforeStarted(started, values.finished)) {
    return '“Finished / left” can’t be before “Started”.';
  }
  if (!iteration) return null;
  const previous = eventBeforeFinish(game, iteration.id);
  // Por el día que se dice de ese evento: un `started` escrito por una sesión,
  // por su día de juego (`shared/eventDay`). `finishedInstant` pone igualmente
  // el fin justo después de él.
  const previousDay = previous
    ? toPickerValue(
        stateEventDayOf(previous, measuredSessionStarts(iteration.sessions)),
        previous.datePrecision,
      )
    : null;
  if (previousDay && finishedBeforeStarted(previousDay, values.finished)) {
    return '“Finished / left” can’t be before the playthrough’s last status change.';
  }
  return null;
};

/**
 * V14-2: el problema de las horas en Edit game. Igual que en el alta
 * (`hoursProblem`), salvo cuando el campo sigue con el valor GUARDADO y ese
 * valor no vale (un -10 de una versión anterior, de antes de que Edit los
 * rechazara): entonces se dice de dónde sale y que cuenta como 0 hasta que se
 * cambie. Sigue sin dejar guardar, porque la escritura no acepta negativos.
 */
export const editHoursProblem = (raw: string, stored: number | null | undefined): string | null => {
  if (
    typeof stored === 'number' &&
    countedManualHours(stored) !== stored &&
    raw.trim() === String(stored)
  ) {
    return `An earlier version of Afterplay saved ${stored} hours here. They count as 0 until you change them.`;
  }
  return hoursProblem(raw);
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

/**
 * Lo que dice Edit antes de guardar un estado que cierra sesión (Beaten,
 * Dropped, On hold, Resting) en un playthrough que está EN MARCHA: un juego no
 * puede quedar terminado y «jugando ahora» a la vez. La sesión de este PC se
 * cierra al guardar, con su tiempo real (como Stop); la de otro PC no se toca
 * (la cierra su dueño), y se dice. Null si el guardado no escribe un estado
 * así o no hay sesión en marcha.
 */
export type RunningSessionNotice =
  { readonly where: 'here' } | { readonly where: 'elsewhere'; readonly deviceId: string } | null;

export const runningSessionNotice = (
  iteration: Pick<GameDetail['iterations'][number], 'sessions' | 'currentState'> | null,
  formStatus: EditGameFormValues['status'],
  thisDeviceId: string | null,
): RunningSessionNotice => {
  if (!iteration) return null;
  const previous = iteration.currentState ? STATE_TO_STATUS_KEY[iteration.currentState] : null;
  const write = statusToWrite(formStatus, previous ?? null);
  if (write === null || !closesOpenSession(STATUS_TO_STATE_TYPE[write])) return null;
  // Desde un estado que ya cerraba sesión (Beaten → Dropped…) el guardado
  // corrige el tipo de ese evento y no cierra nada: no hay qué avisar.
  if (iteration.currentState && closesOpenSession(iteration.currentState)) return null;
  const open = iteration.sessions.filter((session) => session.endedAt === null);
  if (open.length === 0) return null;
  const own = open.find((session) => thisDeviceId !== null && session.deviceId === thisDeviceId);
  if (own) return { where: 'here' };
  // Sin saber aún cuál es este PC (la lista de dispositivos no ha llegado),
  // no se afirma que sea de otro.
  if (thisDeviceId === null) return null;
  return { where: 'elsewhere', deviceId: String(open[0]?.deviceId) };
};

/** What is wrong with the launch options typed for a game on Linux, or null. */
export const launchOptionsProblem = (text: string): string | null => {
  const parsed = parseLaunchOptions(text);
  return parsed.ok ? null : parsed.problem;
};
