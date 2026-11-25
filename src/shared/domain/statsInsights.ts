import type { FactsGame } from './playerFacts';

// LOS HECHOS COMPARTIDOS DE STATS (`stats:getInsights`).
//
// Un DTO de solo lectura con lo que las tarjetas de Stats necesitan de cada
// juego y de cada partida, servido por el main en UNA llamada y cacheado en el
// renderer (`useStatsInsights`). Las tarjetas lo filtran por año o dispositivo
// en el renderer: la consulta no tiene parámetros, así que una sola caché sirve
// a todas las pestañas.
//
// Frontera de privacidad: SIN notas (de juego, sesión, evento, gasto ni Plan),
// sin rutas ni ejecutables, sin carpetas de usuario. Las portadas viajan como
// URL (la misma que ya pinta la biblioteca).
//
// Fechas en milisegundos desde epoch (número, no `Date`): son miles de valores
// y así el DTO pesa menos y se compara sin conversiones. Usa `new Date(ms)` al
// pintar.
//
// Lo medido y lo registrado viajan SEPARADOS a propósito (regla de la obra):
//   · `measuredSeconds`  — sesiones medidas por la app (source `measured`) y
//                          cerradas. Las únicas que tienen reloj.
//   · `importedSeconds`  — sesiones `legacy_manual` traídas de la 1.x (fecha
//                          gruesa, año o mes).
//   · `manualHours`      — `playthroughs.manualHours`, tecleadas a mano.
// Nunca los sumes en una gráfica temporal sin decirlo.

/** Precisión de una fecha de evento; `unknown` es el papeleo del alta (sin fecha real). */
export type StatsDatePrecision = 'year' | 'month' | 'day' | 'datetime' | 'unknown';

export type StatsStateEventType = 'started' | 'completed' | 'dropped' | 'on_hold' | 'resting';

/** Un cambio de estado de una partida. */
export type StatsStateEventFact = {
  type: StatsStateEventType;
  at: number;
  precision: StatsDatePrecision;
};

/** Una partida (playthrough) con sus horas separadas por origen y sus estados. */
export type StatsPlaythroughFact = {
  id: string;
  /** Purchased, Pirate, Gift, Free to Play… (texto libre del usuario). */
  origin: string;
  /** Steam, PC, Emulated, Switch… (texto libre del usuario). */
  platform: string;
  format: 'digital' | 'physical' | null;
  /** La nota del usuario (1-5) o null. */
  rating: number | null;
  /** Segundos medidos y cerrados (source `measured`). */
  measuredSeconds: number;
  /** Lo mismo por dispositivo: `{ [deviceId]: segundos }`. */
  measuredSecondsByDevice: Record<string, number>;
  /** Sesiones medidas (abiertas incluidas). */
  measuredSessions: number;
  /** Segundos de sesiones importadas de la 1.x (`legacy_manual`). */
  importedSeconds: number;
  /** Horas tecleadas a mano (`playthroughs.manualHours`), 0 si no hay. */
  manualHours: number;
  /** Primer y último arranque de una sesión medida (ms), o null. */
  firstMeasuredAt: number | null;
  lastMeasuredAt: number | null;
  /**
   * Tiempo con mando (esquema 2, §10.9), de las sesiones medidas y cerradas
   * que lo midieron: `controllerSeconds` con actividad de mando sobre
   * `controllerMeasuredSeconds`, la duración de esas mismas sesiones (la
   * muestra). El resto de `measuredSeconds` no tiene el dato: no es teclado.
   */
  controllerSeconds: number;
  controllerMeasuredSeconds: number;
  /** Sus cambios de estado en orden cronológico (empates por creación). */
  events: StatsStateEventFact[];
};

/** Un gasto, con su fecha. */
export type StatsSpendFact = {
  amount: number;
  currency: string;
  at: number;
  precision: Exclude<StatsDatePrecision, 'unknown'>;
  type: 'purchase' | 'ingame_spend';
  /** La partida a la que se ató, si se ató a una. */
  playthroughId: string | null;
};

export type StatsSteamTag = { name: string; votes: number };
export type StatsCollection = { id: number; name: string };

