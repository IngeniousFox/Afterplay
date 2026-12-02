import { and, asc, eq, inArray, ne } from 'drizzle-orm';
import type { AddStateEventInput, StateEvent } from '../../../../../shared/dto';
import { stateTypeRuleError } from '../../../../../shared/gameStatus';
import {
  closesOpenSession,
  dropRepeatedStates,
  latestRealStateEvent,
} from '../../../../../shared/playthroughState';
import type { StateEventSummary, UpdateStateEventPatch } from '../../../../../shared/types';
import {
  STATE_EVENT_TYPES,
  games,
  playthroughs,
  stateEvents,
  type StateEventDatePrecision,
  type StateEventType,
} from '../../schema';
import { StoreError, alive, type PatchValues } from '../../store';
import { liveStateEvent } from '../common/alive';
import type { QueryContext } from '../common/context';
import {
  effectivePlaythroughLabel,
  playthroughCreationOrder,
  playthroughPositions,
} from '../common/labels';
import {
  closeOpenOwnSessions,
  closeOpenOwnSessionsNow,
  hasOpenOwnSession,
  type TrackedSessionNow,
} from '../common/sessionsClose';
import {
  gameFacts,
  playthroughState,
  readStateEvent,
  stateEventState,
  storeErrorFor,
} from './read';

// El log de estados de un playthrough sobre el esquema 2.0 (CONSULTAS.md §2.2
// "stateEvents"). Las reglas de qué significa cada tipo y cuál es "el último
// estado real" son las de `shared/playthroughState.ts`: aquí no se reescriben.

// Notas de las pausas automáticas: las mismas palabras que la 1.x, porque el
// historial importado ya las tiene y el Journey las enseña tal cual.
const AUTO_PAUSE_NOTE = 'Pausado automáticamente al empezar otro playthrough.';
const AUTO_REST_NOTE = 'Puesto a descansar automáticamente.';

const VALID_TYPES: ReadonlySet<string> = new Set(STATE_EVENT_TYPES);

/**
 * `plan_to_play` ya no es una fila de `state_events` (§1.2): el paso por el
 * Plan vive en `plan_entries`. El esquema tampoco lo admite, pero se comprueba
 * ANTES de la transacción para que un tipo inválido no deje media auto-pausa
 * escrita ni dependa del mensaje de la puerta.
 */
function assertWritableType(type: string): asserts type is StateEventType {
  if (!VALID_TYPES.has(type)) {
    throw new StoreError(
      'invalid_value',
      `state_events.type: '${type}' no es un estado que se pueda guardar en 2.0`,
    );
  }
}

/**
 * La regla de qué estados puede tomar un juego (shared/gameStatus.ts), aquí
 * como guarda: Resting es solo de un endless, y un endless no se termina ni
 * se aparca. La UI ya ofrece solo lo que vale; esto es para que ninguna
 * puerta futura (ni una vieja que se olvidó de mirar) pueda escribirlo. Solo
 * vale para lo que se escribe AHORA: lo que ya hay en la base de datos (un
 * juego normal que quedó en Resting antes de esta regla) se lee igual y se
 * puede sacar de ahí con cualquier estado permitido. El hub no pasa por aquí:
 * el sync copia filas, no llama a addStateEvent.
 */
function assertStatusAllowed(type: string, endless: boolean): void {
  const problem = stateTypeRuleError(type, endless);
  if (problem) throw new StoreError('invalid_value', problem);
}

