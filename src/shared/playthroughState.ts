// Cómo se lee el log de estados de un playthrough: qué significa cada tipo de
// evento y cómo se deriva de ellos el estado actual. Vive en shared porque las
// mismas reglas hacen falta a los dos lados — el main al escribir y derivar, el
// renderer al pintar el Journey y el historial — y tenerlas por duplicado ya
// había dejado versiones que no coincidían.

import { compareRowsByCreation } from './domain/creationOrder';
import type { EntityId, EntityIdLike, StateEventId } from './entityIds';
import type { StateEvent } from './types';

type StateEventType = StateEvent['type'];

// SPEC 4.5 — "estado terminal" NO significa lo mismo en los tres sitios donde
// hace falta, y por eso hay tres conjuntos y no uno. Estaban repetidos a mano
// (`type === 'completed' || type === 'dropped' || ...`) en main y en renderer,
// con el riesgo obvio: tocar uno y olvidarse de los otros dos.
//
// La diferencia entre ellos es a qué pregunta responden:
//
//   ¿se acabó ESTE playthrough?        -> ENDS_PLAYTHROUGH    (completed, dropped)
//   ¿deja una fecha de "salida"?       -> LEAVES_END_DATE     (+ on_hold)
//   ¿hay que cerrar la sesión abierta? -> CLOSES_OPEN_SESSION (+ resting)
//
// Van de menos a más inclusivo, pero NO los derivo unos de otros: que hoy
// sean subconjuntos es una casualidad del enum, no una regla. Escribirlos
// enteros deja que cada uno cambie sin arrastrar a los demás.

// El playthrough se cerró para siempre: volver a jugar abre uno NUEVO, no
// reanuda este. On Hold y Resting quedan fuera a propósito — son pausas, y
// retomarlas es seguir el mismo playthrough.
//
// Lo usan `resolveIterationForPlay` (¿playthrough nuevo o reanudar?) y la
// ventana de reparto del gasto entre playthroughs.
const ENDS_PLAYTHROUGH = new Set<StateEventType>(['completed', 'dropped']);

// El playthrough deja una fecha de "Finished / left". On Hold entra porque
// aparcar algo también es una fecha de salida que enseñar, aunque el
// playthrough siga vivo y se pueda retomar.
//
// Lo usan la fecha de fin derivada de getGameById, la atribución de año de
// las horas manuales y el Journey.
const LEAVES_END_DATE = new Set<StateEventType>(['completed', 'dropped', 'on_hold']);

// Registrar este estado tiene que cerrar la sesión que estuviera abierta. Es
// el más amplio de los tres: aquí sí entra Resting, porque un endless que
// pasa a descansar tampoco se sigue jugando. Si no se cerrara, sus horas se
// quedarían sin contar hasta que el watcher detectara el cierre real.
const CLOSES_OPEN_SESSION = new Set<StateEventType>(['completed', 'dropped', 'on_hold', 'resting']);

// Aceptan null/undefined a propósito: "sin eventos" es un estado real de la
// app (Unplayed) y así los sitios que trabajan con `currentState` — que es
// nullable — no tienen que repetir la guarda.
export const endsPlaythrough = (type: StateEventType | null | undefined): boolean =>
  type != null && ENDS_PLAYTHROUGH.has(type);

export const leavesEndDate = (type: StateEventType | null | undefined): boolean =>
  type != null && LEAVES_END_DATE.has(type);

export const closesOpenSession = (type: StateEventType | null | undefined): boolean =>
  type != null && CLOSES_OPEN_SESSION.has(type);

// Forma mínima que hace falta para decidir "el más reciente": type para poder
// ignorar 'plan_to_play' (solo historial, nunca estado real — ver schema.ts),
// occurredAt para comparar fechas, e id para desempatar cuando dos eventos
// comparten fecha exacta (gana el insertado después). Genérico a propósito —
// getGames, getGameById, resolveIterationForPlay y el Journey traen cada uno
// su propia forma de fila con estos tres campos pegados.
//
// Genérico en la representación del id (ver entityIds.ts): el desempate es
// el orden de creación (compareRowsByCreation), que vale igual para enteros
// que para UUIDv7.
//
// `syncCreated` (2.0, F-09) es el orden de creación de verdad entre
// dispositivos: el id de un evento escrito en un PC con el reloj adelantado
// gana al de otro PC que lo escribió después. Es opcional: la 1.x y el Worker
// no lo tienen y desempatan por id, como siempre.
export type RealStateEventCandidate<Id extends EntityIdLike = EntityId> = {
  type: string;
  occurredAt: Date;
  id: StateEventId<Id>;
  syncCreated?: string | null;
};

