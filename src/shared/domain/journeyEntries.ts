// Las entradas del Journey — la línea temporal de tu vida jugando — cocinadas
// desde los datos crudos de Stats. Extraído de components/stats/Journey.tsx
// porque el modo TV (tv/TvJourney.tsx, BIG-PICTURE.md §5.7) pinta ESTAS
// mismas entradas con otro traje: mismos datos, dos presentaciones.

import type {
  EventDatePrecision,
  GameListItem,
  SessionWithGame,
  StateEventSummary,
} from '../types';
import { isAddedAtArtifact, latestRealStateEvent } from '../playthroughState';
import type { GameId, IterationId } from '../entityIds';
import { lastPlayedDayOf, playDayOf, sessionDayOf } from '../playDay';
import { placesInMonth } from '../dateTypes';

export type JourneySession = Pick<
  SessionWithGame,
  'id' | 'startedAt' | 'durationSec' | 'datePrecision' | 'note'
>;

// Una carátula de la línea temporal, ya cocinada: todo lo que hace falta para
// pintarla y para su panel flotante, sin volver a mirar los datos crudos.
// Exportada (junto a buildEntries) porque el Journey del modo TV
// (tv/TvJourney.tsx) es OTRA presentación de estas mismas entradas — mismos
// datos, otro traje (BIG-PICTURE.md §5.7).
export type JourneyEntry = {
  key: string;
  // Los endless no tienen vueltas discretas y se trocean por mes (ver
  // buildEntries), así que una misma partida infinita puede dar varias
  // entradas. El resto son un playthrough cada una.
  kind: 'endless' | 'playthrough';
  iterationLabel: string;
  gameId: GameId;
  title: string;
  coverUrl: string | null;
  heroUrl: string | null;
  // Los bordes del tramo. Van con su precisión al lado porque un playthrough
  // registrado a mano puede saber solo el año ("2019"), y escribirlo como
  // "1 de enero de 2019" sería inventarse un día que nadie dijo.
  firstAt: Date;
  firstPrecision: EventDatePrecision;
  // lastAt manda: es la fecha por la que la entrada cae en un mes u otro.
  lastAt: Date;
  lastPrecision: EventDatePrecision;
  hours: number;
  sessions: JourneySession[];
  // A qué se refiere la entrada, para pedir sus sesiones aparte (ver
  // JourneyEntrySummary): el playthrough de una entrada normal, o el mes
  // (año y mes de 0 a 11) de uno de los tramos de un endless.
  iterationId: IterationId | null;
  month: { year: number; month: number } | null;
  // La última nota de sesión con texto — "dónde lo dejé", la frase que
  // convierte una carátula en un recuerdo.
  note: string | null;
  state: StateEventSummary['type'] | null;
};

// Cualquier cosa fechada que demuestre que ESE tramo existió: una sesión o un
// evento del log. De juntarlas todas y ordenarlas salen firstAt y lastAt.
type ActivityPoint = {
  at: Date;
  precision: EventDatePrecision;
};

type JourneyMonthBucket = {
  at: Date;
  sessions: SessionWithGame[];
  events: StateEventSummary[];
  manualHours: number;
};

// Eventos que cuentan como "algo pasó de verdad aquí".
//
// Fuera 'plan_to_play', que es intención y no juego (ver schema.ts). Y fuera
// también lo que caiga pegado al alta del juego: al añadir uno se escribe su
// estado inicial en el mismo instante, así que ese evento no es un hito del
// viaje, es un efecto secundario de darlo de alta. Sin este filtro, cada
// juego de la biblioteca aparecía en el mes en que lo metiste aunque no lo
// hubieras tocado nunca.
//
// El margen del alta lo decide isAddedAtArtifact (shared/playthroughState),
// que es donde está el porqué y el número. Aquí estuvo copiado a mano ("5_000"
// en línea) mientras el comentario de shared afirmaba que el Journey usaba la
// función compartida: cuatro copias del mismo margen —esta, el Loop y el
// worker— que coincidían por costumbre. Mover el número en shared habría
// dejado a esta pantalla con el criterio viejo, y el mismo juego sería hito
// del mes en Library y no en el Journey.
const meaningfulEvents = (events: StateEventSummary[], game: GameListItem): StateEventSummary[] =>
  events.filter(
    (event) =>
      event.type !== 'plan_to_play' &&
      !isAddedAtArtifact(event.occurredAt, game.addedAt, game.promotedAt),
  );