/**
 * stateEvents:add. Apila un evento en el log de un playthrough. Es la
 * escritura por la que pasa todo cambio de estado (menú Status, Edit, alta,
 * watcher) y hace tres tramos en UNA transacción, como la 1.x:
 *
 *   1. Auto-pausa (SPEC 4.5, "como mucho un playthrough activo por juego"). Si
 *      es un `started`, cada hermano vivo cuyo último estado real sea
 *      `started` y no posterior a este recibe un `on_hold` (`resting` si el
 *      juego es endless) en el mismo instante y con la misma precisión, y se le
 *      cierran sus sesiones abiertas PROPIAS.
 *   2. El evento.
 *   3. Si el tipo cierra sesión (`closesOpenSession`), se cierran las sesiones
 *      abiertas PROPIAS del playthrough que empezaron en el instante del hito o
 *      antes (`closeOpenOwnSessions`, corte `>=`). Con una fecha elegida en el
 *      picker (`isPickedDate`), todas las abiertas propias, AHORA, con la regla
 *      del Stop (el juego no queda terminado y en marcha a la vez).
 *
 * El orden de 1 y 2 importa: la pausa se crea ANTES que el evento, así que a
 * igual instante el evento nuevo es el más reciente por creación y el juego se
 * sigue leyendo Playing (desempate de `latestRealStateEvent`).
 *
 * Cambios del 2.0:
 * - `type = 'plan_to_play'` → `StoreError('invalid_value')`.
 * - "Sin fecha real" es `datePrecision = 'unknown'` (R-07): se guarda tal
 *   cual. Si además no viene `occurredAt`, la fecha es la de la promoción o la
 *   del alta del juego (§1.1.8), no "ahora": "no consta cuándo" no puede
 *   fingir que pasó en este momento. Con cualquier otra precisión, sin
 *   `occurredAt` es "ahora" (`ctx.now()`), resuelto UNA vez y compartido por
 *   la pausa, el evento y los cierres.
 * - Solo se cierran las sesiones abiertas de ESTE dispositivo (R-10); las de
 *   otro PC se quedan abiertas hasta que su dueño las cierre (fase 4). Los
 *   cierres llevan `closedBy = 'user'` (R-12): los pide una persona al marcar
 *   un estado.
 * - `deviceId` del evento (y de las pausas) = este dispositivo (informativo).
 *
 * Errores: playthrough inexistente → `StoreError('not_found')`; borrado (o su
 * juego, F-11) → `StoreError('deleted')`. En los dos casos no se escribe nada.
 * Un cierre de sesión que la puerta rechace no tumba el evento (lo captura
 * `closeOpenOwnSessions`, ver su contrato).
 *
 * `occurredAt: 'now'` (un cambio de estado que pasa ahora: menú Status, TV,
 * aviso de sesión cerrada) frente a una `Date` (una fecha ELEGIDA en el
 * picker): ver `addStateEventNow`. Una `Date` sigue exactamente la regla de
 * arriba, y omitir `occurredAt` también (el hub y los tests la usan así).
 * `options.sessionNow` se usa con `'now'` y con una fecha ELEGIDA (precisión
 * de día, mes, año o «sin fecha») de un estado que cierra sesión: la sesión
 * en marcha en este PC se cierra entonces ahora, con la regla del Stop, y el
 * estado guarda la fecha elegida (Edit sobre un juego en marcha).
 */
export function addStateEvent(
  ctx: QueryContext,
  input: AddStateEventInput<string>,
  options: AddStateEventOptions = {},
): StateEvent<string> {
  assertWritableType(input.type);
  let unchanged = false;
  const id = ctx.store.transaction(() => {
    const target = playthroughState(ctx, input.iterationId);
    if (target.state !== 'alive') {
      throw storeErrorFor('playthroughs', input.iterationId, target.state);
    }
    if (target.gameId === null) throw new Error('playthroughs: fila viva sin juego');
    const game = gameFacts(ctx, target.gameId);
    assertStatusAllowed(input.type, game.endless);
    const repeated = repeatedStateEvent(ctx, input);
    if (repeated !== null) {
      unchanged = true;
      return repeated;
    }
    const facts = { gameId: target.gameId, endless: game.endless };
    if (input.occurredAt === 'now' || isTodayWhilePlaying(ctx, input)) {
      return addStateEventNow(ctx, input, facts, options);
    }

    const occurredAt =
      input.occurredAt ??
      (input.datePrecision === 'unknown' ? (game.promotedAt ?? game.addedAt) : null) ??
      ctx.now();

    if (input.type === 'started') {
      for (const sibling of activeSiblings(ctx, target.gameId, input.iterationId)) {
        // Un `started` del PASADO (apuntar una partida de 2019) no pausa nada
        // del presente. El corte es `<=`: a igual instante, sí pausa.
        if (sibling.startedAt.getTime() > occurredAt.getTime()) continue;
        writeAutoPause(ctx, sibling.id, game.endless, occurredAt, input.datePrecision);
        // Y se le cierran sus sesiones abiertas propias, como si la pausa la
        // hubieras escrito tú: si no, quedaba un On Hold con una sesión viva y
        // el juego "en vivo".
        closeOpenOwnSessions(ctx, sibling.id, { endedAt: occurredAt, closedBy: 'user' });
      }
    }

    const eventId = writeEvent(ctx, input, occurredAt);

    if (closesOpenSession(input.type)) {
      if (isPickedDate(input)) {
        // Una fecha ELEGIDA en el picker (Edit) para un juego que está en
        // marcha en este PC: el juego no puede quedar terminado (o soltado,
        // aparcado, en reposo) y «jugando ahora» a la vez. La sesión viva se
        // cierra como con el Stop, con su tiempo real hasta este momento
        // (nunca retrasada a la fecha elegida, que no es cuándo dejaste de
        // jugar), y el estado guarda la fecha que elegiste. Las sesiones de
        // otro PC no se tocan (R-10): las cierra su dueño.
        closeOpenOwnSessionsNow(ctx, input.iterationId, {
          wall: ctx.now(),
          sessionNow: options.sessionNow,
        });
      } else {
        closeOpenOwnSessions(ctx, input.iterationId, { endedAt: occurredAt, closedBy: 'user' });
      }
    }
    return eventId;
  });
  const event = readStateEvent(ctx, id);
  if (!event) throw new Error(`state_events: la fila ${id} desapareció al crearla`);
  return unchanged ? { ...event, unchanged: true } : event;
}

