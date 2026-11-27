// EL RELOJ DEL EDIFICIO (pestaña Sessions y «Its lights» de la ficha). Puro.
//
// Un piso es un día, y el día va de 06:00 a 06:00 hora local: una noche que
// pasa de medianoche se queda en el piso del día en que empezó. Esta regla vale
// en todo sitio donde una sesión se coloca en un día (pisos, totales, frases,
// la semana de costumbre, las temporadas de un juego). Las horas se miden en
// reloj de pared, así que un cambio de hora no corre las luces de sitio.

/** La hora a la que empieza cada piso. */
export const DAY_EDGE_HOUR = 6;

/** 'YYYY-MM-DD' de un piso (su fecha de calendario). */
export type DayKey = string;

const pad = (n: number): string => String(n).padStart(2, '0');

/** La clave de una fecha (su día de calendario, sin regla de las 06:00). */
export const dayKeyOf = (date: Date): DayKey =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** La medianoche local de una clave. */
export const dateOfKey = (key: DayKey): Date => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y as number, (m as number) - 1, d as number);
};

/** El mismo día de calendario desplazado `days` (DST incluido). */
export const addDaysTo = (date: Date, days: number): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/** Días de calendario de `a` a `b` (b − a), sin que un cambio de hora lo tuerza. */
export const daysApart = (a: Date, b: Date): number =>
  Math.round(
    (Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) -
      Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) /
      86_400_000,
  );

/** El piso (su medianoche) de un instante: antes de las 06:00 cuenta el día anterior. */
export const floorDayOf = (ms: number): Date => {
  const at = new Date(ms);
  const day = new Date(at.getFullYear(), at.getMonth(), at.getDate());
  return at.getHours() < DAY_EDGE_HOUR ? addDaysTo(day, -1) : day;
};

export const floorKeyOf = (ms: number): DayKey => dayKeyOf(floorDayOf(ms));

/** Horas de reloj de pared desde la medianoche de `day` hasta `ms` (puede pasar de 24). */
export const wallHoursSince = (day: Date, ms: number): number => {
  const at = new Date(ms);
  return daysApart(day, at) * 24 + at.getHours() + at.getMinutes() / 60 + at.getSeconds() / 3600;
};

/** Dónde cae un instante en el ancho de su piso: 0 a las 06:00, 1 a las 06:00 siguientes. */
export const clockPosition = (ms: number, day: Date): number =>
  Math.min(1, Math.max(0, (wallHoursSince(day, ms) - DAY_EDGE_HOUR) / 24));

/** La luz de una sesión en su piso: dónde empieza y qué parte del ancho ocupa (0-1). */
export const placeOnFloor = (start: number, end: number, day: Date): { x: number; w: number } => {
  const x = clockPosition(start, day);
  return { x, w: Math.max(0, clockPosition(end, day) - x) };
};

/** La bahía (0 = 06:00-07:00 … 23 = 05:00-06:00) de una hora del reloj. */
export const bayOfHour = (hour: number): number => (hour - DAY_EDGE_HOUR + 24) % 24;

/** Las horas de la regla, cada tres desde las 06:00. */
export const SCALE_HOURS = [6, 9, 12, 15, 18, 21, 0, 3] as const;

/** 'YYYY-MM' del mes de un piso. */
export const monthKeyOf = (key: DayKey): string => key.slice(0, 7);