// Las entradas repartidas en año -> mes, tal y como se leen: SIN futuro.
//
// La línea temporal es un historial, así que un mes que aún no ha llegado no
// se enseña (diciembre en blanco esperando parece que falta algo), y un año
// entero por delante tampoco — sale de una fecha mal tecleada ("2027" por
// "2017"), no de haber jugado. El recorte vive aquí, y no en cada pantalla,
// porque estaba escrito dos veces y solo una de las dos cortaba los AÑOS: el
// Journey de escritorio abría la línea temporal con un capítulo "2027" entero
// que en el modo TV no existía. Quien pinta ordena y decide el resto.
//
// Una fecha con hora cae en su día de juego (de 06:00 a 06:00, `shared/playDay`):
// una noche que pasa al día 1 se queda en el mes en que empezó; una fecha de
// solo día, mes o año, por su calendario. «Ahora» es el día de juego de ahora.
/**
 * The «month» under which `groupEntriesByYearMonth` files what is dated only
 * by its year. Sorts after every real month when months go newest first.
 */
export const YEAR_ONLY_MONTH = -1;

export const groupEntriesByYearMonth = <
  T extends { lastAt: Date; lastPrecision?: EventDatePrecision | null },
>(
  entries: T[],
  now: Date = new Date(),
): Map<number, Map<number, T[]>> => {
  const grouped = new Map<number, Map<number, T[]>>();
  const today = playDayOf(now);
  for (const entry of entries) {
    const day = sessionDayOf({
      startedAt: entry.lastAt,
      datePrecision: entry.lastPrecision ?? 'day',
    });
    const year = day.getFullYear();
    // A date that says only its year goes under the year, in no month
    // (decision of 2026-12-02): YEAR_ONLY_MONTH.
    const month = placesInMonth(entry.lastPrecision) ? day.getMonth() : YEAR_ONLY_MONTH;
    if (year > today.getFullYear()) continue;
    if (year === today.getFullYear() && month > today.getMonth()) continue;
    const months = grouped.get(year) ?? new Map<number, T[]>();
    const monthEntries = months.get(month) ?? [];
    monthEntries.push(entry);
    months.set(month, monthEntries);
    grouped.set(year, months);
  }
  return grouped;
};