// El "último estado real" de un juego/iteración: el evento con occurredAt más
// reciente ignorando 'plan_to_play', con empate resuelto por el creado más
// tarde (`syncCreated`, y el id si falta).
// Funciona igual reciba las filas ordenadas o no — recorre todo el array y se
// queda con la mejor candidata vista hasta el momento, así que no depende de
// ningún ORDER BY previo.
export const latestRealStateEvent = <T extends RealStateEventCandidate<EntityIdLike>>(
  events: readonly T[],
): T | undefined => {
  let latest: T | undefined;

  for (const event of events) {
    if (event.type === 'plan_to_play') continue;

    if (!latest) {
      latest = event;
      continue;
    }

    const isNewer = event.occurredAt.getTime() > latest.occurredAt.getTime();
    const isSameDateButHigherId =
      event.occurredAt.getTime() === latest.occurredAt.getTime() &&
      compareRowsByCreation(event, latest) > 0;

    if (isNewer || isSameDateButHigherId) {
      latest = event;
    }
  }

  return latest;
};

// Dar de alta un juego escribe su estado inicial en la MISMA transacción que
// la fila del juego (writeInitialPlaythrough), así que ese primer evento no
// dice cuándo lo jugaste: dice cuándo lo metiste. Se reconoce porque su fecha
// cae pegada al `addedAt` — y no por comparación exacta, porque son dos
// escrituras distintas de la misma transacción y caen con unos milisegundos de
// diferencia. Una fecha tecleada por ti nunca aterriza ahí: se guarda a
// medianoche de ese día, a horas de distancia del alta.
//
// La regla vive aquí porque la necesitan los dos lados y tenerla por duplicado
// ya se pagó: getGames la usa para que el respaldo de "Last played" no
// convierta el orden de la biblioteca en "los últimos que añadí" disfrazado de
// "los últimos que jugué" (medido en la BD real: 6 juegos de 331, y los seis
// salían arriba del todo), y el Journey del renderer para que un juego que no
// has tocado nunca no aparezca como hito del mes en que lo metiste.
//
// LOS CUATRO CONSUMIDORES LLAMAN AQUÍ, y eso hubo que arreglarlo: durante un
// tiempo este comentario decía que el Journey usaba la función compartida
// cuando en realidad reimplementaba el 5_000 en línea, y con él el filtro del
// Loop (shared/memory/chapters.ts) y la biblioteca del móvil
// (worker/src/queries/library.ts). Cuatro copias del mismo número que hoy
// coincidían y que nada obligaba a seguir coincidiendo: mover el margen en un
// sitio hacía que el mismo juego fuese hito del mes en una pantalla y no en la
// otra. Si aparece una quinta copia, que sea porque alguien la escribió a
// mano contra este comentario.
//
// La tolerancia se queda privada a propósito: el número no es un parámetro que
// nadie deba pasar, es el margen de una transacción.
const ADDED_AT_TOLERANCE_MS = 5_000;

// Sin `addedAt` no hay con qué comparar, y "no lo sé" es NO artefacto: tirar
// un evento por si acaso pierde una fecha buena, que es peor.
//
// DOS referencias y no una desde que existe promotedAt: el papeleo tiene dos
// puertas. El alta escribe sus eventos en la misma transacción que addedAt —
// pero PROMOCIONAR un Plan to Play escribe el mismo papeleo meses después,
// cuando addedAt (la fecha de cuando lo planeaste, protegida por test) ya no
// puede reconocerlo: un planeado viejo promocionado como Beaten sin fechas
// pasaba por jugada real de HOY — arriba de "Last played", horas manuales en
// el año en curso, capítulo del Loop. promotedAt (games.promotedAt, sellado
// en la transacción del promote) es la segunda referencia, con el mismo
// margen. Opcional por lo mismo de siempre: quien lo tenga, que lo pase.
export const isAddedAtArtifact = (
  occurredAt: Date,
  addedAt: Date | null | undefined,
  promotedAt?: Date | null,
): boolean =>
  (addedAt != null && Math.abs(occurredAt.getTime() - addedAt.getTime()) < ADDED_AT_TOLERANCE_MS) ||
  (promotedAt != null &&
    Math.abs(occurredAt.getTime() - promotedAt.getTime()) < ADDED_AT_TOLERANCE_MS);

