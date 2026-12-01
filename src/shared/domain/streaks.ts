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

// La racha más larga de días CONSECUTIVOS. Con `year`, solo cuentan los días
// de ese año — una racha que cruza Nochevieja se corta en el borde: "la más
// larga de ese año" es de días de ese año, no un arrastre de otros.
export const longestStreak = (dayKeys: Set<number>, year?: number): number => {
  const days = [...dayKeys]
    .filter((ms) => year === undefined || new Date(ms).getFullYear() === year)
    .sort((a, b) => a - b);

  let best = 0;
  let run = 0;
  let previous: number | null = null;
  for (const day of days) {
    // Redondeo por los cambios de hora — un salto de "un día" puede ser de
    // 23h o 25h en ms y aun así ser consecutivo.
    run = previous !== null && Math.round((day - previous) / DAY_MS) === 1 ? run + 1 : 1;
    if (run > best) best = run;
    previous = day;
  }
  return best;
};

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
