import { formatMoney } from './format';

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
};

/** Lo que el renderer lee para pintar la sección. */
export type PlayerDnaState = {
  profile: PlayerDnaProfile | null;
  generatedAt: Date | null;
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
export const formatPlayerDnaValue = (unit: PlayerDnaUnit, value: number): string => {
  switch (unit) {
    case 'hours':
      return value < 10 ? `${Math.round(value * 10) / 10}h` : `${COUNT_FORMAT.format(value)}h`;
    case 'minutes':
      return `${Math.round(value)} min`;
    case 'percent':
      return `${Math.round(value)}%`;
    case 'count':
      return COUNT_FORMAT.format(value);
    case 'days':
      return `${Math.round(value)} ${Math.round(value) === 1 ? 'day' : 'days'}`;
    case 'money':
      return formatMoney(value);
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