// De los datos crudos de Stats a las carátulas de la línea temporal. Dos
// recorridos distintos porque hay dos clases de juego (ver más abajo): los
// endless se trocean por mes, el resto va por playthrough.
export const buildEntries = (
  games: GameListItem[],
  sessions: SessionWithGame[],
  stateEvents: StateEventSummary[],
): JourneyEntry[] => {
  const gameById = new Map(games.map((game) => [game.id, game]));
  const sessionsByIteration = new Map<IterationId, SessionWithGame[]>();
  const eventsByIteration = new Map<IterationId, StateEventSummary[]>();
  // Los endless se consultan por juego y el resto por playthrough. Indexar
  // ambas rutas aquí evita recorrer el archivo entero por cada endless.
  const sessionsByGame = new Map<GameId, SessionWithGame[]>();
  const eventsByGame = new Map<GameId, StateEventSummary[]>();
  const manualByGame = new Map<
    GameId,
    Map<IterationId, GameListItem['manualIterations'][number]>
  >();

  for (const game of games) {
    const byIteration = new Map<IterationId, GameListItem['manualIterations'][number]>();
    for (const manual of game.manualIterations) {
      // Igual que find(): si una entrada se repite, manda la primera.
      if (!byIteration.has(manual.iterationId)) byIteration.set(manual.iterationId, manual);
    }
    manualByGame.set(game.id, byIteration);
  }

  for (const session of sessions) {
    const list = sessionsByIteration.get(session.iterationId) ?? [];
    list.push(session);
    sessionsByIteration.set(session.iterationId, list);
    if (gameById.get(session.gameId)?.endless) {
      const gameSessions = sessionsByGame.get(session.gameId) ?? [];
      gameSessions.push(session);
      sessionsByGame.set(session.gameId, gameSessions);
    }
  }
  for (const event of stateEvents) {
    const list = eventsByIteration.get(event.iterationId) ?? [];
    list.push(event);
    eventsByIteration.set(event.iterationId, list);
    if (gameById.get(event.gameId)?.endless) {
      const gameEvents = eventsByGame.get(event.gameId) ?? [];
      gameEvents.push(event);
      eventsByGame.set(event.gameId, gameEvents);
    }
  }

  // Las tres formas que tiene un playthrough de haber existido: sesiones
  // medidas, eventos del log, o solo unas horas apuntadas a mano. Las tres
  // valen — un "me pasé esto en 2015, 60 horas" merece su carátula igual que
  // uno que trackeó la app entera.
  const iterationIds = new Set<IterationId>([
    ...sessionsByIteration.keys(),
    ...eventsByIteration.keys(),
    ...games.flatMap((game) => game.manualIterations.map((entry) => entry.iterationId)),
  ]);
  const entries: JourneyEntry[] = [];

  // Cocina una entrada a partir de su material. Devuelve null cuando no hay
  // NADA que enseñar (ni sesiones, ni eventos, ni horas): un playthrough
  // vacío no es un recuerdo, es una fila de la base de datos.
  const makeEntry = ({
    key,
    game,
    label,
    allSessions,
    allEvents,
    manualHours,
    totalHours,
    fallbackAt,
    state,
    iterationId,
    month,
  }: {
    key: string;
    game: GameListItem;
    label: string;
    allSessions: SessionWithGame[];
    allEvents: StateEventSummary[];
    manualHours: number;
    totalHours?: number;
    fallbackAt?: Date | null;
    state: StateEventSummary['type'] | null;
    iterationId: IterationId | null;
    month: { year: number; month: number } | null;
  }): JourneyEntry | null => {
    const relevantEvents = meaningfulEvents(allEvents, game);
    if (
      allSessions.length === 0 &&
      relevantEvents.length === 0 &&
      manualHours === 0 &&
      (totalHours ?? 0) === 0
    ) {
      return null;
    }

    // Los extremos de sesiones y eventos, sin ordenar toda la mezcla:
    // son el principio y el final del tramo. Da igual de cuál de las dos
    // fuentes venga cada uno — un playthrough puede empezar por una sesión
    // que el watcher pilló y terminar por un Beaten tecleado a mano.
    const activity: ActivityPoint[] = [
      ...allSessions.map((session) => ({
        at: session.startedAt,
        precision: session.datePrecision,
      })),
      // Un evento sin fecha conocida ('unknown', R-07: un alta o una promoción
      // sin fecha) no marca el principio ni el final de nada: su `occurredAt`
      // es solo el momento en que se apuntó.
      ...relevantEvents.flatMap((event) =>
        event.datePrecision === 'unknown'
          ? []
          : [{ at: event.occurredAt, precision: event.datePrecision }],
      ),
    ];
    // Solo horas manuales, sin una sola fecha: se cae al ancla que dé quien
    // llama y, en última instancia, al alta del juego. Precisión 'year' para
    // no fingir que se sabe el día.
    if (activity.length === 0) {
      activity.push({ at: fallbackAt ?? game.addedAt, precision: 'year' });
    }
    let first = activity[0];
    let last = first;
    for (const point of activity) {
      const time = point.at.getTime();
      if (Number.isNaN(time)) {
        // Datos antiguos inválidos conservan el comportamiento del sort
        // estable; las fechas válidas recorren la mezcla una sola vez.
        activity.sort((a, b) => a.at.getTime() - b.at.getTime());
        first = activity[0];
        last = activity[activity.length - 1];
        break;
      }
      if (time < first.at.getTime()) first = point;
      // En un empate la primera precisión sigue siendo la primera y la
      // última la última, igual que el orden estable de la mezcla anterior.
      if (time >= last.at.getTime()) last = point;
    }

    const sortedSessions = [...allSessions].sort(
      (a, b) => a.startedAt.getTime() - b.startedAt.getTime(),
    );
    // La nota MÁS RECIENTE con texto, no la primera: "dónde lo dejé" es por
    // definición lo último que escribiste, y las sesiones sin nota se saltan
    // en vez de dejar la entrada muda.
    // (Recorrido hacia atrás a mano: `findLast` es ES2023 y esta lib también la
    // compila el Worker, que no la tiene.)
    let note: string | undefined;
    for (let index = sortedSessions.length - 1; index >= 0; index--) {
      if (sortedSessions[index].note?.trim()) {
        note = sortedSessions[index].note?.trim();
        break;
      }
    }
    const trackedSeconds = allSessions.reduce(
      (sum, session) => sum + (session.durationSec ?? 0),
      0,
    );

    return {
      key,
      kind: game.endless ? 'endless' : 'playthrough',
      iterationLabel: label,
      gameId: game.id,
      title: game.title,
      coverUrl: game.coverUrl,
      heroUrl: game.heroUrl,
      firstAt: first.at,
      firstPrecision: first.precision,
      lastAt: last.at,
      lastPrecision: last.precision,
      hours: totalHours ?? manualHours + trackedSeconds / 3600,
      sessions: sortedSessions,
      iterationId,
      month,
      note: note ?? null,
      state,
    };
  };

  // Un endless no tiene vueltas discretas, pero sí etapas en el viaje: si se
  // jugó en marzo y octubre aparece en ambos meses. Cada entrada contiene
  // solo las sesiones y horas MEDIDAS de ese mes. Las horas a mano de un
  // infinito no son de ningún mes (ver más abajo), así que las entradas ya no
  // suman el total del juego cuando las tiene.
  for (const game of games) {
    if (!game.endless) continue;
    const gameSessions = sessionsByGame.get(game.id) ?? [];
    const gameEvents = meaningfulEvents(eventsByGame.get(game.id) ?? [], game);
    const monthBuckets = new Map<string, JourneyMonthBucket>();
    const getMonthBucket = (at: Date): JourneyMonthBucket => {
      const key = `${at.getFullYear()}-${at.getMonth()}`;
      const bucket = monthBuckets.get(key) ?? {
        at: new Date(at.getFullYear(), at.getMonth(), 1),
        sessions: [],
        events: [],
        manualHours: 0,
      };
      monthBuckets.set(key, bucket);
      return bucket;
    };

    // Las sesiones, por su mes de juego; los eventos, por su fecha.
    for (const session of gameSessions)
      getMonthBucket(sessionDayOf(session)).sessions.push(session);
    for (const event of gameEvents) getMonthBucket(event.occurredAt).events.push(event);

    // Las horas a mano de un juego infinito no son de ningún mes (2026-11-25,
    // la misma regla que les quita el año en deriveLibrary): no tiene final,
    // 'resting' es una pausa y esas horas se han ido sumando durante años.
    // Antes se colgaban del último estado fechado de su partida y, si no
    // había, de "lo último que se sepa del juego": un juego de toda la vida
    // volcaba cientos de horas en un mes. Se cuentan aparte para no colarlas
    // tampoco como "resto"; siguen en el total del juego y en All time.
    let undatedManualHours = 0;
    for (const manual of game.manualIterations) undatedManualHours += manual.hours;
    // ¿Tiene el juego algún rastro fechado (sesiones, eventos, horas con año)?
    const hasDatedTrace = monthBuckets.size > 0;

    // Un endless con horas pero sin rastro fechado de dónde salieron (todo
    // manual y sin log): se le abre un mes igualmente para que no desaparezca
    // del viaje teniendo horas de verdad.
    if (monthBuckets.size === 0 && game.totalHours > 0) {
      getMonthBucket(game.lastPlayedAt ? lastPlayedDayOf(game.lastPlayedAt) : game.addedAt);
    }

    // El total del juego es el canónico (game.totalHours, el mismo que
    // enseñan Library y la ficha); lo repartido por meses puede quedarse
    // corto si alguna hora no tenía dónde caer. El resto se echa al mes MÁS
    // RECIENTE para que la suma de las entradas siga cuadrando con el total
    // — de ahí que los buckets vayan ordenados de nuevo a viejo.
    const sortedBuckets = [...monthBuckets.entries()].sort(
      ([, a], [, b]) => b.at.getTime() - a.at.getTime(),
    );
    const allocatedHours = sortedBuckets.reduce(
      (sum, [, bucket]) =>
        sum +
        bucket.manualHours +
        bucket.sessions.reduce((seconds, session) => seconds + (session.durationSec ?? 0), 0) /
          3600,
      0,
    );
    // Con rastro fechado, las horas sin fecha se quedan fuera de los meses
    // (siguen en el total del juego, en Library y en All time). Sin ningún
    // rastro, el único mes que se le abrió arriba se las lleva todas: es la
    // única forma de que el juego aparezca en el viaje.
    const unallocatedHours = Math.max(
      0,
      game.totalHours - allocatedHours - (hasDatedTrace ? undatedManualHours : 0),
    );

    for (const [monthKey, bucket] of sortedBuckets) {
      const entry = makeEntry({
        key: `endless:${game.id}:${monthKey}`,
        game,
        label: 'Endless game',
        allSessions: bucket.sessions,
        allEvents: bucket.events,
        manualHours: bucket.manualHours + (bucket === sortedBuckets[0]?.[1] ? unallocatedHours : 0),
        fallbackAt: bucket.at,
        state: game.currentState,
        iterationId: null,
        month: { year: bucket.at.getFullYear(), month: bucket.at.getMonth() },
      });
      if (entry) entries.push(entry);
    }
  }

  // El resto: una entrada por playthrough. El gameId se saca de sus propios
  // eventos o sesiones porque una iteración puede llegar aquí solo por tener
  // horas manuales, sin ninguna de las dos cosas — en ese caso no hay nada
  // que colocar y se descarta.
  for (const iterationId of iterationIds) {
    const allSessions = sessionsByIteration.get(iterationId) ?? [];
    const allEvents = eventsByIteration.get(iterationId) ?? [];
    const eventGameId = allEvents[0]?.gameId;
    const sessionGameId = allSessions[0]?.gameId;
    const gameId = eventGameId ?? sessionGameId;
    if (gameId === undefined) continue;

    const game = gameById.get(gameId);
    if (!game) continue;
    // Los endless ya salieron arriba, troceados por mes: pasarlos otra vez
    // aquí los duplicaría, una vez por mes y otra entera.
    if (game.endless) continue;
    const manual = manualByGame.get(game.id)?.get(iterationId);
    const entry = makeEntry({
      key: `iteration:${iterationId}`,
      game,
      label: allEvents[0]?.iterationLabel ?? 'Playthrough',
      allSessions,
      allEvents,
      manualHours: manual?.hours ?? 0,
      fallbackAt: manual?.year ? new Date(manual.year, 6, 1) : game.lastPlayedAt,
      state: latestRealStateEvent(allEvents)?.type ?? null,
      iterationId,
      month: null,
    });
    if (entry) entries.push(entry);
  }

  // De lo más reciente a lo más antiguo: el viaje se lee empezando por donde
  // estás ahora y bajando hacia atrás.
  return entries.sort((a, b) => b.lastAt.getTime() - a.lastAt.getTime());
};