// ── El papeleo del alta en los dos esquemas ─────────────────────────────────
//
// El esquema 2.0 ya no necesita adivinar: el alta y la promoción sin fecha
// escriben `datePrecision = 'unknown'` (AFTERPLAY-2.0.md §7.5, decisión R-07
// de src/main/db/v2/CONSULTAS.md), y ESE es exactamente el papeleo. Aplicar
// además la heurística de los 5 s a una lectura 2.0 sería un fallo, no una
// red de seguridad: un evento real tecleado con hora justo al dar de alta
// (marcar "Started" hoy a las 18:00 en el mismo minuto en que lo añades) se
// tiraría como papeleo.
//
// Pero la heurística no puede desaparecer: la siguen necesitando el esquema
// 1.x, que no tiene 'unknown', y quien lo lee (el Worker hasta la fase 5, la
// app hasta el cambio). Por eso la regla se ELIGE de forma explícita:
//
//   'addedAt'        (1.x, el valor por defecto) — cerca del alta o de la
//                    promoción, como siempre; 'unknown' también cuenta, por si
//                    alguna vez llega, porque no admite otra lectura.
//   'datePrecision'  (2.0) — SOLO 'unknown'. La fecha de alta no se mira.
//
// Por defecto 'addedAt' para que ningún llamador de hoy cambie de
// comportamiento sin enterarse; las lecturas 2.0 pasan 'datePrecision'.
export type PaperworkRule = 'addedAt' | 'datePrecision';

export type PaperworkCandidate = {
  occurredAt: Date;
  // Opcional: las filas 1.x de algunos llamadores no la traen.
  datePrecision?: string | null;
};

export type PaperworkAnchors = {
  addedAt?: Date | null;
  promotedAt?: Date | null;
};

export const isInitialPaperwork = (
  event: PaperworkCandidate,
  anchors: PaperworkAnchors,
  rule: PaperworkRule = 'addedAt',
): boolean =>
  event.datePrecision === 'unknown' ||
  (rule === 'addedAt' && isAddedAtArtifact(event.occurredAt, anchors.addedAt, anchors.promotedAt));

// A qué momento del calendario se atribuyen unas horas que nadie midió. Las
// horas manuales no tienen fecha propia — son un número suelto en la
// iteración —, así que hay que colgarlas de alguna fecha del playthrough.
//
// DOS PISTAS, EN ESTE ORDEN: el FIN del playthrough si lo tuvo y su PRINCIPIO
// si sigue abierto.
//
// El fin manda sobre el principio a propósito: "me pasé Elden Ring en 2023"
// coloca las 90 horas en 2023 aunque el playthrough arrancara en 2022, que es
// como lo cuenta uno mismo. Devuelve null si el log no dice nada — entonces
// esas horas NO SON DE NINGÚN AÑO y solo cuentan en All Time.
//
// LAS SESIONES YA NO SON UNA PISTA (2026-11-25). Hubo una tercera: sin fin ni
// principio, las horas se colgaban de la PRIMERA SESIÓN medida, para que "ya
// le había echado 50 h en la otra máquina" no se quedase sin año. Era un error
// de planteamiento: unas horas tecleadas son, por definición, ANTERIORES a que
// la app empezara a medir; la primera sesión dice cuándo acaban, no cuándo se
// jugaron. Con datos reales, un juego de toda la vida dado de alta sin fechas
// (449 h) aterrizaba entero en el año de su primera sesión y falseaba ese año
// en Stats, Compare, el Journey y los hechos de los recaps. Una cifra sin
// fecha es mejor que una fecha inventada: quien quiera darles año, que ponga
// fecha de inicio o de fin al playthrough.
//
// `addedAt` NO sobra aunque la función viva al lado de isAddedAtArtifact: sin
// él el papeleo del alta pasaba por fecha buena. Das de alta hoy un juego
// viejo marcándolo Beaten con 90 horas y SIN teclear fechas,
// writeInitialPlaythrough escribe el 'completed' con el occurredAt por defecto
// (= ahora), y esas 90 horas aterrizaban en el año EN CURSO de Stats — justo
// lo que el párrafo de arriba promete que no puede pasar. Es el mismo evento
// que "Last played" ya descartaba en getGames, así que la incoherencia vivía
// dentro de la misma pantalla.
//
// Opcional porque "no sé cuándo se dio de alta" tiene que seguir contestando
// lo de antes y no tirar fechas por si acaso — la misma postura que
// isAddedAtArtifact con un addedAt nulo. Quien lo tenga, que lo pase.
//
// Genérico sobre la forma de los eventos porque cada lado trae la suya
// (StateEventCandidate en el main, StateEventSummary en el renderer) y lo
// único que importa aquí son el tipo y la fecha.
//
// `rule` dice cómo se reconoce ese papeleo (ver PaperworkRule): las lecturas
// 2.0 pasan 'datePrecision' y entonces `addedAt`/`promotedAt` no se miran.
export const manualHoursAnchor = <
  T extends { type: StateEventType; occurredAt: Date; datePrecision?: string | null },
