// HOME 2.0: LA ESTANTERÍA.
//
// Home es el mueble que tienes junto a la pantalla, visto de frente.
// `buildShelf` decide qué hay en cada sitio y con qué medidas; el renderer solo
// lo pinta. Pura: sin React, sin IPC, con `now` inyectado y todo en hora LOCAL.
//
// Tres reglas la atraviesan:
//   1. El sitio es el estado: en tus manos, enchufado, en la pila, en la
//      puerta, encargado o en la balda de terminados. Cada juego está en UN
//      sitio (las baldas cuentan partidas, no juegos: ver `finished`). Lo
//      dejado o abandonado no sale en Home.
//   2. El grosor es tu tiempo, con una sola escala (`SHELF_PX_PER_HOUR`). En
//      la pila, la duración habitual (HowLongToBeat main) estirada a tu ritmo
//      (`pace.ratio`); en la balda, las horas de verdad. La duración se enseña
//      y nunca filtra ni recomienda.
//   3. La luz es la atención: lo tocado hace poco brilla, lo que lleva más de
//      60 días sin tocar en tus manos se apaga (`cold`).
//
// Horas: el progreso contra HowLongToBeat usa las horas TOTALES (las de la
// ficha); los hábitos (la tarde, las semanas) solo usan horas MEDIDAS.

import { DAY_MS } from '../../dateMath';
import type { StatusKey } from '../../gameStatus';
import { sessionDayMsOf } from '../../playDay';
import { sortUpNext, type PlanShelfReaders } from '../../planShelves';
import { isUnreleased, releaseDaysAway, type GameRelease } from '../../releaseDate';
import { C7_BANDS, C7_MIN_BAND } from '../insights/finishRates';
import {
  calendarDays,
  footerOf,
  isFutureFinish,
  isSitting,
  localDay,
  playDay,
  playDays,
  measuredSeconds,
  median,
  type HomeFooter,
  type HomeSession,
  type HomeUnlock,
  type Ms,
} from './homeCommon';

export type { HomeFooter, HomeUnlock, Ms } from './homeCommon';

// ── Las reglas, con sus números ─────────────────────────────────────────────

/** La escala de toda la pantalla: píxeles por hora de TU tiempo. */
export const SHELF_PX_PER_HOUR = 2.4;

/** Partidas terminadas (no infinitas, con HLTB y horas) para fiarse de tu ritmo. */
export const RATIO_MIN_SAMPLE = 8;
/** Sesiones medidas de 5 min o más para hablar de «una tarde». */
export const EVENING_MIN_SAMPLE = 5;
/** Partidas terminadas, casi todo medido, para las horas por semana. */
export const WEEK_MIN_SAMPLE = 3;
/** Parte de las horas de una partida que tiene que venir de sesiones medidas. */
export const WEEK_MEASURED_SHARE = 0.9;
/**
 * Sin muestra: las horas medidas de las últimas 8 semanas, entre las semanas
 * que de verdad cubren (de la primera sesión medida a hoy, entre 1 y 8).
 */
export const WEEK_FALLBACK_WEEKS = 8;
/** Días distintos con juego medido en esas semanas para fiarse del ritmo. */
export const WEEK_FALLBACK_MIN_DAYS = 2;
/**
 * Por debajo de una hora a la semana el ritmo no dice nada: con unos minutos
 * medidos salían «692 weeks to the credits» (HOM-H1, PLN-H11).
 */
export const MIN_WEEK_HOURS = 1;
/** Más de un año a ese ritmo no se cuenta en semanas: se dice que pasa del año. */
export const MAX_PACE_WEEKS = 52;

/**
 * Cuánto se tarda en `hours` al ritmo de `weekHours`, en medias semanas
 * («6.5»); `'over-a-year'` si pasa de `MAX_PACE_WEEKS`; null si no hay un
 * ritmo que valga (sin ritmo o por debajo de `MIN_WEEK_HOURS`). La usan la
 * estantería de Home y la ficha de un juego del Plan: una sola cuenta.
 */
export const weeksAtPace = (
  hours: number,
  weekHours: number | null,
): number | 'over-a-year' | null => {
  if (weekHours === null || !(weekHours >= MIN_WEEK_HOURS)) return null;
  const halves = Math.round((Math.max(0, hours) / weekHours) * 2) / 2;
  return halves > MAX_PACE_WEEKS ? 'over-a-year' : halves;
};

/** En tus manos y sin tocar más de esto: apagado. */
export const COLD_DAYS = 60;
/** Notas de sesión que se enseñan de cada juego en tus manos. */
export const NOTES_MAX = 3;

/** Enchufados: infinitos con sesión en los últimos 45 días, 4 como mucho. */
export const PLUGGED_WINDOW_DAYS = 45;
export const PLUGGED_MAX = 4;
export const PLUGGED_LIT_DAYS = 14;
export const PLUGGED_WARM_DAYS = 30;
/** Un tramo de tardes sigue mientras no pasen más días que esto entre dos. */
export const STRETCH_GAP_DAYS = 3;

/** En la puerta: salió (con día) en los últimos 60 días, 8 como mucho. */
export const DOOR_WINDOW_DAYS = 60;
export const DOOR_MAX = 8;
/** Encargados: sale (con día) en los próximos 90 días, 4 como mucho. */
export const ORDER_WINDOW_DAYS = 90;
export const ORDER_MAX = 4;