// La entrada SIN sus sesiones, que es lo que viaja del main a las pantallas
// (F-41): el Journey pinta carátulas, fechas, horas y la última nota, y solo
// el rastro de puntitos del panel flotante necesita las sesiones sueltas, que
// se piden por juego al pasar el ratón (trailSessions). `sessionCount` es lo
// único que de ellas se lee siempre (el contador y "Manually logged").
export type JourneyEntrySummary = Omit<JourneyEntry, 'sessions'> & { sessionCount: number };

export const summarizeEntry = ({ sessions, ...entry }: JourneyEntry): JourneyEntrySummary => ({
  ...entry,
  sessionCount: sessions.length,
});

// Una carátula por JUEGO (TV-H3): la página de un mes del Journey de TV pintaba
// una por playthrough, y un juego con cinco vueltas cerradas ese mes salía
// cinco veces. Se queda la entrada más reciente de cada juego (su estado es el
// de ahora) con las horas de todas sumadas; el orden de llegada se conserva.
export const oneEntryPerGame = <T extends { gameId: string; hours: number; lastAt: Date }>(
  entries: readonly T[],
): T[] => {
  const byGame = new Map<string, { latest: T; hours: number }>();
  for (const entry of entries) {
    const seen = byGame.get(entry.gameId);
    if (!seen) {
      byGame.set(entry.gameId, { latest: entry, hours: entry.hours });
      continue;
    }
    seen.hours += entry.hours;
    if (entry.lastAt.getTime() > seen.latest.lastAt.getTime()) seen.latest = entry;
  }
  return [...byGame.values()].map(({ latest, hours }) => ({ ...latest, hours }));
};

// Las sesiones del rastro de una entrada, de vieja a nueva, a partir de las de
// su juego (en el orden de siempre, de nueva a vieja). Es el mismo reparto que
// hace buildEntries: un playthrough se queda con las suyas y un tramo de
// endless con las que arrancaron ese mes.
export const trailSessions = <T extends JourneySession & { iterationId: IterationId }>(
  entry: Pick<JourneyEntrySummary, 'iterationId' | 'month'>,
  gameSessions: readonly T[],
): T[] =>
  gameSessions
    .filter((session) => {
      if (!entry.month) return session.iterationId === entry.iterationId;
      const day = sessionDayOf(session);
      return day.getFullYear() === entry.month.year && day.getMonth() === entry.month.month;
    })
    .sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());
