import type { EntityId, EntityIdLike, GameId, IterationId, StateEventId } from '../entityIds';
import { lastPlayedAtFor } from '../lastPlayedAt';
import type { StateEventDatePrecision } from '../dateTypes';
import {
  isInitialPaperwork,
  latestRealStateEvent,
  manualHoursAnchor,
  type PaperworkRule,
} from '../playthroughState';
import type { StateEvent } from '../types';
import { yearOf } from '../yearOf';
import { compareRowsByCreation } from './creationOrder';
import { countedManualHours, resolveIterationHours } from './hours';

// LA BIBLIOTECA: lo que cada juego enseña en la lista (horas, sesiones, estado,
// "Last played", en vivo) y las horas manuales con su año para las vistas por
// año. Escrita UNA vez (AFTERPLAY-2.0.md §15.2, F-26).
//
// Estaba en getGames.ts y replicada en worker/src/queries/library.ts, con sus
// divergencias documentadas allí (el `sesión ?? evento` de "Last played", el
// margen del artefacto del alta copiado a mano, el año en UTC). Ahora los dos
// traen sus filas y llaman aquí.
//
// LO QUE SÍ SE QUEDA EN SQL, y por qué: los agregados de sesiones POR
// ITERACIÓN (cuántas, segundos medidos, primera, última, abierta). Traer las
// sesiones crudas para sumarlas aquí es el patrón que multiplicaba por dos el
// coste de getGames (ver su cabecera): lo que cuesta son las filas que cruzan
// el driver, y así crecen con los playthroughs y no con las sesiones. La
// definición de esos agregados —QUÉ cuenta— está escrita una sola vez en
// src/main/db/queries/games/iterationHours.ts (iterationSessionTotals), y la
// usan las dos consultas. Esta función documenta qué espera de cada columna.

type StateType = StateEvent['type'];

// Los enteros de una agregación (`count`, `sum`, `max` sobre timestamps) no
// pasan por el mapeo de columna de drizzle: llegan crudos del driver, y no
// todos los drivers devuelven lo mismo (@tursodatabase/sync en producción,
// @libsql/client en los tests, el de Turso en el Worker). Un `sum()` que
// volviera como bigint convertiría una suma en un TypeError, y una fecha en un
// Date inválido, así que se normalizan aquí una vez.
type SqlInteger = number | bigint;
const toNumber = (value: SqlInteger | null | undefined): number | null =>
  value === null || value === undefined ? null : Number(value);

// Todos los tipos de filas son genéricos en la representación del id (ver
// entityIds.ts): la misma regla sirve al esquema 1.x (enteros) y al 2.0
// (texto). Los mapas y los desempates por id funcionan igual con las dos.
export type LibraryGameRow<Id extends EntityIdLike = EntityId> = {
  id: GameId<Id>;
  addedAt: Date;
  promotedAt: Date | null;
  // Juego infinito (sin final). Sus horas a mano no son de ningún año: ver
  // la regla junto a manualHoursAnchor, abajo. Opcional: quien no lo sepa
  // (la lectura 1.x) se queda con la regla de las fechas.
  endless?: boolean | null;
};

// Una fila por playthrough, con sus sesiones YA AGREGADAS (iterationSessionTotals):
//  · sessionCount — TODAS sus sesiones, la abierta incluida.
//  · trackedSeconds — suma de duraciones (la abierta aún no aporta).
//  · lastSessionAt — cuándo se DEJÓ la última sesión (endedAt, o el arranque
//    si sigue abierta); null si no tiene sesiones.
//  · firstSessionAt — el arranque más temprano. Ya no fecha las horas
//    manuales (ver manualHoursAnchor); se conserva en la fila.
//
// `syncCreated` (2.0, F-09): el orden de creación entre dispositivos. Opcional:
// la 1.x y el Worker no lo tienen y suman por id (domain/creationOrder.ts).
export type LibraryIterationRow<Id extends EntityIdLike = EntityId> = {
  id: IterationId<Id>;
  syncCreated?: string | null;
  gameId: GameId<Id>;
  manualTotalPlayed: number | null;
  sessionCount: SqlInteger;
  trackedSeconds: SqlInteger | null;
  lastSessionAt: SqlInteger | null;
  firstSessionAt: SqlInteger | null;
};

export type LibraryStateEventRow<Id extends EntityIdLike = EntityId> = {
  gameId: GameId<Id>;
  iterationId: IterationId<Id>;
  type: StateType;
  occurredAt: Date;
  id: StateEventId<Id>;
  // Desempate de dos eventos en el mismo instante (ver LibraryIterationRow).
  syncCreated?: string | null;
  // Imprescindible con `paperwork: 'datePrecision'` (las lecturas 2.0): es lo
  // único que distingue el papeleo del alta. Las filas 1.x pueden omitirla.
  datePrecision?: StateEventDatePrecision;
};