/** Mínimo de juegos en un grupo para decir un porcentaje en la caja. */
export const ODDS_MIN_GROUP = C7_MIN_BAND;
/** Los avances que mira la caja, del más lejano al más corto. */
export const ODDS_REACH: readonly number[] = [1, 0.75, 0.5, 0.25];

// ── Entrada ─────────────────────────────────────────────────────────────────

export type ShelfEventType =
  'started' | 'completed' | 'dropped' | 'on_hold' | 'resting' | 'plan_to_play';
export type ShelfPrecision = 'datetime' | 'day' | 'month' | 'year' | 'unknown';

export type ShelfGame = {
  id: string;
  title: string;
  coverUrl: string | null;
  heroUrl: string | null;
  status: StatusKey;
  endless: boolean;
  hltbMain: number | null;
  /** Horas totales (medidas, importadas y manuales): las de la ficha. */
  totalHours: number;
  lastPlayedAt: Ms | null;
  sessionCount: number;
  /** Tiene ejecutable que lanzar desde aquí. */
  canLaunch: boolean;
  /** Sesión abierta: la de este PC si hay una; si no, la de otro (remote). */
  live: ShelfLive | null;
  /** Horas tecleadas a mano, por partida (las suma a las de sus sesiones). */
  manualHours: readonly { playthroughId: string; hours: number }[];
  /** Cuándo entró en la biblioteca (para nombrar el que espera, VAC-H7). */
  addedAt?: Ms;
};

export type ShelfPlanned = {
  id: string;
  title: string;
  coverUrl: string | null;
  heroUrl: string | null;
  endless: boolean;
  hltbMain: number | null;
  /** Fijado en Up next (null = no está en la pila). */
  pinnedAt: Ms | null;
  release: GameRelease<Ms>;
  /** Desde cuándo está en el Plan (`planWaitingSince`). */
  plannedAt: Ms;
};

export type ShelfSession = HomeSession & {
  id: string;
  playthroughId: string;
  /** El dispositivo que la midió, o null si no se sabe. */
  deviceId: string | null;
};

export type ShelfEvent = {
  gameId: string;
  playthroughId: string;
  type: ShelfEventType;
  at: Ms;
  precision: ShelfPrecision;
};

export type ShelfInput = {
  now: Ms;
  games: readonly ShelfGame[];
  planned: readonly ShelfPlanned[];
  sessions: readonly ShelfSession[];
  /** Los eventos de estado, en orden de creación (los empates de fecha los desempata ese orden). */
  events: readonly ShelfEvent[];
  /** Los logros recientes, el más nuevo primero (para el pie). */
  unlocks: readonly HomeUnlock[];
  /** Este PC, para el tramo de tardes de los enchufados. */
  thisDeviceId: string | null;
};

// ── Salida ──────────────────────────────────────────────────────────────────

export type ShelfPace = {
  /** Tus horas por hora «habitual» de HowLongToBeat; 1 sin muestra. */
  ratio: number;
  /** Partidas que entraron en la mediana. */
  ratioSample: number;
  /** false: `ratio` es 1 por falta de muestra, y las frases hablan de «usual length». */
  ratioKnown: boolean;
  /** Minutos de una tarde habitual (mediana de las sesiones medidas de 5 min o más). */
  eveningMin: number | null;
  eveningSample: number;
  /** Horas por semana que le das al juego que tienes entre manos. */
  weekHours: number | null;
  /** De dónde salió: partidas terminadas, o lo jugado en las últimas 8 semanas. */
  weekSource: 'finished' | 'recent' | null;
  weekSample: number;
};

export type ShelfLive = {
  since: Ms;
  remote: boolean;
  deviceName: string | null;
  /**
   * La de otro dispositivo: su última señal sincronizada (o su arranque si no
   * latió), para decir si sigue en marcha o calla (SYN-H10). Sin ella, cuenta
   * el arranque.
   */
  lastSignal?: Ms | null;
};

/**
 * `day`: el día que se dice de la nota (medianoche local), el de su sesión: de
 * juego si es medida (de 06:00 a 06:00, `shared/playDay`), su fecha si es a mano.
 */
export type ShelfNote = { sessionId: string; at: Ms; day: Ms; text: string };

export type ShelfHand = {
  id: string;
  title: string;
  coverUrl: string | null;
  heroUrl: string | null;
  /** Horas totales (las de la ficha). */
  hours: number;
  hltb: number | null;
  /** hours / hltb, sin recortar (pasa de 1 si ya pasaste los créditos). */
  progress: number | null;
  /** Horas que faltan para los créditos habituales (0 si ya pasaste). */
  toCredits: number | null;
  /** La última tarde: su día (medianoche local) y lo medido ese día. */
  lastEvening: { day: Ms; seconds: number } | null;
  /** Días distintos con sesiones medidas. */
  evenings: number;
  measuredSessions: number;
  /** Días de calendario desde la última vez que se jugó. */
  daysSinceLast: number | null;
  /** Días desde que pasó a Playing (su último `started`). */
  heldDays: number | null;
  /** Más de `COLD_DAYS` sin tocarlo: se pinta apagado. */
  cold: boolean;
  canLaunch: boolean;
  live: ShelfLive | null;
  /** Las últimas notas de sesión con texto, la más nueva primero. */
  notes: ShelfNote[];
  /** La última sesión del juego: donde se escribe la nota nueva. */
  lastSessionId: string | null;
};