/**
 * EL MISMO ESTADO DOS VECES SEGUIDAS NO SE ESCRIBE (V19-6). Un confirmar
 * repetido (cuatro espacios en el modo TV, un doble clic, Talk y la ficha a la
 * vez, dos PCs) dejaba cuatro «completed» en el mismo playthrough y Stats
 * contaba cuatro finales. Si el último estado real del playthrough ya es este
 * tipo, el nuevo no va antes que él (ahora, o una fecha igual o posterior) y
 * no trae nota, no hay nada que apuntar: se devuelve el id del que ya estaba.
 * Con nota sí se escribe (la persona quiere dejar algo dicho), y un evento del
 * pasado o «sin fecha» se intercala en el historial como siempre.
 */
function repeatedStateEvent(ctx: QueryContext, input: AddStateEventInput<string>): string | null {
  if (input.note != null && input.note.trim().length > 0) return null;
  const latest = latestRealStateEvent(liveEventsOf(ctx, [input.iterationId]));
  if (!latest || latest.type !== input.type) return null;
  const when = input.occurredAt;
  if (when === undefined) return input.datePrecision === 'unknown' ? null : latest.id;
  if (when === 'now') return latest.id;
  // Una fecha elegida con otra precisión es otra afirmación (corregir «2019»
  // a «junio de 2019»): se escribe.
  if (input.datePrecision !== latest.datePrecision) return null;
  return when.getTime() >= latest.occurredAt.getTime() ? latest.id : null;
}

/**
 * Un desenlace con fecha ELEGIDA que es HOY, sobre un playthrough que tiene la
 * sesión abierta en este PC: es lo mismo que marcarlo ahora (decisión A del
 * dueño, BIB). Sin esto, el Edit apuntaba el Beaten a las 00:00 de hoy, la
 * sesión (que empezó después) se quedaba abierta, y el juego salía terminado
 * y «jugando» a la vez. Se trata como `'now'` (cierra la sesión con la regla
 * del Stop y fecha el evento después de ella), conservando la precisión de
 * día que se eligió. Una fecha anterior a hoy sigue siendo un dato del
 * pasado: no cierra nada posterior a ella.
 */
function isTodayWhilePlaying(ctx: QueryContext, input: AddStateEventInput<string>): boolean {
  const chosen = input.occurredAt;
  if (!(chosen instanceof Date) || input.datePrecision !== 'day') return false;
  if (!closesOpenSession(input.type)) return false;
  const today = ctx.now();
  const sameDay =
    chosen.getFullYear() === today.getFullYear() &&
    chosen.getMonth() === today.getMonth() &&
    chosen.getDate() === today.getDate();
  return sameDay && hasOpenOwnSession(ctx, input.iterationId);
}

