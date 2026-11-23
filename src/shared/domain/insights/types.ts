// Tipos de ENTRADA de los cálculos de Stats (capítulos A, B y C).
//
// Son interfaces planas y mínimas, independientes del DTO de `stats:getInsights`:
// un adaptador (fuera de esta carpeta) las rellena desde el DTO real. Así cada
// cálculo se prueba con datos sintéticos sin abrir la base de datos.
//
// Convenciones que el adaptador debe respetar:
// - TODAS las fechas son milisegundos desde epoch (`Ms`), instantes UTC. Los
//   cálculos agrupan por día, hora, semana y mes en HORA LOCAL del proceso, como
//   el resto de la app. Una fecha «de día» llega como la medianoche local de ese
//   día; una «de mes», como la medianoche local del día 1.
// - Las horas son horas decimales (1.5 = 1 h 30 min); los segundos, segundos.
// - Los importes son de una sola moneda (la de la biblioteca). No se convierte.
// - Ningún campo es opcional salvo los marcados con `?`: un dato que falta es
//   `null` o una lista vacía, nunca `undefined`.

/** Milisegundos desde epoch (UTC). */
export type Ms = number;

/** Tipos de evento de estado reales. `plan_to_play` no es un estado y no llega aquí. */
export type InsightEventType = 'started' | 'completed' | 'dropped' | 'on_hold' | 'resting';

/**
 * Precisión de la fecha de un evento. `unknown` («no consta cuándo») y `year`
 * nunca entran en una duración (ver `common.ts`).
 */
export type InsightPrecision = 'datetime' | 'day' | 'month' | 'year' | 'unknown';

export interface InsightStateEvent {
  type: InsightEventType;
  at: Ms;
  precision: InsightPrecision;
}

/** Una compra (`spend_events` de tipo `purchase`). Los gastos dentro del juego no llegan aquí. */
export interface InsightSpend {
  amount: number;
  at: Ms;
}

export interface InsightTag {
  name: string;
  votes: number;
}

/**
 * Una partida (playthrough) con los metadatos de su juego pegados. Un juego con
 * dos partidas aparece dos veces, con el mismo `gameId` y metadatos.
 */
export interface InsightPlaythrough {
  playthroughId: string;
  gameId: string;
  title: string;
  /** Géneros de IGDB (con el override aplicado), todos, no solo el primero. */
  genres: string[];
  /** Etiquetas de Steam con sus votos. Vacía si el juego no tiene. */
  steamTags: InsightTag[];
  /** Duraciones de HowLongToBeat en horas, o `null`. */
  hltbMain: number | null;
  hltbMainExtras: number | null;
  hltbCompletionist: number | null;
  /** Nota de la crítica (IGDB, 0-100). */
  ratingCritics: number | null;
  /** Nota del público (IGDB, 0-100). */
  ratingUsers: number | null;
  steamPositive: number | null;
  steamNegative: number | null;
  releaseDate: Ms | null;
  igdbCollections: string[];
  /** Desarrolladora (con el override aplicado), o `null`. */
  developer: string | null;
  /** `playthroughs.origin`: Purchased, Pirate, Gift, Free to Play… */
  origin: string | null;
  playedPlatform: string | null;
  /** Tu nota (1-5), o `null`. Casi nunca existe. */
  rating: number | null;
  /** Horas TOTALES de la partida: medidas + manuales. */
  hours: number;
  /** La parte de `hours` que viene de sesiones medidas. */
  measuredHours: number;
  /** `games.endless`: el juego no se acaba (va aparte en tasas de terminados). */
  endless: boolean;
  /** Eventos de estado de ESTA partida, en orden cronológico (se reordenan por `at` de forma estable). */
  events: InsightStateEvent[];
  /** Compras atribuidas a esta partida. */
  spend: InsightSpend[];
}

/**
 * Una sesión MEDIDA y cerrada. Las sesiones manuales de la 1.x (`legacy_manual`)
 * no son `InsightSession`: el adaptador no las pasa. `manual: true` se descarta
 * por si acaso.
 */
export interface InsightSession {
  sessionId: string;
  gameId: string;
  startedAt: Ms;
  durationSec: number;
  deviceId: string | null;
  manual?: boolean;
}

/** Un logro desbloqueado. Solo cuentan los de fecha fiable (`dateReliable`). */
export interface InsightUnlock {
  gameId: string;
  unlockedAt: Ms;
  dateReliable: boolean;
}

/** Una entrada del Plan, incluidas las lápidas (las promocionadas o borradas). */
export interface InsightPlanEntry {
  gameId: string;
  plannedAt: Ms;
  /** Cuándo se fijó en Up next, o `null`. */
  pinnedAt: Ms | null;
  /** Cuándo pasó a la biblioteca (`games.promotedAt`), o `null`. */
  promotedAt: Ms | null;
}

/** Un juego de la biblioteca, jugado o no. Sirve de referencia para el lift (B1) y las sagas (B4). */
export interface InsightLibraryGame {
  gameId: string;
  title: string;
  genres: string[];
  steamTags: InsightTag[];
  igdbCollections: string[];
  /** Tiene al menos una compra. */
  purchased: boolean;
}

/** Una entrega anunciada de una saga (`radar_games`), para B4. */
export interface InsightUpcoming {
  collection: string;
  title: string;
  releaseDate: Ms | null;
}