export type ShelfLight = 'lit' | 'warm' | 'off';

export type ShelfCartridge = {
  id: string;
  title: string;
  coverUrl: string | null;
  heroUrl: string | null;
  hours: number;
  lastSessionAt: Ms;
  daysSinceLast: number;
  light: ShelfLight;
  /** El último tramo de tardes (en este PC si tiene sesiones aquí). */
  stretch: { evenings: number; from: Ms; to: Ms; thisDevice: boolean } | null;
  canLaunch: boolean;
  live: ShelfLive | null;
};

export type ShelfSlabKind = 'timed' | 'untimed' | 'unreleased';

export type ShelfSlab = {
  id: string;
  title: string;
  coverUrl: string | null;
  heroUrl: string | null;
  kind: ShelfSlabKind;
  /** HowLongToBeat main (null sin dato o infinito). */
  usual: number | null;
  /** `usual × ratio`. */
  yours: number | null;
  release: GameRelease<Ms>;
  /** Sin salir y con día conocido: ese día (medianoche local). */
  releaseDay: Ms | null;
  pinnedDays: number;
  planDays: number;
  /** Horas tuyas de la pila por encima de esta losa, y con ella. */
  fromHours: number;
  toHours: number;
};

export type ShelfPile = {
  slabs: ShelfSlab[];
  /** Los de duración conocida: cuántos, horas tuyas y semanas a `weekHours`. */
  total: { timed: number; hours: number; weeks: number | null };
};

export type ShelfParcel = {
  id: string;
  title: string;
  coverUrl: string | null;
  heroUrl: string | null;
  releaseDay: Ms;
  daysOut: number;
  planDays: number;
  usual: number | null;
  yours: number | null;
};

/** Un infinito en curso que no está enchufado ahora (ver `Shelf.unplugged`). */
export type ShelfUnplugged = {
  id: string;
  title: string;
  status: StatusKey;
  /** La última sesión medida, o null si no tiene ninguna. */
  lastSessionAt: Ms | null;
};

export type ShelfOrder = {
  id: string;
  title: string;
  coverUrl: string | null;
  heroUrl: string | null;
  releaseDay: Ms;
  daysLeft: number;
  /** Profundidad en la regla de la pila: `días / 7 × weekHours`. */
  depthHours: number | null;
};

export type ShelfSpine = {
  /** El id de la partida. */
  key: string;
  gameId: string;
  title: string;
  coverUrl: string | null;
  /** Horas de ESA partida. */
  hours: number;
  hltb: number | null;
  /** Medianoche local del día en que se terminó. */
  day: Ms;
  precision: ShelfPrecision;
  /**
   * Su fecha es posterior a hoy (P3-H12): está en la balda de este año y se
   * dice con la fecha tecleada.
   */
  future?: boolean;
};

export type ShelfFinished = {
  year: number;
  spines: ShelfSpine[];
  /**
   * Partidas terminadas este año que CUENTAN: sin las fechadas después de hoy
   * (V19-M2-3), que están en la balda con su fecha pero aún no han pasado.
   */
  finished: number;
  /** Sus horas, con la misma regla. */
  hours: number;
  /** Días que quedan de año después de hoy. */
  daysLeft: number;
};

/** Un año de la silueta de «Step back»: partidas terminadas y sus horas. */
export type ShelfYear = {
  year: number;
  /** Partidas terminadas ese año (la misma regla que `finished`). */
  finished: number;
  hours: number;
};

export type Shelf = {
  now: Ms;
  pace: ShelfPace;
  hands: ShelfHand[];
  plugged: ShelfCartridge[];
  /**
   * LOS INFINITOS (P2-I1). No van en las manos (no tienen créditos que
   * alcanzar): van enchufados, y solo se enchufan los jugados en los últimos
   * PLUGGED_WINDOW_DAYS días (PLUGGED_MAX como mucho). Los demás en curso
   * (Playing o Resting) quedaban sin sitio en Home: aquí, para su «+N» en
   * «Plugged in». Y cuántos infinitos hay en Playing, para que el canto de las
   * manos cuadre con Playing de Library.
   */
  unplugged: ShelfUnplugged[];
  endlessPlaying: number;
  pile: ShelfPile;
  door: ShelfParcel[];
  order: ShelfOrder[];
  /**
   * Cuántos encargos hay de verdad en la ventana de 90 días: la calle enseña
   * los ORDER_MAX más cercanos y el canto dice «4 of 7» (P2-H10).
   */
  orderTotal: number;
  finished: ShelfFinished;
  /**
   * Del año del primer terminado al actual, vacíos incluidos (vacío si nunca
   * se terminó nada): la silueta del botón «Step back». Sale de los mismos
   * datos que `finished`, para que Home no necesite la consulta del mueble.
   */
  years: ShelfYear[];
  footer: HomeFooter;
  /** Lo que hace falta para `finishOdds`, calculado una vez. */
  odds: FinishTable;
  /**
   * Con las manos vacías, el juego de la biblioteca sin empezar que entró el
   * último (VAC-H7): un juego sin estado no tiene sitio en Home (el sitio es
   * el estado), pero «nothing on the go» lo nombra para que el primero que
   * añades no desaparezca. Null con algo en las manos o sin ninguno así.
   */
  waiting: { id: string; title: string } | null;
};