/** Un juego (de la biblioteca o del Plan) con todo lo que Stats sabe de él. */
export type StatsGameFacts = {
  gameId: string;
  title: string;
  coverUrl: string | null;
  /** En el Plan (no en la biblioteca). Los juegos del Plan no tienen partidas. */
  planned: boolean;
  /** Fijado en Up next. */
  upNext: boolean;
  /**
   * De la biblioteca y pasó por el Plan: lleva sello de promoción
   * (`games.promotedAt`) o conserva su entrada del Plan con lápida (lo que
   * deja promocionar, en el 2.0 y en la importación de la 1.x cuando el juego
   * guardaba su `plan_to_play`). Un juego promocionado en la 1.x sin ese
   * evento no deja rastro y aquí sale `false`.
   */
  fromPlan: boolean;
  /** Valores efectivos (override del usuario ?? caché). Todos los géneros, no solo el primero. */
  genres: string[];
  steamTags: StatsSteamTag[];
  developer: string | null;
  publisher: string | null;
  collections: StatsCollection[];
  releaseYear: number | null;
  releaseDate: number | null;
  releaseDatePrecision: 'year' | 'month' | 'day' | null;
  hltb: { main: number | null; mainExtras: number | null; completionist: number | null };
  ratings: {
    critics: number | null;
    criticsCount: number | null;
    users: number | null;
    usersCount: number | null;
    steamPositive: number | null;
    steamNegative: number | null;
  };
  endless: boolean;
  isEmulated: boolean;
  /** El estado que enseña la biblioteca (misma regla, `deriveLibrary`). */
  currentState: StatsStateEventType | null;
  /** Las horas que enseña la biblioteca: medidas + importadas + manuales. */
  totalHours: number;
  playthroughs: StatsPlaythroughFact[];
  spend: StatsSpendFact[];
};

/**
 * La serie de desbloqueos de un juego, fundidos los orígenes de cada logro
 * (la fecha fiable más temprana, como la vitrina). Dos listas de fechas (ms),
 * cada una en orden cronológico, en vez de un objeto por logro: son miles.
 *   · `reliableAt`   — `dateReliable`: las únicas que entran en lo temporal.
 *   · `unreliableAt` — fecha de un rescate (un emulador que vuelve a sellar de
 *                      golpe lo que ya tenías): cuentan como logro, nunca como fecha.
 * `reliablePercent` / `unreliablePercent` son paralelas a las de fechas: el %
 * de jugadores que tiene ese logro (0-100, a dos decimales) o null si el
 * catálogo no lo dice (o el logro no está en el catálogo).
 * `inSession` cuenta los que se sabe en qué sesión cayeron (solo los de 2026).
 * `catalogTotal` es el tamaño de sus catálogos vivos (Steam + RA, como los
 * desbloqueos, que también suman las dos fuentes), o null sin catálogo.
 * `bySource` es lo mismo SIN sumar fuentes: por cada origen con desbloqueos,
 * cuántos de ellos están en el catálogo de ESE origen y su tamaño (null sin
 * catálogo vivo). Es lo único que permite decir «los tienes todos»: sumando
 * fuentes, un juego con Steam y RetroAchievements puede pasar del total con
 * desbloqueos que su catálogo ya no lista.
 */
export type StatsAchievementSeries = {
  gameId: string;
  reliableAt: number[];
  unreliableAt: number[];
  reliablePercent: (number | null)[];
  unreliablePercent: (number | null)[];
  inSession: number;
  catalogTotal: number | null;
  bySource: StatsAchievementSource[];
};

/** Los desbloqueos de UN origen de logros de un juego contra su propio catálogo. */
export type StatsAchievementSource = {
  /** `steam`, `ra`… (el origen de `achievement_catalogs`). */
  source: string;
  /** Desbloqueos de ese origen que su catálogo lista (todos, sin catálogo desplegado). */
  unlocked: number;
  /** Tamaño de su catálogo vivo, o null si no hay. */
  total: number | null;
};

/**
 * Un candidato a «hazaña del año» (E3): de cada año local, los
 * `STATS_FEATS_PER_YEAR` desbloqueos con fecha fiable y menor % de jugadores
 * (empates, el más temprano), en vez del nombre y la rareza de los miles de
 * logros. `achievementId` es la clave de la ficha (`<gameId>:<source>:<apiName>`).
 */