/**
 * Una fecha elegida por una persona en el picker (día, mes, año o «sin
 * fecha»), no un instante con hora que escribe una máquina (watcher, alta,
 * tests de la regla del corte). Es la del Edit.
 */
function isPickedDate(input: AddStateEventInput<string>): boolean {
  return input.occurredAt instanceof Date && input.datePrecision !== 'datetime';
}

export interface AddStateEventOptions {
  /**
   * El "ahora" de cada sesión que sigue el watcher (`trackedSessionNow`). Lo
   * pasa el IPC; sin él (hub, tests), cada sesión se cierra con la pared y el
   * suelo de `closeOwnSessionNow`. Se usa con `'now'` y con una fecha elegida
   * en el picker que cierra la sesión en marcha (`isPickedDate`).
   */
  readonly sessionNow?: TrackedSessionNow;
}

/**
 * `addStateEvent` con `occurredAt: 'now'`. La pared (`ctx.now()`) puede ir
 * por detrás de lo que ya está escrito si la hora del sistema se atrasó desde
 * que empezó la sesión (H-010), y con ella la sesión se quedaba abierta ("empezó
 * después del hito") y el hito quedaba antes de su propio `started`. Regla:
 *
 *   1. Se cierran primero las sesiones abiertas PROPIAS que el cambio cierra
 *      (las del playthrough si el tipo cierra sesión; las de los hermanos que
 *      se pausan si es un `started`), cada una en SU ahora con la regla del
 *      Stop (`closeOpenOwnSessionsNow`): el reloj del watcher si la sigue; si
 *      no, la pared, y si la pared queda antes del inicio, su última señal de
 *      vida o su inicio. Ninguna se queda abierta; ninguna dura en negativo.
 *   2. El instante del evento es el MÁS TARDÍO de: la pared, el fin de cada
 *      sesión que ha cerrado, el último estado real del playthrough y el
 *      `started` de cada hermano que se pausa. Así el evento nunca queda antes
 *      de lo que cierra ni de lo que ya había, y sigue siendo el estado que se
 *      lee (`latestRealStateEvent`). Con la hora bien eso es la pared: lo de
 *      siempre.
 *   3. Las pausas de los hermanos se escriben con ESE instante y la misma
 *      precisión, antes que el evento (el invariante de siempre: a igual
 *      instante, el evento es el más reciente por creación).
 *
 * "Ahora" pausa a TODOS los hermanos activos, sin el corte por fecha de una
 * `Date` elegida: ese corte existe para apuntar una partida del pasado, y un
 * `started` de un hermano "posterior a ahora" solo puede venir de un reloj que
 * ha ido hacia atrás; dejarlo activo rompería "como mucho uno activo".
 */
function addStateEventNow(
  ctx: QueryContext,
  input: AddStateEventInput<string>,
  game: { readonly gameId: string; readonly endless: boolean },
  options: AddStateEventOptions,
): string {
  const wall = ctx.now();
  const clocks = { wall, sessionNow: options.sessionNow };
  const marks: number[] = [wall.getTime()];
  const closeNow = (playthroughId: string): void => {
    for (const row of closeOpenOwnSessionsNow(ctx, playthroughId, clocks).closed) {
      if (row.endedAt !== null) marks.push(row.endedAt.getTime());
    }
  };

  const siblings =
    input.type === 'started' ? activeSiblings(ctx, game.gameId, input.iterationId) : [];
  for (const sibling of siblings) {
    marks.push(sibling.startedAt.getTime());
    closeNow(sibling.id);
  }
  if (closesOpenSession(input.type)) closeNow(input.iterationId);
  const latestOwn = latestRealStateEvent(liveEventsOf(ctx, [input.iterationId]));
  if (latestOwn) marks.push(latestOwn.occurredAt.getTime());

  const occurredAt = new Date(Math.max(...marks));
  for (const sibling of siblings) {
    writeAutoPause(ctx, sibling.id, game.endless, occurredAt, input.datePrecision);
  }
  return writeEvent(ctx, input, occurredAt);
}

function writeEvent(
  ctx: QueryContext,
  input: AddStateEventInput<string>,
  occurredAt: Date,
): string {
  return ctx.store.create('state_events', {
    playthroughId: input.iterationId,
    type: input.type,
    occurredAt,
    datePrecision: input.datePrecision,
    deviceId: ctx.deviceId,
    ...(input.note !== undefined ? { note: input.note } : {}),
  }).id;
}

