import { formatHours, formatMoney, formatMoneyIn } from './format';

// «TU ADN DE JUGADOR»: un perfil escrito por la IA a partir de un resumen
// AGREGADO del historial (src/main/playerDna). Aquí viven los tipos que cruzan
// el IPC y el formato de las cifras, que comparten el main (el texto que lee
// el modelo) y el renderer (el Ticker de cada rasgo): las dos caras tienen que
// escribir el mismo número.
//
// La regla de fidelidad: el modelo NUNCA escribe una cifra propia. Cada rasgo
// cita un `factId` del resumen enviado y la cifra que se pinta es la del
// hecho, no la que el modelo haya querido poner.

/** Cómo se lee y se formatea el valor de un hecho. */
export type PlayerDnaUnit =
  'hours' | 'minutes' | 'percent' | 'count' | 'days' | 'money' | 'ratio' | 'clock' | 'year';

/** Un dato del resumen: lo que el modelo puede citar y lo que el rasgo enseña. */
export type PlayerDnaFact = {
  /** Identificador estable dentro de un resumen (`genre.rpg.hours`). */
  id: string;
  /** Lo que significa la cifra, como pie de la cifra ("of your hours go to RPG"). */
  label: string;
  value: number;
  unit: PlayerDnaUnit;
  /** For `money`: the currency of `value` (P2-H5). Absent in older readings: EUR. */
  currency?: string;
};

/** Los iconos que el modelo puede elegir; el renderer los traduce a lucide. */
export const PLAYER_DNA_ICONS = [
  'clock',
  'moon',
  'sun',
  'calendar',
  'flame',
  'trophy',
  'skull',
  'hourglass',
  'gamepad',
  'coins',
  'sparkles',
  'compass',
  'repeat',
  'zap',
  'target',
  'history',
] as const;

export type PlayerDnaIcon = (typeof PLAYER_DNA_ICONS)[number];

export type PlayerDnaTrait = {
  title: string;
  body: string;
  icon: PlayerDnaIcon;
  fact: PlayerDnaFact;
};

// ── La ficha de personaje (versión 2 del prompt) ─────────────────────────
//
// Todo lo de abajo es DETERMINISTA (sale del resumen, en el main, sin IA)
// salvo los textos marcados como «IA». La IA nunca pone una cifra: los
// números que se pintan salen de aquí o del hecho citado.

/** Los seis atributos de la ficha, en el orden del hexágono. */
export const PLAYER_DNA_ATTRIBUTES = [
  'focus',
  'finisher',
  'night_owl',
  'explorer',
  'patience',
  'loyalty',
] as const;

export type PlayerDnaAttributeId = (typeof PLAYER_DNA_ATTRIBUTES)[number];

export const PLAYER_DNA_ATTRIBUTE_NAMES: Record<PlayerDnaAttributeId, string> = {
  focus: 'Focus',
  finisher: 'Finisher',
  night_owl: 'Night owl',
  explorer: 'Explorer',
  patience: 'Patience',
  loyalty: 'Loyalty',
};

export type PlayerDnaAttribute = {
  id: PlayerDnaAttributeId;
  /** 0-100, entero; null si no hay base para calcularlo. */
  score: number | null;
  /** El hecho del que sale: la cifra real que se enseña al lado (null sin base). */
  fact: PlayerDnaFact | null;
  /** IA: una línea de «flavor text»; vacía si no la hubo o no cuadraba. */
  flavor: string;
};

/** El nivel: una curva logarítmica de las horas totales (ver attributes.ts). */
export type PlayerDnaLevel = {
  level: number;
  totalHours: number;
  /** Horas en las que empezó este nivel y en las que empieza el siguiente. */
  levelStartHours: number;
  nextLevelHours: number;
};

/** Un juego firma (top 3 por horas). La cifra es la del hecho `top.N`. */
export type PlayerDnaSignatureGame = {
  gameId: string;
  title: string;
  coverUrl: string | null;
  fact: PlayerDnaFact;
  /** IA: por qué te define. Vacío si no lo hubo o no cuadraba. */
  caption: string;
};

/** Némesis o género alma gemela: el sujeto es determinista, el texto de la IA. */
export type PlayerDnaRival = {
  kind: 'genre' | 'game';
  name: string;
  /** Portada, si es un juego. */
  coverUrl: string | null;
  fact: PlayerDnaFact;
  /** Una segunda cifra de apoyo (tasa de abandono, de terminados…). */
  secondary: PlayerDnaFact | null;
  /** IA: un título corto ("Shooters, the one that got away"). */
  title: string;
  /** IA: una o dos frases. */
  text: string;
};

/** La siguiente misión: un juego del Plan que eligió la IA, validado contra la lista. */
export type PlayerDnaNextQuest = {
  gameId: string;
  title: string;
  coverUrl: string | null;
  genres: string[];
  hltbMain: number | null;
  /** IA: por qué encaja con tu ADN. */
  text: string;
};

