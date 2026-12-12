import { endsPlaythrough } from '../../../../../shared/playthroughState';
import type { GameDetail } from '../../../../../shared/types';
// Imports de valor (no `import type`): estos hooks solo se usan aquí dentro
// de `ReturnType<typeof ...>`, y TypeScript no permite `typeof` sobre un
// binding importado como type-only (TS1361).
import { useResetEndlessState, useSetLinuxLaunch, useUpdateGame } from '../../../hooks/games';
import { useCreateIteration, useUpdateIteration } from '../../../hooks/iterations';
import {
  useAddStateEvent,
  useDeleteStateEvent,
  useUpdateStateEvent,
} from '../../../hooks/stateEvents';
import { addManualPlaythrough } from '../add-game/handleSave';
import {
  END_EVENT_STATUS_KEYS,
  STATE_TO_STATUS_KEY,
  STATUS_TO_STATE_TYPE,
} from '../../../lib/gameStatus';
import { activeOrLastIteration } from '../../../lib/iterations';
import { parseIsoDate } from '../add-game/precisionDate';
import { DEFAULT_FORM_VALUES, parseOptionalNumber } from '../add-game/types';
import { finishedInstant } from './checks';
import { edgeEventPickerValue, statusToWrite } from './types';
import type { EditGameFormValues } from './types';
import type { IterationId } from '../../../../../shared/entityIds';

// Los tres pasos de handleSave (EditGameModal), extraídos como funciones con
// nombre — cada uno es uno de los tres caminos mutuamente excluyentes que
// puede tomar el guardado (endless / nueva iteración / iteración existente),
// más el patch base común a los tres. El orden de los `await` DENTRO de cada
// función es el mismo que tenía el bloque original: hay dependencias de
// datos reales entre ellos (p.ej. `iteration.id` solo existe tras crearla).

export const saveBaseGamePatch = async (
  game: GameDetail,
  values: EditGameFormValues,
  updateGame: ReturnType<typeof useUpdateGame>,
): Promise<void> => {
  await updateGame.mutateAsync({
    id: game.id,
    patch: {
      title: values.title.trim() || game.title,
      installDirectory: values.installDirectory.trim() || null,
      installSizeBytes: values.installDirectory.trim() ? values.installSizeBytes : null,
      // Marcarlo como emulado retira el .exe propio: lo vigilado pasa a
      // ser el emulador, no el juego (EMULADORES.md §5).
      executablePath: values.isEmulated ? null : values.executablePath.trim() || null,
      notes: values.notes.trim() || null,
      endless: values.endless,
      isEmulated: values.isEmulated,
    },
  });
};

// Linux: solo si cambió, y nunca fuera de Linux (la ficha no lo trae).
export const saveLinuxLaunch = async (
  game: GameDetail,
  values: EditGameFormValues,
  setLinuxLaunch: ReturnType<typeof useSetLinuxLaunch>,
): Promise<void> => {
  if (!game.linuxLaunch) return;
  const next = {
    runner: values.linuxLaunch.runner || null,
    options: values.linuxLaunch.options.trim(),
    prefix: values.linuxLaunch.prefix.trim() || null,
  };
  const { runner, options, prefix } = game.linuxLaunch;
  if (next.runner === runner && next.options === options && next.prefix === prefix) return;
  await setLinuxLaunch.mutateAsync({ id: game.id, settings: next });
};

type EndlessMutations = {
  resetEndlessState: ReturnType<typeof useResetEndlessState>;
  updateIteration: ReturnType<typeof useUpdateIteration>;
  addIteration: ReturnType<typeof useCreateIteration>;
  addStateEvent: ReturnType<typeof useAddStateEvent>;
};

// ── Juego endless ──────────────────────────────────────────────────────
// Convertirlo desde normal limpia los desenlaces y marcadores de partida
// discreta CONSERVANDO las sesiones trackeadas y las horas manuales (ver
// resetEndlessState) — sin esto el juego seguía saliendo como "Beaten" por
// un playthrough que conceptualmente ya no existe, pero borrar iteraciones
// enteras se llevaba lo medido por el watcher.
export const saveEndlessIteration = async (
  game: GameDetail,
  values: EditGameFormValues,
  mutations: EndlessMutations,
): Promise<void> => {
  const { resetEndlessState, updateIteration, addIteration, addStateEvent } = mutations;

  const converting = !game.endless;
  if (converting) {
    await resetEndlessState.mutateAsync(game.id);
  }

  // El playthrough CONTENEDOR del endless (el que agrupa sesiones, horas
  // manuales y estado — mismo shape que crea Add Game): se actualiza el
  // existente o se crea uno si no hay ninguno.
  const container = activeOrLastIteration(game.iterations);
  const manualHours = parseOptionalNumber(values.hoursPlayed);

  if (container) {
    await updateIteration.mutateAsync({
      id: container.id,
      patch: { manualTotalPlayed: manualHours },
    });
    // Tras una conversión el historial acaba de limpiarse entero (el
    // currentState del prop es una foto vieja) — el estado elegido se
    // escribe SIEMPRE; sin conversión, solo si cambió de verdad. Y nunca uno
    // que el usuario no eligió: 'unplayed' (sin estado) no escribe nada.
    const previousStatus =
      !converting && container.currentState ? STATE_TO_STATUS_KEY[container.currentState] : null;
    const status = statusToWrite(values.status, previousStatus, converting);
    if (status) {
      await addStateEvent.mutateAsync({
        iterationId: container.id,
        type: STATUS_TO_STATE_TYPE[status],
        occurredAt: 'now',
        datePrecision: 'datetime',
        note: null,
      });
    }
  } else {
    const iteration = await addIteration.mutateAsync({
      gameId: game.id,
      label: null,
      playedPlatform: values.platform || DEFAULT_FORM_VALUES.platform,
      origin: values.origin || DEFAULT_FORM_VALUES.origin,
      format: values.format,
      manualTotalPlayed: manualHours,
    });
    const status = statusToWrite(values.status, null, true);
    if (status) {
      await addStateEvent.mutateAsync({
        iterationId: iteration.id,
        type: STATUS_TO_STATE_TYPE[status],
        occurredAt: 'now',
        datePrecision: 'datetime',
        note: null,
      });
    }
  }
};