// ── Partidas ────────────────────────────────────────────────────────────────

type Playthrough = {
  id: string;
  gameId: string;
  /** Totales: sesiones (medidas e importadas) más las manuales. */
  hours: number;
  measuredHours: number;
  firstMeasuredAt: Ms | null;
  events: ShelfEvent[];
};

const isDated = (event: ShelfEvent): boolean => event.precision !== 'unknown';

/** El último evento real (sin `plan_to_play`); en un empate de fecha, el creado después. */
const latestReal = (events: readonly ShelfEvent[]): ShelfEvent | null => {
  let latest: ShelfEvent | null = null;
  for (const event of events) {
    if (event.type === 'plan_to_play') continue;
    if (!latest || event.at >= latest.at) latest = event;
  }
  return latest;
};

/** El último `completed` con fecha de una partida. */
const completionOf = (events: readonly ShelfEvent[]): ShelfEvent | null => {
  let latest: ShelfEvent | null = null;
  for (const event of events) {
    if (event.type !== 'completed' || !isDated(event)) continue;
    if (!latest || event.at >= latest.at) latest = event;
  }
  return latest;
};

const playthroughsOf = (input: ShelfInput): Map<string, Playthrough> => {
  const byId = new Map<string, Playthrough>();
  const get = (id: string, gameId: string): Playthrough => {
    let playthrough = byId.get(id);
    if (!playthrough) {
      playthrough = { id, gameId, hours: 0, measuredHours: 0, firstMeasuredAt: null, events: [] };
      byId.set(id, playthrough);
    }
    return playthrough;
  };
  for (const session of input.sessions) {
    const playthrough = get(session.playthroughId, session.gameId);
    if (session.manual) {
      playthrough.hours += Math.max(0, session.durationSec ?? 0) / 3600;
      continue;
    }
    const hours = measuredSeconds(session, input.now) / 3600;
    playthrough.hours += hours;
    playthrough.measuredHours += hours;
    if (playthrough.firstMeasuredAt === null || session.startedAt < playthrough.firstMeasuredAt) {
      playthrough.firstMeasuredAt = session.startedAt;
    }
  }
  for (const game of input.games) {
    for (const manual of game.manualHours) {
      get(manual.playthroughId, game.id).hours += Math.max(0, manual.hours);
    }
  }
  for (const event of input.events) get(event.playthroughId, event.gameId).events.push(event);
  for (const playthrough of byId.values()) {
    // Estable: los empates de fecha se quedan en el orden de creación.
    playthrough.events.sort((a, b) => a.at - b.at);
  }
  return byId;
};

// ── El ritmo ────────────────────────────────────────────────────────────────

const WEEK_MS = 7 * DAY_MS;

const paceOf = (
  input: ShelfInput,
  playthroughs: Map<string, Playthrough>,
  gamesById: Map<string, ShelfGame>,
): ShelfPace => {
  const ratios: number[] = [];
  const weeks: number[] = [];
  for (const playthrough of playthroughs.values()) {
    const game = gamesById.get(playthrough.gameId);
    if (!game || game.endless || playthrough.hours <= 0) continue;
    if (latestReal(playthrough.events)?.type !== 'completed') continue;
    if (game.hltbMain !== null && game.hltbMain > 0) ratios.push(playthrough.hours / game.hltbMain);

    const completed = completionOf(playthrough.events);
    if (
      completed &&
      (completed.precision === 'datetime' || completed.precision === 'day') &&
      playthrough.firstMeasuredAt !== null &&
      playthrough.measuredHours >= WEEK_MEASURED_SHARE * playthrough.hours
    ) {
      const spanWeeks = Math.max(WEEK_MS, completed.at - playthrough.firstMeasuredAt) / WEEK_MS;
      weeks.push(playthrough.hours / spanWeeks);
    }
  }

  const sittings = input.sessions
    .filter(isSitting)
    .map((session) => (session.durationSec ?? 0) / 60);

  let weekHours: number | null = null;
  let weekSource: ShelfPace['weekSource'] = null;
  if (weeks.length >= WEEK_MIN_SAMPLE) {
    weekHours = median(weeks);
    weekSource = 'finished';
  } else {
    // Lo jugado de verdad en las últimas semanas, entre las semanas que cubre
    // lo medido (con todo de hoy, una, no ocho), y solo con juego en más de
    // un día: unos minutos de una tarde no son un ritmo.
    const since = input.now - WEEK_FALLBACK_WEEKS * WEEK_MS;
    let seconds = 0;
    let first: Ms | null = null;
    const days = new Set<Ms>();
    for (const session of input.sessions) {
      if (session.manual || session.startedAt > input.now) continue;
      if (first === null || session.startedAt < first) first = session.startedAt;
      if (session.startedAt < since) continue;
      const value = measuredSeconds(session, input.now);
      if (value <= 0) continue;
      seconds += value;
      days.add(playDay(session.startedAt));
    }
    if (seconds > 0 && first !== null && days.size >= WEEK_FALLBACK_MIN_DAYS) {
      const covered = Math.min(WEEK_FALLBACK_WEEKS, Math.max(1, (input.now - first) / WEEK_MS));
      weekHours = seconds / 3600 / covered;
      weekSource = 'recent';
    }
  }
  // Un ritmo de minutos a la semana no se usa para nada (ni semanas, ni regla
  // de la pila, ni la ficha): se dice en horas.
  if (weekHours !== null && weekHours < MIN_WEEK_HOURS) {
    weekHours = null;
    weekSource = null;
  }

  const ratioKnown = ratios.length >= RATIO_MIN_SAMPLE;
  return {
    ratio: ratioKnown ? median(ratios) : 1,
    ratioSample: ratios.length,
    ratioKnown,
    eveningMin: sittings.length >= EVENING_MIN_SAMPLE ? median(sittings) : null,
    eveningSample: sittings.length,
    weekHours,
    weekSource,
    weekSample: weeks.length,
  };
};