/** La pausa automática habla el vocabulario del juego: un endless no tiene `on_hold` en su selector, su pausa es `resting`. */
function writeAutoPause(
  ctx: QueryContext,
  playthroughId: string,
  endless: boolean,
  occurredAt: Date,
  datePrecision: StateEventDatePrecision,
): void {
  ctx.store.create('state_events', {
    playthroughId,
    type: endless ? 'resting' : 'on_hold',
    occurredAt,
    datePrecision,
    note: endless ? AUTO_REST_NOTE : AUTO_PAUSE_NOTE,
    deviceId: ctx.deviceId,
  });
}

type LiveEvent = Pick<
  typeof stateEvents.$inferSelect,
  'id' | 'syncCreated' | 'playthroughId' | 'type' | 'occurredAt' | 'datePrecision'
>;

function liveEventsOf(ctx: QueryContext, playthroughIds: readonly string[]): LiveEvent[] {
  return ctx.db
    .select({
      id: stateEvents.id,
      syncCreated: stateEvents.syncCreated,
      playthroughId: stateEvents.playthroughId,
      type: stateEvents.type,
      occurredAt: stateEvents.occurredAt,
      datePrecision: stateEvents.datePrecision,
    })
    .from(stateEvents)
    .where(and(inArray(stateEvents.playthroughId, [...playthroughIds]), alive(stateEvents)))
    .all();
}

/**
 * Tramo 1 de `addStateEvent`: los hermanos vivos cuyo último estado real es
 * `started`, con la fecha de ese `started`, en orden de creación (las pausas
 * se escriben en un orden estable, que es el que verá el sync). Recorre TODOS
 * (un historial que ya venía con dos activos se arregla entero, no a medias).
 */
function activeSiblings(
  ctx: QueryContext,
  gameId: string,
  playthroughId: string,
): { readonly id: string; readonly startedAt: Date }[] {
  // `alive()` a secas: el juego ya se ha comprobado vivo dentro de esta misma
  // transacción, así que es lo mismo que `livePlaythrough()` sin el EXISTS.
  const siblings = ctx.db
    .select({ id: playthroughs.id })
    .from(playthroughs)
    .where(
      and(eq(playthroughs.gameId, gameId), ne(playthroughs.id, playthroughId), alive(playthroughs)),
    )
    .orderBy(...playthroughCreationOrder)
    .all();
  if (siblings.length === 0) return [];

  const bySibling = new Map<string, LiveEvent[]>();
  for (const event of liveEventsOf(
    ctx,
    siblings.map((sibling) => sibling.id),
  )) {
    const list = bySibling.get(event.playthroughId);
    if (list) list.push(event);
    else bySibling.set(event.playthroughId, [event]);
  }

  const active: { id: string; startedAt: Date }[] = [];
  for (const sibling of siblings) {
    const latest = latestRealStateEvent(bySibling.get(sibling.id) ?? []);
    if (latest?.type === 'started') active.push({ id: sibling.id, startedAt: latest.occurredAt });
  }
  return active;
}

/**
 * stateEvents:update. Corrección de una errata del historial: fecha, precisión,
 * nota y, desde la corrección de playthrough del Edit, el tipo (Beaten →
 * Dropped). No auto-pausa ni cierra sesiones: corregir el pasado no es un
 * cambio de estado de ahora (igual que la 1.x).
 *
 * - Null si el evento no existe o está borrado (F-11 incluida).
 * - `type: 'plan_to_play'` → `StoreError('invalid_value')`.
 * - Patch vacío o sin cambios: no escribe (F-33) y devuelve el evento.
 */
