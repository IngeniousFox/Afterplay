import type { IterationId, StateEventId } from '../../../shared/entityIds';
import type { GameDetail } from '../../../shared/types';
import type { useCreateIteration } from '../hooks/iterations';
import type { useAddStateEvent } from '../hooks/stateEvents';
import { STATUS_TO_STATE_TYPE, type PastStatusKey } from './gameStatus';
import { isTerminal, lastIteration, startedIteration } from './iterations';

// CAMBIAR EL ESTADO DE UN JUEGO, el flujo de «Save status» de la ficha
// (StatusCard) sacado aquí para que Home (la estantería) cambie el estado
// EXACTAMENTE igual: mismo playthrough elegido, mismo `started` delante de un
// playthrough nuevo, mismas mutaciones. Devuelve lo que creó para que quien
// llama pueda deshacerlo (borrar esos eventos y, si lo hubo, ese playthrough).

export type StatusChangeMutations = {
  addIteration: ReturnType<typeof useCreateIteration>;
  addStateEvent: ReturnType<typeof useAddStateEvent>;
};

export type StatusChangeResult = {
  /** El playthrough que tomó el estado; null si no se escribió nada (`unchanged`). */
  iterationId: IterationId | null;
  /** El playthrough creado para este cambio, o null si se usó uno que ya existía. */
  createdIterationId: IterationId | null;
  /** Los eventos creados, en orden. */
  eventIds: StateEventId[];
  /**
   * Nada escrito (V19-6): el juego ya tenía ese estado sin nada en medio (lo
   * dice el main, `StateEvent.unchanged`), o el mismo cambio de ese juego ya
   * estaba en marcha (un confirmar repetido). No hay nada que deshacer.
   */
  unchanged: boolean;
};

// Los juegos con un cambio de estado en marcha. Cuatro confirmar seguidos
// llegaban con la MISMA ficha vieja (sin el playthrough que el primero acababa
// de crear) y cada uno estrenaba otro: cuatro «Beaten», cuatro playthroughs
// (V19-6). Mientras uno corre, otro del mismo juego no escribe nada.
const changing = new Set<string>();

/**
 * La plataforma de un playthrough que se crea sin preguntar: 'Emulated' si el
 * juego es emulado (EMULADORES.md §5), si no su primera plataforma oficial, y
 * sin ninguna, 'PC'. La misma regla en todas las puertas que crean uno solas
 * (este flujo, empezar desde Home: HOM-H8).
 */
export const defaultPlatformOf = (
  game: Pick<GameDetail, 'isEmulated' | 'officialPlatforms'>,
): string => (game.isEmulated ? 'Emulated' : (game.officialPlatforms?.[0] ?? 'PC'));

/**
 * La plataforma de un playthrough que sigue a otro: la del anterior (una
 * segunda vuelta se juega donde la primera), salvo un juego emulado, que
 * siempre es 'Emulated'. Sin anterior, `defaultPlatformOf`.
 */
export const replayPlatformOf = (
  game: Pick<GameDetail, 'isEmulated' | 'officialPlatforms'>,
  previous: string | null,
): string => (game.isEmulated ? 'Emulated' : (previous ?? defaultPlatformOf(game)));

/**
 * El día que dijo la persona (`YYYY-MM-DD`, de calendario: «ayer» es la fecha
 * de ayer, no el día de juego de 06:00 a 06:00) como fecha de un evento con
 * precisión de día; null si no es un día válido (TLK-H18).
 */
export const statedDay = (day: string | null | undefined): Date | null => {
  const match = day ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(day) : null;
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.getMonth() === Number(match[2]) - 1 ? date : null;
};

export type StatusUndoMutations = {
  deleteStateEvent: { mutateAsync: (id: StateEventId) => Promise<unknown> };
  deleteIteration: { mutateAsync: (id: IterationId) => Promise<unknown> };
};

/**
 * Deshace un cambio de estado: borra los eventos que creó (del último al
 * primero) y, si lo hubo, el playthrough que estrenó. El estado anterior vuelve
 * solo, porque se deriva del log. Lo comparten la estantería de Home y el aviso
 * con «Undo» de la ficha (REC-H5).
 */
export const undoStatusChange = async (
  created: Pick<StatusChangeResult, 'eventIds' | 'createdIterationId'>,
  { deleteStateEvent, deleteIteration }: StatusUndoMutations,
): Promise<void> => {
  for (const eventId of [...created.eventIds].reverse()) {
    await deleteStateEvent.mutateAsync(eventId);
  }
  if (created.createdIterationId) await deleteIteration.mutateAsync(created.createdIterationId);
};