// Una sesión ABIERTA que sigue en marcha, ya juzgada por quien llama: en el
// escritorio toda abierta lo está (el watcher barre las rancias), en el Worker
// pasa por la regla de frescura del cronómetro (isSessionLive).
export type LibraryLiveSession<Id extends EntityIdLike = EntityId> = {
  gameId: GameId<Id>;
  startedAt: Date | SqlInteger;
};

export type ManualIterationHours<Id extends EntityIdLike = EntityId> = {
  iterationId: IterationId<Id>;
  hours: number;
  year: number | null;
};

export type LibraryGameSummary<Id extends EntityIdLike = EntityId> = {
  totalHours: number;
  sessionCount: number;
  currentState: StateType | null;
  lastPlayedAt: Date | null;
  isLive: boolean;
  liveSince: Date | null;
  manualIterations: ManualIterationHours<Id>[];
};

const EMPTY_SUMMARY = <Id extends EntityIdLike>(): LibraryGameSummary<Id> => ({
  totalHours: 0,
  sessionCount: 0,
  currentState: null,
  lastPlayedAt: null,
  isLive: false,
  liveSince: null,
  manualIterations: [],
});

const later = (known: Date | null, candidate: Date): Date =>
  known === null || candidate.getTime() > known.getTime() ? candidate : known;

const pushTo = <K, T>(map: Map<K, T[]>, key: K, value: T): void => {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
};