export type StatsFeatCandidate = {
  year: number;
  achievementId: string;
  gameId: string;
  name: string;
  globalPercent: number;
  at: number;
};

export const STATS_FEATS_PER_YEAR = 3;

/**
 * Un emulador con sus sesiones medidas y cerradas (source `measured`),
 * agrupadas por año local de inicio y dispositivo, y los juegos a los que se
 * asignaron. Las sesiones sin asignar a un juego cuentan aquí (son horas del
 * emulador) aunque no sumen a ningún juego.
 */
export type StatsEmulatorFact = {
  id: string;
  name: string;
  usage: { year: number; deviceId: string; sessions: number; seconds: number }[];
  gameIds: string[];
};

/** Un dispositivo con lo que ha medido. */
export type StatsDeviceFact = {
  id: string;
  name: string;
  /** desktop | web | legacy. El `legacy` agrupa lo importado de la 1.x. */
  kind: string;
  isThisDevice: boolean;
  measuredSessions: number;
  measuredSeconds: number;
};

export type StatsInsights = {
  generatedAt: number;
  games: StatsGameFacts[];
  achievements: StatsAchievementSeries[];
  /** Candidatos de E3, por año y rareza. */
  feats: StatsFeatCandidate[];
  devices: StatsDeviceFact[];
  emulators: StatsEmulatorFact[];
};

export const EMPTY_STATS_INSIGHTS: StatsInsights = {
  generatedAt: 0,
  games: [],
  achievements: [],
  feats: [],
  devices: [],
  emulators: [],
};

// ── Lecturas comunes del DTO ───────────────────────────────────────────

/** Horas de una partida: medidas + importadas + manuales. */
export const playthroughHoursOf = (playthrough: StatsPlaythroughFact): number =>
  (playthrough.measuredSeconds + playthrough.importedSeconds) / 3600 + playthrough.manualHours;

/** Horas medidas (con reloj) de una partida. */
export const measuredHoursOf = (playthrough: StatsPlaythroughFact): number =>
  playthrough.measuredSeconds / 3600;

/** Horas registradas sin reloj (importadas + manuales) de una partida. */
export const loggedHoursOf = (playthrough: StatsPlaythroughFact): number =>
  playthrough.importedSeconds / 3600 + playthrough.manualHours;

/** El último evento con fecha real (no `unknown`) de una partida, o null. */
export const lastDatedEventOf = (playthrough: StatsPlaythroughFact): StatsStateEventFact | null => {
  for (let index = playthrough.events.length - 1; index >= 0; index -= 1) {
    if (playthrough.events[index].precision !== 'unknown') return playthrough.events[index];
  }
  return null;
};

/** ¿Tiene la partida un evento de `type` con fecha de día o mejor? */
export const dayPreciseEventOf = (
  playthrough: StatsPlaythroughFact,
  type: StatsStateEventType,
): StatsStateEventFact | null =>
  playthrough.events.find(
    (event) => event.type === type && (event.precision === 'day' || event.precision === 'datetime'),
  ) ?? null;

/** Los juegos de la biblioteca (sin los del Plan). */
export const libraryGamesOf = (insights: StatsInsights): StatsGameFacts[] =>
  insights.games.filter((game) => !game.planned);

/**
 * Un juego del DTO en la forma de `shared/domain/playerFacts`, para calcular
 * los mismos hechos que Player DNA (tasas, géneros, abandonos, ritmo HLTB).
 */
export const toFactsGame = (game: StatsGameFacts): FactsGame => ({
  id: game.gameId,
  title: game.title,
  genres: game.genres.length > 0 ? game.genres : null,
  releaseYear: game.releaseYear,
  totalHours: game.totalHours,
  hltbMain: game.hltb.main,
  currentState: game.currentState,
  manualIterations: game.playthroughs
    .filter((playthrough) => playthrough.manualHours > 0)
    .map((playthrough) => ({ iterationId: playthrough.id, hours: playthrough.manualHours })),
});

/** Los dispositivos que cuentan para el filtro Device: no `legacy` y con sesiones. */
export const filterableDevicesOf = (insights: StatsInsights): StatsDeviceFact[] =>
  insights.devices.filter((device) => device.kind !== 'legacy' && device.measuredSessions > 0);
