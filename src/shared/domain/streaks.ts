// Rachas de días jugados (estilo Steam/Duolingo). Un día cuenta si ese día
// se ABRIÓ al menos una sesión trackeada de verdad — isManual false, mismo
// criterio que el Activity heatmap: las sesiones manuales de "registrar el
// pasado" pueden llevar precisión de solo mes/año, no representan un día
// concreto jugado. Hoy ya no se crea ninguna, pero las filas viejas siguen
// ahí (ver isManual en schema.ts).

import { addDays, DAY_MS } from '../dateMath';
import { playDayOf, sessionDayMsOf } from '../playDay';
import { isMeasuredSession } from './sessionMeasure';

type StreakSession = { startedAt: Date; isManual: boolean; datePrecision?: string | null };

// Días jugados como claves de día de juego (medianoche local del día de 06:00
// a 06:00, `shared/playDay`) — la base de las dos funciones de abajo. Cuentan
// también las sesiones aún abiertas (abrir la sesión ya suma el día, no hace
// falta que termine).
export const playedDayKeys = (sessions: StreakSession[]): Set<number> => {
  const keys = new Set<number>();
  for (const session of sessions) {
    if (!isMeasuredSession(session)) continue;
    keys.add(sessionDayMsOf(session));
  }
  return keys;
};

// La racha más larga de días CONSECUTIVOS y el día en que empezó: LA regla de
// «Longest run» de Sessions, Home, Stats (A5) y el ADN (P3-H6: Stats cortaba
// la de toda la vida en cada Nochevieja y daba 366 días donde Sessions y Home
// daban 900). Sin `year`, la racha cruza los años. Con `year`, solo cuentan los
// días de ese año — una racha que cruza Nochevieja se corta en el borde: "la
// más larga de ese año" es de días de ese año, no un arrastre de otros. Ante
// un empate gana la más antigua.
export const longestRunOf = (
  dayKeys: Iterable<number>,
  year?: number,
): { days: number; start: number } | null => {
  const days = [...dayKeys]
    .filter((ms) => year === undefined || new Date(ms).getFullYear() === year)
    .sort((a, b) => a - b);

  let best: { days: number; start: number } | null = null;
  let run = 0;
  let start = 0;
  let previous: number | null = null;
  for (const day of days) {
    // Redondeo por los cambios de hora — un salto de "un día" puede ser de
    // 23h o 25h en ms y aun así ser consecutivo.
    if (previous !== null && Math.round((day - previous) / DAY_MS) === 1) run += 1;
    else {
      run = 1;
      start = day;
    }
    if (!best || run > best.days) best = { days: run, start };
    previous = day;
  }
  return best;
};

export const longestStreak = (dayKeys: Set<number>, year?: number): number =>
  longestRunOf(dayKeys, year)?.days ?? 0;

// La racha actual: días consecutivos hasta hoy. Si hoy todavía no se ha
// jugado pero ayer sí, la racha sigue VIVA (aún puede extenderse jugando
// hoy) — solo se pierde cuando pasa un día entero sin jugar. «Hoy» es el día
// de juego de ahora: a las 02:00 sigue siendo el de ayer.
export const currentStreak = (dayKeys: Set<number>, now: Date = new Date()): number => {
  const today = playDayOf(now);
  let cursor = dayKeys.has(today.getTime()) ? today : addDays(today, -1);
  if (!dayKeys.has(cursor.getTime())) return 0;

  let streak = 0;
  while (dayKeys.has(cursor.getTime())) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
};