export const applyStatusChange = async (
  game: GameDetail,
  pending: PastStatusKey,
  note: string | null,
  { addIteration, addStateEvent }: StatusChangeMutations,
  /** El día que pasó, si la persona lo dijo (Talk); si no, ahora. */
  on: Date | null = null,
): Promise<StatusChangeResult> => {
  if (changing.has(game.id)) {
    return { iterationId: null, createdIterationId: null, eventIds: [], unchanged: true };
  }
  changing.add(game.id);
  try {
    return await writeStatusChange(game, pending, note, { addIteration, addStateEvent }, on);
  } finally {
    changing.delete(game.id);
  }
};

const writeStatusChange = async (
  game: GameDetail,
  pending: PastStatusKey,
  note: string | null,
  { addIteration, addStateEvent }: StatusChangeMutations,
  on: Date | null,
): Promise<StatusChangeResult> => {
  const when = on
    ? ({ occurredAt: on, datePrecision: 'day' } as const)
    : ({ occurredAt: 'now', datePrecision: 'datetime' } as const);
  const activeIteration = startedIteration(game.iterations);
  const lastIt = lastIteration(game.iterations);
  const lastIsTerminal = isTerminal(lastIt);

  // SPEC 4 — retomar "Playing" después de un final (Beaten/Dropped) es un
  // playthrough nuevo, no una reapertura del anterior; on_hold/resting sí
  // reutilizan la misma iteración, solo estaba en pausa.
  //
  // Salvo en un ENDLESS: no tiene playthroughs discretos, así que volver a
  // jugar tras un Dropped (opción válida de endless) retoma SIEMPRE su
  // contenedor único — sin esto se le creaba una segunda iteración a un
  // juego cuyo modelo entero es que solo hay una. Misma regla que
  // resolveIterationForPlay en el main (el camino del watcher/Play).
  const needsNewIteration =
    !activeIteration && (!lastIt || (lastIsTerminal && pending === 'playing' && !game.endless));

  let iterationId = needsNewIteration ? undefined : (activeIteration?.id ?? lastIt?.id);
  let createdIterationId: IterationId | null = null;
  const eventIds: StateEventId[] = [];

  if (!iterationId) {
    const iteration = await addIteration.mutateAsync({
      gameId: game.id,
      // EMULADORES.md §5 — un juego emulado se juega en 'Emulated', venga
      // el playthrough por donde venga. Esta rama miraba solo
      // officialPlatforms, así que el MISMO juego emulado nacía con
      // 'Nintendo 64' si el playthrough lo creaba este menú y con
      // 'Emulated' si lo creaba el watcher (resolveIterationForPlay en el
      // main sí mira isEmulated): el chip de plataforma del panel y el
      // filtro de plataforma decían una cosa u otra según la puerta.
      // REC-H4: una segunda vuelta se juega donde la anterior. Antes nacía en
      // la primera plataforma oficial y un juego de Steam pasaba a ser de
      // «PlayStation 4» por retomarlo (y la fusión se quedaba con esa).
      playedPlatform: replayPlatformOf(game, lastIt?.playedPlatform ?? null),
      origin: 'Purchased',
      format: 'digital',
    });
    iterationId = iteration.id;
    createdIterationId = iteration.id;

    // Un playthrough nuevo siempre arranca por "Playing" en el log — si
    // no, el historial empezaría directo en "Completado"/"Dropped" sin
    // haber pasado nunca por "Jugando". Modelo v2: ese evento ES además
    // la fecha de inicio del playthrough (derivada al leer), sin sesión
    // marcadora aparte.
    if (pending !== 'playing') {
      const started = await addStateEvent.mutateAsync({
        iterationId,
        type: 'started',
        ...when,
        note: null,
      });
      eventIds.push(started.id);
    }
  }

  const event = await addStateEvent.mutateAsync({
    iterationId,
    type: STATUS_TO_STATE_TYPE[pending],
    ...when,
    note,
  });
  // El main no escribe el mismo estado dos veces seguidas (devuelve el que ya
  // estaba): ese id no es de este cambio y un «Undo» no debe borrarlo.
  if (!event.unchanged) eventIds.push(event.id);
  return {
    iterationId,
    createdIterationId,
    eventIds,
    unchanged: eventIds.length === 0 && createdIterationId === null,
  };
};