>(
  allEvents: readonly T[],
  addedAt?: Date | null,
  promotedAt?: Date | null,
  rule: PaperworkRule = 'addedAt',
): Date | null => manualHoursAnchorEvent(allEvents, addedAt, promotedAt, rule)?.occurredAt ?? null;

/**
 * The event `manualHoursAnchor` hangs the hours from, so a reader can also
 * see its `datePrecision`: hours anchored to a «year» date count in that year
 * but in no month (decision of 2026-12-02).
 */
export const manualHoursAnchorEvent = <
  T extends { type: StateEventType; occurredAt: Date; datePrecision?: string | null },
>(
  allEvents: readonly T[],
  addedAt?: Date | null,
  promotedAt?: Date | null,
  rule: PaperworkRule = 'addedAt',
): T | null => {
  // Se filtra una sola vez: los dos recorridos de abajo tienen que ver
  // EXACTAMENTE el mismo log, o un artefacto colado en el segundo cambiaría la
  // respuesta cuando el primero no encuentra fin. Con la regla 1.x y sin
  // fechas con qué comparar solo puede caer un 'unknown', que el 1.x no tiene.
  const events = allEvents.filter(
    (event) => !isInitialPaperwork(event, { addedAt, promotedAt }, rule),
  );

  let latestEnd: T | null = null;
  for (const event of events) {
    if (!leavesEndDate(event.type)) continue;
    if (latestEnd === null || event.occurredAt.getTime() > latestEnd.occurredAt.getTime()) {
      latestEnd = event;
    }
  }
  if (latestEnd !== null) return latestEnd;

  let firstStart: T | null = null;
  for (const event of events) {
    if (event.type !== 'started') continue;
    if (firstStart === null || event.occurredAt.getTime() < firstStart.occurredAt.getTime()) {
      firstStart = event;
    }
  }
  return firstStart;
};

/**
 * EL MISMO ESTADO REPETIDO SIN NADA EN MEDIO SE LEE UNA VEZ (V19-6). Antes de
 * que `addStateEvent` dejara de escribirlos, un confirmar repetido podía dejar
 * cuatro «completed» seguidos en un playthrough, y Stats, el Journey, Talk y
 * el ADN contaban cuatro finales. Sin migración: las lecturas de toda la
 * biblioteca pasan por aquí y se quedan con el primero de cada racha. Recibe
 * los eventos en orden cronológico (el de `getAllStateEvents`) y conserva ese
 * orden; un evento de otro tipo entre dos iguales corta la racha.
 */
export const dropRepeatedStates = <T extends { iterationId: unknown; type: string }>(
  chronological: readonly T[],
): T[] => {
  const lastType = new Map<unknown, string>();
  return chronological.filter((event) => {
    if (event.type === 'plan_to_play') return true;
    const repeated = lastType.get(event.iterationId) === event.type;
    lastType.set(event.iterationId, event.type);
    return !repeated;
  });
};
