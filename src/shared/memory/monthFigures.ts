// LAS CIFRAS DE UN MES, UNA SOLA VEZ (TV-H3, TV-H15).
//
// El modo TV contaba el mes a su manera en dos sitios: el «December so far»
// de Home sumaba solo las sesiones medidas, y la página del mes del Journey
// sumaba las horas de cada playthrough y contaba carátulas («24 games» con
// Marsh cinco veces). El Journey de escritorio ya tiene los hechos del mes
// (`JourneyMonth`, buildJourneyTimeline): horas con lo escrito a mano,
// horas medidas, sesiones y juegos con su tiempo. De ahí salen estas cifras,
// las mismas en las dos pantallas, y lo que llevan dentro se dice.

import { formatHours } from '../format';
import { playMonthKeyOf } from '../playDay';
import type { JourneyMonth } from './journeyMonths';

type MonthFacts = Pick<
  JourneyMonth,
  'year' | 'month' | 'hours' | 'measuredHours' | 'sessions' | 'games'
> &
  Partial<Pick<JourneyMonth, 'pendingHours'>>;

export type MonthFigures = {
  year: number;
  month: number; // 0-11
  /** Todo lo jugado en el mes: lo medido y lo escrito a mano. */
  hours: number;
  measuredHours: number;
  handLoggedHours: number;
  /** La parte de `hours` de emulador aún sin juego (P3-H4): se dice. */
  pendingHours: number;
  /** Sesiones medidas. */
  sessions: number;
  /** Juegos distintos con tiempo en el mes. */
  games: number;
};

// Por debajo de un minuto la diferencia entre horas y horas medidas es ruido
// de coma flotante (nadie escribe a mano segundos), y se leería «under 1m».
const HAND_LOGGED_FLOOR_HOURS = 60 / 3600;

export const monthFigures = (facts: MonthFacts): MonthFigures => {
  const handLogged = facts.hours - facts.measuredHours;
  return {
    year: facts.year,
    month: facts.month,
    hours: facts.hours,
    measuredHours: facts.measuredHours,
    handLoggedHours: handLogged >= HAND_LOGGED_FLOOR_HOURS ? handLogged : 0,
    pendingHours: facts.pendingHours ?? 0,
    sessions: facts.sessions,
    games: new Set(facts.games.filter((game) => game.hours > 0).map((game) => game.gameId)).size,
  };
};

/** Las cifras de un mes de calendario de juego (month de 0 a 11), o null si no hay hechos. */
export const findMonthFigures = (
  months: readonly MonthFacts[],
  year: number,
  month: number,
): MonthFigures | null => {
  const facts = months.find((entry) => entry.year === year && entry.month === month);
  return facts ? monthFigures(facts) : null;
};

/**
 * Las cifras del mes de juego en curso (de 06:00 a 06:00, `shared/playDay`):
 * el 1 de enero a las 05:59 todavía es diciembre; a las 06:00, enero.
 */
export const currentMonthFigures = (
  months: readonly MonthFacts[],
  now: Date | number,
): MonthFigures | null => {
  const key = playMonthKeyOf(now);
  return findMonthFigures(months, Math.floor(key / 12), key % 12);
};

/**
 * Lo que van dentro de las horas del mes sin ser de una sesión de un juego:
 * «incl. 3h logged by hand», «incl. 45m not linked to a game yet» o las dos
 * («incl. 3h logged by hand and 45m not linked to a game yet»); si nada, null.
 */
export const handLoggedNote = (figures: MonthFigures): string | null => {
  const parts: string[] = [];
  if (figures.handLoggedHours > 0)
    parts.push(`${formatHours(figures.handLoggedHours)} logged by hand`);
  if (figures.pendingHours * 3600 >= 1) {
    parts.push(`${formatHours(figures.pendingHours)} not linked to a game yet`);
  }
  return parts.length > 0 ? `incl. ${parts.join(' and ')}` : null;
};