// ── La probabilidad de la caja ──────────────────────────────────────────────

/** Un juego tal como lo cuenta la probabilidad. */
export type OddsGame = {
  endless: boolean;
  hltbMain: number | null;
  /** Horas totales. */
  hours: number;
  /** Lo terminaste alguna vez (Beaten o alguna partida con `completed`). */
  finished: boolean;
};

export type OddsGroup = {
  started: number;
  finished: number;
  /** Porcentaje entero de terminados, o null con menos de `ODDS_MIN_GROUP`. */
  percent: number | null;
};

export type FinishTable = {
  /** Por duración habitual, con los mismos tramos que Stats (C7). */
  bands: (OddsGroup & { from: number; to: number })[];
  /** Por avance frente a la duración habitual, del más lejano al más corto. */
  reach: (OddsGroup & { share: number })[];
};

export type FinishOdds =
  | { kind: 'reach'; share: number; percent: number; started: number; finished: number }
  | {
      kind: 'length';
      from: number;
      to: number;
      percent: number;
      started: number;
      finished: number;
    };

const groupOf = (games: readonly OddsGame[]): OddsGroup => {
  const finished = games.filter((game) => game.finished).length;
  return {
    started: games.length,
    finished,
    percent: games.length >= ODDS_MIN_GROUP ? Math.round((finished / games.length) * 100) : null,
  };
};

/**
 * La tabla de la que sale la frase de la caja. Solo cuentan los empezados no
 * infinitos (horas > 0) con duración habitual: «de los que empezaste entre 10
 * y 25 horas, terminaste el 46 %», «de los que llevaste a la mitad, el 79 %».
 * Los tramos son los de «Do you finish the long ones?» de Stats; la muestra
 * no: Stats cuenta partidas cerradas y esto, los juegos que empezaste.
 */
export const finishTableOf = (games: readonly OddsGame[]): FinishTable => {
  const started = games.filter(
    (game) => !game.endless && game.hours > 0 && game.hltbMain !== null && game.hltbMain > 0,
  );
  return {
    bands: C7_BANDS.map((band) => ({
      ...groupOf(
        started.filter(
          (game) => (game.hltbMain as number) >= band.from && (game.hltbMain as number) < band.to,
        ),
      ),
      from: band.from,
      to: band.to,
    })),
    reach: ODDS_REACH.map((share) => ({
      ...groupOf(started.filter((game) => game.hours >= share * (game.hltbMain as number))),
      share,
    })),
  };
};

/**
 * La probabilidad de terminar ESTE juego: por lo lejos que ya has llegado si
 * has pasado del 25 % de su duración habitual (el avance más largo alcanzado
 * con muestra), y si no, por su duración. Null sin duración habitual o sin
 * muestra suficiente en ningún grupo que le toque.
 */
export const finishOdds = (
  game: { hltbMain: number | null; hours: number },
  table: FinishTable,
): FinishOdds | null => {
  if (game.hltbMain === null || game.hltbMain <= 0) return null;
  const progress = game.hours > 0 ? game.hours / game.hltbMain : 0;
  for (const group of table.reach) {
    if (progress < group.share || group.percent === null) continue;
    return {
      kind: 'reach',
      share: group.share,
      percent: group.percent,
      started: group.started,
      finished: group.finished,
    };
  }
  const band = table.bands.find(
    (item) => (game.hltbMain as number) >= item.from && (game.hltbMain as number) < item.to,
  );
  if (!band || band.percent === null) return null;
  return {
    kind: 'length',
    from: band.from,
    to: band.to,
    percent: band.percent,
    started: band.started,
    finished: band.finished,
  };
};

// ── Sitio a sitio ───────────────────────────────────────────────────────────

const byTitle = (a: { title: string }, b: { title: string }): number =>
  a.title.localeCompare(b.title, 'en', { sensitivity: 'base' });

const usualOf = (hltbMain: number | null, endless: boolean): number | null =>
  !endless && hltbMain !== null && hltbMain > 0 ? hltbMain : null;

const sessionsByGame = (sessions: readonly ShelfSession[]): Map<string, ShelfSession[]> => {
  const out = new Map<string, ShelfSession[]>();
  for (const session of sessions) {
    const list = out.get(session.gameId) ?? [];
    list.push(session);
    out.set(session.gameId, list);
  }
  return out;
};