// `timeZone` es la zona del que mira y SOLO decide a qué año pertenece el ancla
// de unas horas manuales (yearOf). Sin ella, el reloj del proceso: lo correcto
// en el escritorio, y lo que hacía el Worker antes de recibirla.
//
// Devuelve un resumen para CADA juego de `games` (los que no tienen
// playthroughs salen a cero). Las filas de juegos que no estén en `games` se
// ignoran: la población la decide quien llama (la biblioteca excluye los
// planeados).
export const deriveLibrary = <Id extends EntityIdLike>(input: {
  games: readonly LibraryGameRow<Id>[];
  iterations: readonly LibraryIterationRow<Id>[];
  stateEvents: readonly LibraryStateEventRow<Id>[];
  liveSessions: readonly LibraryLiveSession<Id>[];
  timeZone?: string | null;
  // Cómo se reconoce el papeleo del alta (ver PaperworkRule en
  // playthroughState.ts). Por defecto la heurística del 1.x; las lecturas 2.0
  // pasan 'datePrecision' y la fecha de alta deja de mirarse.
  paperwork?: PaperworkRule;
}): Map<GameId<Id>, LibraryGameSummary<Id>> => {
  const paperwork = input.paperwork ?? 'addedAt';
  const summaries = new Map<GameId<Id>, LibraryGameSummary<Id>>();
  const gameById = new Map<GameId<Id>, LibraryGameRow<Id>>();
  for (const game of input.games) {
    summaries.set(game.id, EMPTY_SUMMARY<Id>());
    gameById.set(game.id, game);
  }

  const eventsByIteration = new Map<IterationId<Id>, LibraryStateEventRow<Id>[]>();
  const eventsByGame = new Map<GameId<Id>, LibraryStateEventRow<Id>[]>();
  for (const event of input.stateEvents) {
    pushTo(eventsByIteration, event.iterationId, event);
    pushTo(eventsByGame, event.gameId, event);
  }

  // Las horas de un juego se suman iteración a iteración EN ORDEN DE CREACIÓN
  // (`syncCreated`, y el id si falta; la 1.x y el Worker, por id): en
  // coma flotante el orden de la suma puede cambiar el último bit, y los dos
  // lados tienen que dar el mismo número exacto. Se ordena aquí solo si hace
  // falta (las dos consultas ya lo piden) para no pagar un sort por nada.
  let iterations = input.iterations;
  for (let index = 1; index < iterations.length; index++) {
    if (compareRowsByCreation(iterations[index - 1], iterations[index]) > 0) {
      iterations = [...iterations].sort(compareRowsByCreation);
      break;
    }
  }

  const lastSessionByGame = new Map<GameId<Id>, Date>();
  for (const row of iterations) {
    const summary = summaries.get(row.gameId);
    if (!summary) continue;
    const game = gameById.get(row.gameId);

    summary.totalHours += resolveIterationHours(
      row.manualTotalPlayed,
      toNumber(row.trackedSeconds) ?? 0,
    );
    // TODAS, la abierta incluida: ya costó un fallo real (el overlay sumaba
    // +1 "por la de ahora" creyendo que aquí solo entraban las cerradas).
    summary.sessionCount += toNumber(row.sessionCount) ?? 0;

    const playedAt = toNumber(row.lastSessionAt);
    if (playedAt !== null) {
      lastSessionByGame.set(
        row.gameId,
        later(lastSessionByGame.get(row.gameId) ?? null, new Date(playedAt)),
      );
    }

    // Horas manuales con el año al que atribuirlas para las vistas por año.
    // La regla de a qué fecha se cuelgan es manualHoursAnchor (el fin del
    // playthrough y, si no, su principio), con el artefacto del alta y el del
    // promote descartados. Sin fecha en el log, `year` es null: esas horas no
    // son de ningún año y solo cuentan en All time.
    //
    // Y EN UN JUEGO INFINITO, NUNCA TIENEN AÑO (2026-11-25). "Las horas van
    // al año en que lo terminaste" vale para un juego con final; un infinito
    // no lo tiene: 'resting' es una pausa y las horas se han ido sumando
    // durante años. Con datos reales, 386 h de toda la vida caían en el año
    // del último 'resting', y 21 partidas así inflaban un solo año en más de
    // mil horas. Ninguna fecha suelta puede decir de qué año son.
    if (row.manualTotalPlayed !== null) {
      const anchor = game?.endless
        ? null
        : manualHoursAnchor(
            eventsByIteration.get(row.id) ?? [],
            game?.addedAt,
            game?.promotedAt,
            paperwork,
          );
      summary.manualIterations.push({
        iterationId: row.id,
        // Lo que cuenta, no lo guardado: un -10 de datos viejos es 0 (V14-2).
        hours: countedManualHours(row.manualTotalPlayed),
        // yearOf y no getFullYear(): un Worker no tiene zona y su getFullYear()
        // es UTC. Una fecha con precisión de año se guarda a medianoche LOCAL
        // del 1 de enero (las 23:00Z del 31 de diciembre desde España), y esas
        // horas caían un año antes en el móvil que en Stats.
        year: anchor === null ? null : yearOf(anchor, input.timeZone),
      });
    }
  }

  // En vivo: entre las sesiones en marcha de un juego gana el arranque MÁS
  // RECIENTE. SPEC 4.5 dice que hay como mucho una por juego, pero la base no
  // lo impone (una que nadie cerró más otra abierta después son dos filas), y
  // la que de verdad está en marcha es la última. El Worker se quedaba con la
  // última por id y el escritorio con la más reciente: ahora las dos, ésta.
  for (const live of input.liveSessions) {
    const summary = summaries.get(live.gameId);
    const startedAt = toNumber(
      live.startedAt instanceof Date ? live.startedAt.getTime() : live.startedAt,
    );
    if (!summary || startedAt === null) continue;
    summary.liveSince = later(summary.liveSince, new Date(startedAt));
    summary.isLive = true;
  }

  for (const [gameId, events] of eventsByGame) {
    const summary = summaries.get(gameId);
    if (!summary) continue;
    const game = gameById.get(gameId);

    // Estado actual: el último evento REAL (ignora 'plan_to_play' y desempata
    // por id). Un juego pasado del Plan como "jugado en el pasado" tiene su
    // completed con fecha ANTERIOR al plan, y sin el filtro ganaría el plan.
    summary.currentState = latestRealStateEvent(events)?.type ?? null;

    // El respaldo de "Last played" desde el log. Un evento vale como "cuándo
    // lo jugué" SOLO si su fecha la pusiste tú: el que escribe el alta (o el
    // promote) hereda su hora y convertiría "los últimos que jugué" en "los
    // últimos que añadí" (isInitialPaperwork). Se mira TODO el log y no solo el
    // último: si el más reciente es papeleo pero un 'started' anterior tiene
    // fecha propia, esa fecha sigue siendo buena.
    let lastEventAt: Date | null = null;
    for (const event of events) {
      if (event.type === 'plan_to_play') continue;
      if (isInitialPaperwork(event, game ?? {}, paperwork)) continue;
      lastEventAt = later(lastEventAt, event.occurredAt);
    }

    // La más reciente de las dos fuentes, SIEMPRE las dos (lastPlayedAtFor):
    // el `sesión ?? evento` de antes ordenaba por enero un juego trackeado en
    // enero y completado en la consola en junio.
    summary.lastPlayedAt = lastPlayedAtFor(lastSessionByGame.get(gameId) ?? null, lastEventAt);
  }

  // Los juegos con sesiones y SIN log también necesitan su "Last played".
  for (const [gameId, lastSessionAt] of lastSessionByGame) {
    if (eventsByGame.has(gameId)) continue;
    const summary = summaries.get(gameId);
    if (summary) summary.lastPlayedAt = lastPlayedAtFor(lastSessionAt, null);
  }

  return summaries;
};