export function updateStateEvent(
  ctx: QueryContext,
  eventId: string,
  patch: UpdateStateEventPatch<string>,
): StateEvent<string> | null {
  if (patch.type !== undefined) assertWritableType(patch.type);
  const updated = ctx.store.transaction(() => {
    if (stateEventState(ctx, eventId) !== 'alive') return false;
    // Corregir el tipo a uno que el juego no puede tomar es escribirlo: la
    // misma guarda que addStateEvent. Dejar el tipo como estaba (aunque ya
    // fuera uno de antes de la regla) no se toca.
    if (patch.type !== undefined) {
      const current = eventGameFacts(ctx, eventId);
      if (current && current.type !== patch.type) assertStatusAllowed(patch.type, current.endless);
    }
    const changes: PatchValues<'state_events'> = {};
    if (patch.type !== undefined) changes.type = patch.type;
    if (patch.occurredAt !== undefined) changes.occurredAt = patch.occurredAt;
    if (patch.datePrecision !== undefined) changes.datePrecision = patch.datePrecision;
    if (patch.note !== undefined) changes.note = patch.note;
    if (Object.keys(changes).length > 0) ctx.store.patch('state_events', eventId, changes);
    return true;
  });
  return updated ? readStateEvent(ctx, eventId) : null;
}

/** El tipo actual de un evento y si su juego es endless (para la guarda de la corrección). */
function eventGameFacts(
  ctx: QueryContext,
  eventId: string,
): { readonly type: string; readonly endless: boolean } | null {
  return (
    ctx.db
      .select({ type: stateEvents.type, endless: games.endless })
      .from(stateEvents)
      .innerJoin(playthroughs, eq(playthroughs.id, stateEvents.playthroughId))
      .innerJoin(games, eq(games.id, playthroughs.gameId))
      .where(eq(stateEvents.id, eventId))
      .get() ?? null
  );
}

/**
 * stateEvents:delete. Lápida al evento. El estado y las fechas del playthrough
 * se derivan del log al leer, así que borrar el `completed` "reabre" el
 * playthrough solo, sin reparar nada. El playthrough se queda aunque se vacíe
 * (recién creado sin tocar es un estado legítimo).
 *
 * Devuelve true si lo ha borrado esta llamada; false si no existía o ya estaba
 * borrado (F-11 incluida).
 */
export function deleteStateEvent(ctx: QueryContext, eventId: string): boolean {
  return ctx.store.transaction(() => {
    if (stateEventState(ctx, eventId) !== 'alive') return false;
    return ctx.store.remove('state_events', eventId).removed.length > 0;
  });
}

/**
 * stateEvents:getAll. Todos los eventos vivos (F-11: con su playthrough y su
 * juego vivos), con el juego y la etiqueta efectiva del playthrough
 * ("Playthrough N" derivada, §1.1.6). Para el desglose de estados de Stats y la
 * galería de completados.
 *
 * Orden estable por `occurredAt` y creación (la 1.x no ordenaba; quien lo usa
 * agrupa o filtra, así que un orden fijo solo quita aleatoriedad).
 */
export function getAllStateEvents(
  ctx: QueryContext,
  /**
   * `keepRepeats`: el log tal cual, con las rachas del mismo estado que dejó un
   * confirmar repetido (V19-6). Solo la validación del importador lo pide (la
   * compara fila a fila con la 1.x); todo lo demás cuenta cada racha una vez.
   */
  { keepRepeats = false }: { keepRepeats?: boolean } = {},
): StateEventSummary<string>[] {
  const rows = ctx.db
    .select({
      id: stateEvents.id,
      gameId: playthroughs.gameId,
      iterationId: stateEvents.playthroughId,
      type: stateEvents.type,
      occurredAt: stateEvents.occurredAt,
      datePrecision: stateEvents.datePrecision,
      customLabel: playthroughs.customLabel,
    })
    .from(stateEvents)
    // `liveStateEvent()` ya exige el playthrough y el juego vivos; la unión es
    // solo para leer sus columnas.
    .innerJoin(playthroughs, eq(playthroughs.id, stateEvents.playthroughId))
    .where(liveStateEvent())
    .orderBy(asc(stateEvents.occurredAt), asc(stateEvents.syncCreated), asc(stateEvents.id))
    .all();
  if (rows.length === 0) return [];

  // Las posiciones contando los playthroughs borrados (R-03). Una consulta para
  // todos, sin lista de juegos: es un listado de toda la biblioteca y así no
  // hay un IN con cientos de parámetros.
  const positions = playthroughPositions(ctx);
  return (keepRepeats ? rows : dropRepeatedStates(rows)).map(({ customLabel, ...row }) => ({
    ...row,
    iterationLabel: effectivePlaythroughLabel(customLabel, positions.get(row.iterationId) ?? 1),
  }));
}