type NewIterationMutations = {
  addIteration: ReturnType<typeof useCreateIteration>;
  addStateEvent: ReturnType<typeof useAddStateEvent>;
};

// Crea los playthroughs que se hayan ido apilando en esta edición, en orden.
// Modelo v2: las fechas del playthrough manual SON sus eventos, no hay
// sesiones marcadoras. Reusa addManualPlaythrough, exactamente la misma
// función con la que Add Game crea sus "extraPlaythroughs".
export const saveNewPlaythroughs = async (
  game: GameDetail,
  values: EditGameFormValues,
  mutations: NewIterationMutations,
): Promise<void> => {
  for (const entry of values.newPlaythroughs) {
    await addManualPlaythrough(game.id, { ...entry, status: entry.pastStatus }, mutations);
  }
};

type ExistingIterationMutations = {
  updateIteration: ReturnType<typeof useUpdateIteration>;
  updateStateEvent: ReturnType<typeof useUpdateStateEvent>;
  addStateEvent: ReturnType<typeof useAddStateEvent>;
  deleteStateEvent: ReturnType<typeof useDeleteStateEvent>;
};

export const saveExistingIteration = async (
  game: GameDetail,
  values: EditGameFormValues,
  iterationId: IterationId,
  mutations: ExistingIterationMutations,
): Promise<void> => {
  const { updateIteration, updateStateEvent, addStateEvent, deleteStateEvent } = mutations;

  await updateIteration.mutateAsync({
    id: iterationId,
    patch: {
      playedPlatform: values.platform,
      origin: values.origin,
      format: values.format,
      extraContent: values.extraContent,
      manualTotalPlayed: parseOptionalNumber(values.hoursPlayed),
      // Vacía también se manda (BIB-H10): el main la guarda como «sin
      // etiqueta propia» y el playthrough vuelve a llamarse «Playthrough N».
      // Antes una etiqueta vaciada se ignoraba y «NG+» se quedaba.
      label: values.label.trim(),
    },
  });

  const originalIteration = game.iterations.find((it) => it.id === iterationId);

  // Fechas Started/Finished corregidas — modelo v2: la fecha ES el evento,
  // así que corregirla es parchear ese evento. Solo si la fecha era
  // editable (había evento dueño y no venía de una sesión medida — si no,
  // ni siquiera está en el formulario) y el valor cambió de verdad.
  //
  // Un draft a null (borrado con la X del picker) deja el evento SIN FECHA
  // ('unknown', BIB-H9): antes se ignoraba y la fecha volvía al reabrir. El
  // evento se queda (borrarlo cambiaría el estado, para eso está el History)
  // y su instante sigue de ancla para el orden del log.
  if (originalIteration) {
    const edges = [
      {
        event: originalIteration.startedBySession ? null : originalIteration.startEvent,
        draft: values.started,
        isEnd: false,
      },
      { event: originalIteration.endEvent, draft: values.finished, isEnd: true },
    ];
    for (const { event, draft, isEnd } of edges) {
      if (!event) continue;
      // Contra lo que enseñó el formulario (`iterationFormValues`): un
      // `started` escrito por una sesión se enseña en su día de juego, y si
      // no se toca no se reescribe.
      const original = edgeEventPickerValue(event, isEnd ? undefined : originalIteration.sessions);
      if (!draft) {
        if (original) {
          await updateStateEvent.mutateAsync({
            id: event.id,
            patch: { datePrecision: 'unknown' },
          });
        }
        continue;
      }
      if (
        original &&
        original.isoDate === draft.isoDate &&
        original.precision === draft.precision
      ) {
        continue;
      }
      await updateStateEvent.mutateAsync({
        id: event.id,
        patch: {
          // El fin, nunca antes del cambio de estado que cierra (BIB-H3).
          occurredAt: isEnd
            ? finishedInstant(game, iterationId, draft)
            : parseIsoDate(draft.isoDate),
          datePrecision: draft.precision,
        },
      });
    }
  }

  const previousStatus = originalIteration?.currentState
    ? STATE_TO_STATUS_KEY[originalIteration.currentState]
    : null;

  // Cambiar el estado desde este modal es CORREGIR el playthrough ("estaba
  // mal apuntado"), nunca registrar que ha pasado algo nuevo — para eso está
  // el menú Status de la ficha, que sí apila eventos. La única excepción es
  // On Hold → Playing: On Hold no es un desenlace, es una pausa REAL del
  // mismo playthrough, así que volver a Playing es retomarlo (mismo gesto
  // que el menú Status), no borrar la pausa.
  //
  // Un playthrough SIN estado se carga como 'unplayed' y statusToWrite lo
  // deja en null: guardar sin elegir un estado no escribe ninguno (antes caía
  // al último else y apuntaba un Beaten de hoy que nadie había elegido).
  const status = statusToWrite(values.status, previousStatus);
  if (status) {
    const newType = STATUS_TO_STATE_TYPE[status];
    const leavesEndDate = END_EVENT_STATUS_KEYS.includes(status);
    const resumeNow = {
      iterationId,
      type: 'started' as const,
      occurredAt: 'now' as const,
      datePrecision: 'datetime' as const,
      note: null,
    };
    if (originalIteration?.endEvent && leavesEndDate) {
      // Un estado con fecha de salida apuntado mal → otro (Beaten → Dropped,
      // Hold → Beaten…): se corrige el TIPO de ese mismo evento conservando
      // su fecha, en vez de añadir uno nuevo fechado hoy — que dejaba el
      // estado viejo en el historial y uno "de hoy" sin sentido para una
      // partida del pasado.
      await updateStateEvent.mutateAsync({
        id: originalIteration.endEvent.id,
        patch: { type: newType },
      });
    } else if (originalIteration?.endEvent && originalIteration.currentState === 'on_hold') {
      // On Hold → Playing: retomar el MISMO playthrough. La pausa fue real y
      // se queda en el historial; se apila el 'started' del regreso.
      await addStateEvent.mutateAsync(resumeNow);
    } else if (originalIteration?.endEvent) {
      // Beaten/Dropped → Playing: ese final nunca pasó, así que se RETIRA
      // del log en vez de apilar un 'started' fechado hoy — que dejaba el
      // desenlace falso en el historial Y un inicio inventado. Solo caen los
      // desenlaces de verdad (completed/dropped): las pausas (on_hold) son
      // historia real y se conservan, y 'plan_to_play' ni cuenta ni se toca
      // — es historial de intención y con fechas manuales del pasado puede
      // caer en cualquier punto del log.
      const iterationEvents = game.stateHistory.filter(
        (event) => event.iterationId === iterationId && event.type !== 'plan_to_play',
      );
      const lastStartedIndex = iterationEvents.map((event) => event.type).lastIndexOf('started');
      if (lastStartedIndex >= 0) {
        const doomed = iterationEvents
          .slice(lastStartedIndex + 1)
          .filter((event) => endsPlaythrough(event.type));
        for (const event of doomed) {
          await deleteStateEvent.mutateAsync(event.id);
        }
        // Si lo último que queda tras la corrección es una pausa ([started,
        // on_hold, completed] sin el completed), el playthrough volvería a
        // On Hold y no al Playing elegido — se apila el started del regreso,
        // igual que el resume del menú Status.
        const remaining = iterationEvents.filter((event) => !doomed.includes(event));
        if (remaining[remaining.length - 1]?.type !== 'started') {
          await addStateEvent.mutateAsync(resumeNow);
        }
      } else {
        // Manual creado ya terminado ([dropped] a secas, sin 'started'):
        // borrarlo dejaría el playthrough en Unplayed, no en Playing — el
        // desenlace se RECONVIERTE en el inicio conservando su fecha.
        await updateStateEvent.mutateAsync({
          id: originalIteration.endEvent.id,
          patch: { type: 'started' },
        });
      }
    } else {
      await addStateEvent.mutateAsync({
        iterationId,
        type: newType,
        // Playing → Beaten/Dropped/Hold: el picker "Finished / left" se
        // vuelve editable en cuanto eliges uno de esos estados, y su fecha
        // (si la fijas) fecha el evento — sin fecha, ahora, como un cambio en
        // vivo (`'now'`: el main cierra la sesión viva como el Stop). Una
        // fecha elegida se respeta en el evento, y la sesión que esté en
        // marcha en este PC se cierra igualmente como el Stop, con su tiempo
        // real (el juego no queda terminado y «jugando» a la vez; lo avisa
        // `runningSessionNotice` antes de guardar); el mismo día que el
        // `started` cae justo después de él, no a las 00:00 de antes (BIB-H3:
        // el Beaten no se aplicaba).
        occurredAt:
          leavesEndDate && values.finished
            ? finishedInstant(game, iterationId, values.finished)
            : 'now',
        datePrecision: leavesEndDate && values.finished ? values.finished.precision : 'datetime',
        note: null,
      });
    }
  }
};
