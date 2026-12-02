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
  iterationId: IterationId;
  /** El playthrough creado para este cambio, o null si se usó uno que ya existía. */
  createdIterationId: IterationId | null;
  /** Los eventos creados, en orden. */
  eventIds: StateEventId[];
};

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

export const applyStatusChange = async (
  game: GameDetail,
  pending: PastStatusKey,
  note: string | null,
  { addIteration, addStateEvent }: StatusChangeMutations,
  /** El día que pasó, si la persona lo dijo (Talk); si no, ahora. */
  on: Date | null = null,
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
      playedPlatform: defaultPlatformOf(game),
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
  eventIds.push(event.id);
  return { iterationId, createdIterationId, eventIds };
};