const handOf = (
  game: ShelfGame,
  sessions: readonly ShelfSession[],
  events: readonly ShelfEvent[],
  now: Ms,
): ShelfHand => {
  const measured = sessions.filter((session) => !session.manual);
  const days = new Map<Ms, number>();
  for (const session of measured) {
    const day = playDay(session.startedAt);
    days.set(day, (days.get(day) ?? 0) + measuredSeconds(session, now));
  }
  const lastDay = days.size > 0 ? Math.max(...days.keys()) : null;

  const newestFirst = [...sessions].sort((a, b) => b.startedAt - a.startedAt);
  const notes: ShelfNote[] = [];
  for (const session of newestFirst) {
    const text = session.note?.trim();
    if (!text) continue;
    notes.push({
      sessionId: session.id,
      at: session.startedAt,
      day: sessionDayMsOf({ startedAt: session.startedAt, isManual: session.manual }),
      text,
    });
    if (notes.length >= NOTES_MAX) break;
  }

  const started = events.reduce<Ms | null>(
    (latest, event) =>
      event.type === 'started' && (latest === null || event.at > latest) ? event.at : latest,
    null,
  );
  const hltb = usualOf(game.hltbMain, false);
  const daysSinceLast = game.lastPlayedAt === null ? null : playDays(game.lastPlayedAt, now);
  const heldDays = started === null ? null : calendarDays(started, now);
  const idle = daysSinceLast ?? heldDays;

  return {
    id: game.id,
    title: game.title,
    coverUrl: game.coverUrl,
    heroUrl: game.heroUrl,
    hours: game.totalHours,
    hltb,
    progress: hltb === null ? null : game.totalHours / hltb,
    toCredits: hltb === null ? null : Math.max(0, hltb - game.totalHours),
    lastEvening: lastDay === null ? null : { day: lastDay, seconds: days.get(lastDay) ?? 0 },
    evenings: days.size,
    measuredSessions: measured.length,
    daysSinceLast,
    heldDays,
    cold: game.live === null && idle !== null && idle > COLD_DAYS,
    canLaunch: game.canLaunch,
    live: game.live,
    notes,
    lastSessionId: newestFirst[0]?.id ?? null,
  };
};

/**
 * Cuánto puede ir por delante del reloj una «última vez» sin dejar de creerse
 * (`now` llega redondeado al minuto, y un reloj de otro PC puede ir un poco
 * adelantado).
 */
export const FUTURE_SLACK_MS = 60 * 60 * 1000;

// El jugado más recientemente delante; una sesión en vivo (la de este PC antes
// que la de otro) va delante de todo. REC-H15: una «última vez» en el futuro
// (sesiones de un reloj adelantado) no cuenta como la más reciente: ganaba
// siempre, y Home no decía nada del juego que se acababa de jugar.
const handOrder =
  (now: Ms) =>
  (a: ShelfGame, b: ShelfGame): number => {
    const liveRank = (game: ShelfGame): number => (game.live ? (game.live.remote ? 1 : 0) : 2);
    const recent = (game: ShelfGame): number =>
      game.lastPlayedAt !== null && game.lastPlayedAt <= now + FUTURE_SLACK_MS
        ? game.lastPlayedAt
        : -Infinity;
    return liveRank(a) - liveRank(b) || recent(b) - recent(a) || byTitle(a, b);
  };

/** El último tramo de tardes: días con sesión sin huecos de más de `STRETCH_GAP_DAYS`. */
const stretchOf = (
  sessions: readonly ShelfSession[],
  thisDeviceId: string | null,
): ShelfCartridge['stretch'] => {
  const measured = sessions.filter((session) => !session.manual);
  const here =
    thisDeviceId === null ? [] : measured.filter((session) => session.deviceId === thisDeviceId);
  const pool = here.length > 0 ? here : measured;
  if (pool.length === 0) return null;
  const days = [...new Set(pool.map((session) => playDay(session.startedAt)))].sort(
    (a, b) => b - a,
  );
  let from = days[0] as Ms;
  let evenings = 1;
  for (const day of days.slice(1)) {
    if (calendarDays(day, from) > STRETCH_GAP_DAYS) break;
    from = day;
    evenings += 1;
  }
  return { evenings, from, to: days[0] as Ms, thisDevice: here.length > 0 };
};

const lightOf = (days: number): ShelfLight =>
  days <= PLUGGED_LIT_DAYS ? 'lit' : days <= PLUGGED_WARM_DAYS ? 'warm' : 'off';

const UP_NEXT: PlanShelfReaders<ShelfPlanned> = {
  pinnedAt: (game) => game.pinnedAt,
  title: (game) => game.title,
  unreleased: () => false,
  releaseSortKey: () => 0,
};

/** El día de salida, solo si se sabe el día (medianoche local). */
const releaseDayOf = (release: GameRelease<Ms>): Ms | null =>
  release.releaseDate !== null && release.releaseDatePrecision === 'day'
    ? localDay(release.releaseDate)
    : null;

