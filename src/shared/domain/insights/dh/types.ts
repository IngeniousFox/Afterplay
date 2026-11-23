// ENTRADAS de los cálculos de Stats de los capítulos D (dinero), E (logros),
// F (biblioteca en el tiempo), G (varios PCs) y H (tú frente a ti mismo).
//
// Son interfaces PLANAS y mínimas a propósito: no dependen del DTO de
// `stats:getInsights` ni de las filas de drizzle. Un adaptador las rellena
// desde el DTO real; aquí solo viven las reglas. Todo lo que es fecha llega
// como `Date` (instante) y, cuando importa, con su precisión, porque una
// fecha tecleada «en 2019» no puede medir una duración en días.
//
// Reglas comunes (stats-plan.md, «Honestidad de datos»):
// - Lo MEDIDO (sesiones del vigilante) nunca se suma con lo RECONSTRUIDO
//   (estados, compras, logros) sin decirlo: cada salida lleva su `basis`.
// - Las fechas `unknown` y `year` quedan fuera de cualquier duración.
// - Los juegos `endless` van aparte en tasas de terminados y abandonos.
// - Las horas manuales quedan fuera de todo lo horario y lo diario.

// Precisión de una fecha. `unknown` solo existe en los eventos de estado
// («no consta cuándo pasó»): su instante es el del alta, no el del hecho.
export type DhDatePrecision = 'datetime' | 'day' | 'month' | 'year' | 'unknown';

// Tipos de evento de estado. `plan_to_play` es historial de intención de la
// 1.x, nunca un estado: se ignora en todos los cálculos de estado.
export type DhStateType =
  'started' | 'completed' | 'dropped' | 'on_hold' | 'resting' | 'plan_to_play';

export interface DhStateEvent {
  type: DhStateType;
  occurredAt: Date;
  precision: DhDatePrecision;
}

// Una PARTIDA (playthrough). Un juego puede tener varias.
export interface DhPlaythrough {
  id: string;
  gameId: string;
  title: string;
  // Horas de sesiones medidas de esta partida (vigilante, Play o cronómetro).
  measuredHours: number;
  // Horas tecleadas a mano (`playthroughs.manualHours`), fuera del tracking.
  manualHours: number;
  // Año al que se atribuyen las horas manuales (el ancla que ya resuelve
  // library.ts), o null si no se sabe. Solo lo usan los totales por año.
  manualYear?: number | null;
  events: readonly DhStateEvent[];
  // 'Purchased' | 'Pirate' | 'Gift' | 'Free to Play' | … tal cual.
  origin: string | null;
  // `playedPlatform` tal cual ('Steam', 'PC', 'Emulated', 'Switch'…).
  platform: string | null;
  endless: boolean;
  isEmulated: boolean;
  // Metadatos opcionales del juego, copiados por el adaptador.
  genres?: readonly string[];
  hltbMainHours?: number | null;
  releaseYear?: number | null;
}

export type DhSpendType = 'purchase' | 'ingame_spend';

export interface DhPurchase {
  id: string;
  gameId: string;
  amount: number;
  occurredAt: Date;
  type: DhSpendType;
  // Precisión de la fecha; por defecto 'day' (lo que guarda la app).
  precision?: Exclude<DhDatePrecision, 'unknown'>;
}

export interface DhAchievement {
  id: string;
  gameId: string;
  gameTitle: string;
  name: string;
  unlockedAt: Date;
  // false si la fecha es la de la importación y no la del desbloqueo.
  dateReliable: boolean;
  // % de jugadores que lo tienen (Steam/RA), en escala 0-100 como en el
  // catálogo; null si no se conoce.
  globalPercent: number | null;
  // Sesión medida en la que cayó, si se sabe (solo los de 2026).
  sessionId?: string | null;
  playthroughId?: string | null;
}

// Tamaño del catálogo de logros de un juego (para el % del catálogo).
export interface DhAchievementCatalog {
  gameId: string;
  total: number;
}

export type DhDeviceKind = 'desktop' | 'web' | 'legacy';

export interface DhSession {
  id: string;
  gameId: string;
  gameTitle: string;
  playthroughId?: string | null;
  startedAt: Date;
  // null mientras la sesión sigue abierta: existe, pero aún no aporta tiempo.
  durationSec: number | null;
  deviceId: string;
  deviceName: string;
  deviceKind: DhDeviceKind;
  // true = `source: 'measured'`; false = `legacy_manual` (importada de la 1.x
  // con fecha gruesa), que nunca entra en lo horario ni en lo diario.
  measured: boolean;
}

export interface DhInstall {
  gameId: string;
  title: string;
  deviceId: string;
  deviceName: string;
  // null si no se ha podido medir.
  bytes: number | null;
  // Última vez que se jugó a ese juego (cualquier PC), si se sabe.
  lastPlayedAt?: Date | null;
}

export interface DhPlanEntry {
  gameId: string;
  title: string;
  hltbMainHours: number | null;
  // true = está en Up next (`pinnedAt` no nulo).
  pinned: boolean;
  // Orden del Plan (menor = antes). Los fijados se ordenan entre sí con él.
  sortKey?: number;
  genres?: readonly string[];
}

// Opciones comunes a casi todos los cálculos.
export interface DhOptions {
  // Zona IANA del que mira. Sin ella se usa el reloj del proceso (correcto en
  // el escritorio). Decide a qué día, mes, año y hora pertenece cada instante.
  timeZone?: string | null;
  // «Ahora»: se inyecta para que los cálculos sean deterministas.
  now?: Date;
  // Moneda para las frases; por defecto EUR.
  currency?: string;
}