/** Datos de detalle para las mini visualizaciones de cada rasgo (deterministas). */
export type PlayerDnaDetails = {
  /** Horas medidas por hora de inicio (0-23). Vacío si no hay base. */
  byHour: number[];
  /** Horas medidas por día de la semana, lunes = 0. Vacío si no hay base. */
  byWeekday: number[];
  /** Sesiones por duración: <30 min, 30-60, 1-2 h, 2-3 h, 3 h+. */
  sessionBuckets: number[];
  /** Tasas de la biblioteca entera (la media con la que se comparan las de género). */
  libraryFinishRate: number | null;
  libraryDropRate: number | null;
  /** Los géneros principales por horas, con sus tasas. */
  genres: {
    slug: string;
    name: string;
    hours: number;
    share: number;
    games: number;
    finishRate: number | null;
    dropRate: number | null;
  }[];
  /** Cuota de horas de cada juego del top 10 (para el foco). */
  topShares: number[];
  /** La racha más larga, en días. */
  longestStreak: number | null;
};

export type PlayerDnaSheetData = {
  attributes: PlayerDnaAttribute[];
  level: PlayerDnaLevel;
  details: PlayerDnaDetails;
  signatureGames: PlayerDnaSignatureGame[];
  nemesis: PlayerDnaRival | null;
  soulmate: PlayerDnaRival | null;
  nextQuest: PlayerDnaNextQuest | null;
};

export type PlayerDnaProfile = {
  /** El arquetipo con nombre propio ("The Midnight Completionist"). */
  archetype: string;
  /** Una línea que lo explica. */
  tagline: string;
  /** De 3 a 6 rasgos que sobrevivieron a la validación (se piden 4-6). */
  traits: PlayerDnaTrait[];
  closingLine: string;
  /** El «dato que no sabías»; null si el que propuso el modelo no cuadraba. */
  didYouKnow: { text: string; fact: PlayerDnaFact } | null;
  /**
   * La ficha de personaje (prompt v2+). Ausente en perfiles escritos con el
   * prompt v1: la UI pinta entonces solo los rasgos, y el perfil sale como
   * desactualizado.
   */
  sheet?: PlayerDnaSheetData;
};

/** La lectura anterior, para «since last reading». */
export type PlayerDnaPreviousReading = {
  generatedAt: Date;
  archetype: string;
  /** Null si la lectura anterior era del prompt v1 (sin atributos). */
  attributes: { id: PlayerDnaAttributeId; score: number | null }[] | null;
  level: number | null;
};

/** Lo que el renderer lee para pintar la sección. */
export type PlayerDnaState = {
  profile: PlayerDnaProfile | null;
  generatedAt: Date | null;
  /** La lectura anterior a la actual, si se regeneró alguna vez. */
  previous: PlayerDnaPreviousReading | null;
  /** El historial cambió bastante desde que se escribió (o cambió el prompt). */
  stale: boolean;
  /** Por qué está desactualizado, en una frase corta para la UI. */
  staleReason: string | null;
  /** Hay historial suficiente para escribir un perfil con sentido. */
  enoughData: boolean;
  /** Hay una generación en marcha en el main. */
  running: boolean;
  /** El último intento falló (se limpia con el siguiente intento). */
  lastError: string | null;
};

const WEEKDAY_NAMES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

/** Lunes = 0, como `secondsByWeekdayOf`. */
export const weekdayName = (index: number): string => WEEKDAY_NAMES[index] ?? 'Unknown';

const COUNT_FORMAT = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

/**
 * La cifra de un hecho como se escribe (y como la lee el modelo). Acepta
 * valores intermedios: el Ticker la llama mientras cuenta.
 */
export const formatPlayerDnaValue = (
  unit: PlayerDnaUnit,
  value: number,
  /** For `money`, the currency of the amount (P2-H5); EUR without it. */
  currency?: string,
): string => {
  switch (unit) {
    // STA-H4: la duración de la casa («7h 10m», «26h», «under 1m»), la de Overview.
    case 'hours':
      return formatHours(value);
    case 'minutes':
      return `${Math.round(value)} min`;
    case 'percent':
      return `${Math.round(value)}%`;
    case 'count':
      return COUNT_FORMAT.format(value);
    case 'days':
      return `${Math.round(value)} ${Math.round(value) === 1 ? 'day' : 'days'}`;
    case 'money':
      return currency ? formatMoneyIn(value, currency) : formatMoney(value);
    case 'ratio':
      return `${(Math.round(value * 10) / 10).toFixed(1)}×`;
    case 'clock':
      return `${String(Math.round(value) % 24).padStart(2, '0')}:00`;
    case 'year':
      return String(Math.round(value));
  }
};

/** Las unidades que tiene sentido contar con un Ticker (un año o una hora no). */
export const isCountableUnit = (unit: PlayerDnaUnit): boolean =>
  unit !== 'clock' && unit !== 'year';