const pileOf = (input: ShelfInput, pace: ShelfPace): ShelfPile => {
  const { now } = input;
  const today = new Date(now);
  const weeksOf = (hours: number): number | null =>
    pace.weekHours === null || pace.weekHours <= 0 ? null : hours / pace.weekHours;

  const slabs: ShelfSlab[] = [];
  let depth = 0;
  for (const game of sortUpNext(input.planned, UP_NEXT)) {
    const usual = usualOf(game.hltbMain, game.endless);
    const unreleased = isUnreleased(game.release, today);
    const kind: ShelfSlabKind = unreleased ? 'unreleased' : usual === null ? 'untimed' : 'timed';
    const yours = usual === null ? null : usual * pace.ratio;
    const fromHours = depth;
    if (kind === 'timed' && yours !== null) depth += yours;
    slabs.push({
      id: game.id,
      title: game.title,
      coverUrl: game.coverUrl,
      heroUrl: game.heroUrl,
      kind,
      usual,
      yours,
      release: game.release,
      releaseDay: unreleased ? releaseDayOf(game.release) : null,
      pinnedDays: calendarDays(game.pinnedAt as Ms, now),
      planDays: calendarDays(game.plannedAt, now),
      fromHours,
      toHours: depth,
    });
  }

  const timed = slabs.filter((slab) => slab.kind === 'timed');
  return {
    slabs,
    total: { timed: timed.length, hours: depth, weeks: weeksOf(depth) },
  };
};

const doorAndOrderOf = (
  input: ShelfInput,
  pace: ShelfPace,
): { door: ShelfParcel[]; order: ShelfOrder[]; orderTotal: number } => {
  const { now } = input;
  const door: ShelfParcel[] = [];
  const order: ShelfOrder[] = [];
  for (const game of input.planned) {
    if (game.pinnedAt !== null) continue;
    const releaseDay = releaseDayOf(game.release);
    if (releaseDay === null) continue;
    const art = { id: game.id, title: game.title, coverUrl: game.coverUrl, heroUrl: game.heroUrl };
    // La cuenta de la fila y de la ficha del Plan (P3-H11): días de calendario.
    const days = releaseDaysAway(game.release, new Date(now)) ?? calendarDays(now, releaseDay);
    // Sale hoy: ya está en la puerta esta mañana.
    if (days <= 0 && -days <= DOOR_WINDOW_DAYS) {
      const usual = usualOf(game.hltbMain, game.endless);
      door.push({
        ...art,
        releaseDay,
        daysOut: Math.abs(days),
        planDays: calendarDays(game.plannedAt, now),
        usual,
        yours: usual === null ? null : usual * pace.ratio,
      });
    } else if (days >= 1 && days <= ORDER_WINDOW_DAYS) {
      order.push({
        ...art,
        releaseDay,
        daysLeft: days,
        depthHours: pace.weekHours === null ? null : (days / 7) * pace.weekHours,
      });
    }
  }
  door.sort((a, b) => a.daysOut - b.daysOut || byTitle(a, b));
  order.sort((a, b) => a.daysLeft - b.daysLeft || byTitle(a, b));
  return {
    door: door.slice(0, DOOR_MAX),
    order: order.slice(0, ORDER_MAX),
    orderTotal: order.length,
  };
};

type Completion = { spine: ShelfSpine; at: Ms };

/** Cada partida terminada (con fecha) de un juego no infinito, en orden. */
const completionsOf = (
  playthroughs: Map<string, Playthrough>,
  gamesById: Map<string, ShelfGame>,
  now: Ms,
): Completion[] => {
  const today = localDay(now);
  const out: Completion[] = [];
  for (const playthrough of playthroughs.values()) {
    const game = gamesById.get(playthrough.gameId);
    if (!game || game.endless) continue;
    const completed = completionOf(playthrough.events);
    if (!completed) continue;
    out.push({
      spine: {
        key: playthrough.id,
        gameId: game.id,
        title: game.title,
        coverUrl: game.coverUrl,
        hours: playthrough.hours,
        hltb: usualOf(game.hltbMain, false),
        day: localDay(completed.at),
        precision: completed.precision,
        future: isFutureFinish(completed, today),
      },
      at: completed.at,
    });
  }
  out.sort((a, b) => a.at - b.at || byTitle(a.spine, b.spine));
  return out;
};

const finishedOf = (input: ShelfInput, completions: readonly Completion[]): ShelfFinished => {
  const year = new Date(input.now).getFullYear();
  const from = new Date(year, 0, 1).getTime();
  // Lo fechado después de este año (P3-H12: un «Beaten» tecleado en 2030)
  // está en esta balda, con su fecha dicha: no hay balda de un año por venir.
  const spines = completions.filter((item) => item.at >= from).map((item) => item.spine);
  // V19-M2-3: it stands on the shelf with its date said, but it has not
  // happened: it counts in no «finished this year» figure until its date.
  const counted = spines.filter((spine) => !spine.future);
  return {
    year,
    spines,
    finished: counted.length,
    hours: counted.reduce((sum, spine) => sum + spine.hours, 0),
    daysLeft: calendarDays(input.now, new Date(year, 11, 31).getTime()),
  };
};

/**
 * Los años del primer terminado al de `now`, vacíos incluidos. Un terminado
 * con fecha posterior a este año (un reloj adelantado, un año mal tecleado) no
 * alarga la lista: cuenta en este año, como en su balda (P3-H12).
 */
const yearsOf = (now: Ms, completions: readonly Completion[]): ShelfYear[] => {
  const current = new Date(now).getFullYear();
  const first = completions[0];
  if (!first) return [];
  const start = Math.min(new Date(first.at).getFullYear(), current);
  const years: ShelfYear[] = [];
  for (let year = start; year <= current; year++) years.push({ year, finished: 0, hours: 0 });
  for (const item of completions) {
    // V19-M2-3: a finish dated after today counts in no year until it comes.
    if (item.spine.future) continue;
    const slot = years[Math.min(new Date(item.at).getFullYear(), current) - start];
    if (!slot) continue;
    slot.finished += 1;
    slot.hours += item.spine.hours;
  }
  return years;
};

