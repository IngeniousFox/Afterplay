import type { IterationDetail, IterationEdgeEvent } from '../../../../../shared/types';
import {
  END_EVENT_STATUS_KEYS,
  ENDLESS_STATUS_OPTIONS,
  NORMAL_STATUS_OPTIONS,
  STATE_TO_STATUS_KEY,
} from '../../../lib/gameStatus';
import type { PastStatusKey, StatusKey } from '../../../lib/gameStatus';
import type { PrecisionDateValue } from '../add-game/DateWithPrecisionPicker';
import { toPickerValue } from '../add-game/precisionDate';
import type { ManualPlaythroughEntry } from '../add-game/types';
import type { IterationId } from '../../../../../shared/entityIds';
import {
  measuredSessionStarts,
  stateEventDayOf,
  type SessionStartLike,
} from '../../../../../shared/eventDay';

// El estado tal y como lo lleva el formulario de Edit: los estados que se
// pueden escribir MÁS 'unplayed', que no es una elección sino la verdad de un
// playthrough sin ningún evento de estado (un juego añadido sin jugar). Antes
// el formulario no tenía forma de decir "sin estado", caía a 'beaten' (o a
// 'resting' en un endless) y CUALQUIER guardado — cambiar solo la ruta, por
// ejemplo — escribía ese Beaten en el log sin que nadie lo hubiera elegido.
export type EditStatusKey = PastStatusKey | 'unplayed';

// 'unplayed' solo se ofrece mientras el playthrough NO tiene estado: no es una
// forma de borrar uno que ya existe (eso se hace en el History de la ficha).
export const editStatusOptions = (endless: boolean, hasStatus: boolean): EditStatusKey[] => {
  const options = endless ? ENDLESS_STATUS_OPTIONS : NORMAL_STATUS_OPTIONS;
  return hasStatus ? options : ['unplayed', ...options];
};

// Al marcar/desmarcar "Endless" el estado del formulario puede quedar
// apuntando a una opción que el dropdown del OTRO tipo de juego ni ofrece (en
// los dos sentidos). Si sigue siendo una opción válida se conserva; si no,
// cae al MISMO default de siempre ('resting' para un endless, 'beaten' para un
// juego normal), salvo que el playthrough no tenga estado: entonces vuelve a
// 'unplayed', que no escribe nada al guardar — marcar la casilla no es elegir
// un estado.
export const statusAfterEndlessToggle = (
  current: EditStatusKey,
  nextEndless: boolean,
  hasStatus: boolean,
): EditStatusKey => {
  if (editStatusOptions(nextEndless, hasStatus).includes(current)) return current;
  if (!hasStatus) return 'unplayed';
  return nextEndless ? 'resting' : 'beaten';
};

// Si el estado elegido deja fecha de salida ("Finished / left"). 'unplayed'
// nunca la deja.
export const statusLeavesEndDate = (status: EditStatusKey): boolean =>
  status !== 'unplayed' && END_EVENT_STATUS_KEYS.includes(status);

// La decisión de si un guardado de Edit escribe estado, y cuál: solo si el
// usuario eligió uno de verdad y es distinto del que ya había (`force`: la
// conversión a endless, que acaba de vaciar el historial y por eso escribe
// aunque coincida). 'unplayed' no se escribe nunca: no hay evento que lo
// represente, y solo puede estar en el formulario si no había estado.
export const statusToWrite = (
  formStatus: EditStatusKey,
  previousStatus: StatusKey | null,
  force = false,
): PastStatusKey | null => {
  if (formStatus === 'unplayed') return null;
  return force || formStatus !== previousStatus ? formStatus : null;
};

// Formulario único para juego + la iteración que se esté viendo/creando en
// el momento de guardar (SPEC 4.5: "nuevo manual" vs "editar existente" son
// dos modos del MISMO formulario, no dos pantallas separadas).
export type EditGameFormValues = {
  title: string;
  installDirectory: string;
  installSizeBytes: number | null;
  executablePath: string;
  notes: string;
  endless: boolean;
  isEmulated: boolean;
  // Linux: cómo arranca el juego ESTE PC. '' es «lo que decida Afterplay».
  linuxLaunch: { runner: string; options: string; prefix: string };

  // Solo dos modos: o se está editando un playthrough YA guardado, o el juego
  // no tiene ninguno todavía. El antiguo modo 'new' desapareció — los nuevos
  // ya no secuestran este formulario de uno en uno, se apilan en
  // `newPlaythroughs` como en Add Game.
  iterationMode: 'none' | 'existing';
  selectedIterationId: IterationId | null;
  // Playthroughs manuales preparados en ESTA edición y todavía sin crear. Se
  // acumulan visualmente y solo se escriben al guardar; a partir de ahí ya son
  // playthroughs normales y aparecen en el desplegable.
  newPlaythroughs: ManualPlaythroughEntry[];
  label: string;
  started: PrecisionDateValue | null;
  finished: PrecisionDateValue | null;
  extraContent: boolean;
  status: EditStatusKey;
  platform: string;
  format: 'digital' | 'physical';
  origin: string;
  hoursPlayed: string;
};