/** El último juego sin empezar que entró en la biblioteca (ver `Shelf.waiting`). */
const waitingOf = (games: readonly ShelfGame[]): Shelf['waiting'] => {
  const unplayed = games.filter((game) => game.status === 'unplayed');
  if (unplayed.length === 0) return null;
  const newest = [...unplayed].sort(
    (a, b) => (b.addedAt ?? -Infinity) - (a.addedAt ?? -Infinity) || byTitle(a, b),
  )[0] as ShelfGame;
  return { id: newest.id, title: newest.title };
};

// ── Todo junto ──────────────────────────────────────────────────────────────

export const buildShelf = (input: ShelfInput): Shelf => {
  const { now } = input;
  const gamesById = new Map(input.games.map((game) => [game.id, game]));
  const playthroughs = playthroughsOf(input);
  const sessions = sessionsByGame(input.sessions);
  const eventsByGame = new Map<string, ShelfEvent[]>();
  for (const event of input.events) {
    const list = eventsByGame.get(event.gameId) ?? [];
    list.push(event);
    eventsByGame.set(event.gameId, list);
  }
  for (const list of eventsByGame.values()) list.sort((a, b) => a.at - b.at);

  const pace = paceOf(input, playthroughs, gamesById);
  const used = new Set<string>();

  // En tus manos.
  const hands = input.games
    .filter((game) => game.status === 'playing' && !game.endless)
    .sort(handOrder(now))
    .map((game) => handOf(game, sessions.get(game.id) ?? [], eventsByGame.get(game.id) ?? [], now));
  for (const hand of hands) used.add(hand.id);

  // Enchufados.
  const plugged: ShelfCartridge[] = [];
  for (const game of input.games) {
    // Un infinito en `resting` es su estado normal (así nace) y se enchufa;
    // uno abandonado (`dropped`) no sale en Home.
    if (!game.endless || game.status === 'dropped' || used.has(game.id)) continue;
    const gameSessions = (sessions.get(game.id) ?? []).filter((session) => !session.manual);
    const last = gameSessions.reduce<Ms | null>(
      (latest, session) =>
        latest === null || session.startedAt > latest ? session.startedAt : latest,
      null,
    );
    if (last === null) continue;
    const daysSinceLast = Math.max(0, playDays(last, now));
    if (daysSinceLast > PLUGGED_WINDOW_DAYS) continue;
    plugged.push({
      id: game.id,
      title: game.title,
      coverUrl: game.coverUrl,
      heroUrl: game.heroUrl,
      hours: game.totalHours,
      lastSessionAt: last,
      daysSinceLast,
      light: lightOf(daysSinceLast),
      stretch: stretchOf(gameSessions, input.thisDeviceId),
      canLaunch: game.canLaunch,
      live: game.live,
    });
  }
  plugged.sort((a, b) => b.lastSessionAt - a.lastSessionAt || byTitle(a, b));
  const pluggedShown = plugged.slice(0, PLUGGED_MAX);

  // Los infinitos en curso que no caben enchufados (P2-I1).
  const shownIds = new Set(pluggedShown.map((cart) => cart.id));
  const unplugged: ShelfUnplugged[] = input.games
    .filter(
      (game) =>
        game.endless &&
        (game.status === 'playing' || game.status === 'resting') &&
        !shownIds.has(game.id),
    )
    .map((game) => ({
      id: game.id,
      title: game.title,
      status: game.status,
      lastSessionAt: (sessions.get(game.id) ?? []).reduce<Ms | null>(
        (latest, session) =>
          !session.manual && (latest === null || session.startedAt > latest)
            ? session.startedAt
            : latest,
        null,
      ),
    }))
    .sort(
      (a, b) => (b.lastSessionAt ?? -Infinity) - (a.lastSessionAt ?? -Infinity) || byTitle(a, b),
    );
  const endlessPlaying = input.games.filter(
    (game) => game.endless && game.status === 'playing',
  ).length;

  // La pila, la puerta y lo encargado (todo del Plan, que no es la biblioteca).
  const pile = pileOf(input, pace);
  const { door, order, orderTotal } = doorAndOrderOf(input, pace);

  // La balda del año.
  const completions = completionsOf(playthroughs, gamesById, now);
  const finished = finishedOf(input, completions);

  // La probabilidad: un juego terminado es Beaten o tiene alguna partida con `completed`.
  const completedGames = new Set(
    input.events.filter((event) => event.type === 'completed').map((event) => event.gameId),
  );
  const odds = finishTableOf(
    input.games.map((game) => ({
      endless: game.endless,
      hltbMain: game.hltbMain,
      hours: game.totalHours,
      finished: game.status === 'beaten' || completedGames.has(game.id),
    })),
  );

  return {
    now,
    pace,
    hands,
    plugged: pluggedShown,
    unplugged,
    endlessPlaying,
    pile,
    door,
    order,
    orderTotal,
    finished,
    years: yearsOf(now, completions),
    footer: footerOf(input.sessions, input.unlocks, now),
    odds,
    waiting: hands.length > 0 ? null : waitingOf(input.games),
  };
};