// El valor de picker (fecha+precisión) de un evento de borde del playthrough
// (modelo v2: las fechas viven en el log de estados — ver IterationDetail).
// Un 'datetime' (eventos creados en vivo por la app, con hora real) cae a
// 'day' en el picker, que no maneja horas — pero solo degrada la precisión
// guardada si el usuario TOCA la fecha (EditGameModal solo parchea si
// cambió).
//
// El borde de INICIO (un `started`) que escribió una sesión al arrancar abre en
// su día de juego (`shared/eventDay`): el de las 00:27 del 2 dice el 1, como la
// ficha. Para eso se pasan las sesiones de su playthrough en `startSessions`
// (solo con el borde de inicio: el de fin nunca es un `started`). El guardado
// compara contra este MISMO valor (`saveExistingIteration`), así que abrir y
// guardar sin tocarlo no reescribe la fecha guardada.
export const edgeEventPickerValue = (
  event: IterationEdgeEvent | null,
  startSessions?: readonly SessionStartLike[],
): PrecisionDateValue | null => {
  if (!event) return null;
  const day = startSessions
    ? stateEventDayOf({ type: 'started', ...event }, measuredSessionStarts(startSessions))
    : event.occurredAt;
  return toPickerValue(day, event.datePrecision);
};

// La parte del formulario que sale de UNA iteración.
export type IterationFormValues = Pick<
  EditGameFormValues,
  | 'label'
  | 'started'
  | 'finished'
  | 'extraContent'
  | 'status'
  | 'platform'
  | 'format'
  | 'origin'
  | 'hoursPlayed'
>;

// El mapeo "iteración -> formulario", en UN solo sitio. Estas mismas nueve
// reglas se escribían a mano en dos: buildDefaults (EditGameModal, al abrir
// el modal) y loadIteration (IterationSection, al cambiar de playthrough en
// el desplegable o tras "Remove playthrough"). Ya habían derivado — para una
// iteración sin currentState, una caía a 'beaten' siempre y la otra a
// 'resting'/'beaten' según el tipo de juego —, y con dos copias cualquier
// campo nuevo (o cualquier cambio de la regla de startedBySession) carga el
// formulario distinto según por dónde hayas llegado a él.
export const iterationFormValues = (iteration: IterationDetail | null): IterationFormValues => ({
  label: iteration?.label ?? '',
  // Modelo v2 — las fechas de borde SON eventos del log. Solo entran al
  // formulario (editables) cuando su dueño es un evento: un inicio que viene
  // de una sesión MEDIDA (startedBySession) se queda fuera (null) y su campo
  // se pinta en solo lectura — una medición no se falsea.
  started:
    iteration && !iteration.startedBySession
      ? edgeEventPickerValue(iteration.startEvent, iteration.sessions)
      : null,
  finished: iteration ? edgeEventPickerValue(iteration.endEvent) : null,
  extraContent: iteration?.extraContent ?? false,
  // Sin estado = 'unplayed', en un juego normal y en un endless: el
  // formulario dice la verdad, y guardar sin tocar el dropdown no escribe
  // nada (statusToWrite). El cast es seguro: currentState sale de
  // latestRealStateEvent, que ignora 'plan_to_play'.
  status: iteration?.currentState
    ? (STATE_TO_STATUS_KEY[iteration.currentState] as PastStatusKey)
    : 'unplayed',
  platform: iteration?.playedPlatform ?? 'Steam',
  format: iteration?.format ?? 'digital',
  origin: iteration?.origin ?? 'Purchased',
  hoursPlayed:
    iteration?.manualTotalPlayed !== null && iteration?.manualTotalPlayed !== undefined
      ? String(iteration.manualTotalPlayed)
      : '',
});

// EMPTY_ITERATION_FIELDS desapareció con el modo 'new': ya no hace falta
// vaciar el formulario para preparar un playthrough nuevo, porque los nuevos
// viven en su propia lista (`newPlaythroughs`) y arrancan de
// EMPTY_MANUAL_PLAYTHROUGH, el mismo molde que usa Add Game.

// El aviso de unas horas que no valen (HoursPlayedProblem). Un solo campo de
// horas a la vez en Edit game (IterationSection o EndlessSection): un id fijo.
export const HOURS_PROBLEM_ID = 'edit-game-hours-problem';
