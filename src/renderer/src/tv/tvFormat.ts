import { humanizeSpan } from '../lib/dateMath';
import { pluralize } from '../../../shared/format';
import { playDaysBetween } from '../../../shared/playDay';

// "Played today" / "Yesterday" / "3 weeks ago" — el último contacto con un
// juego, contado en días de JUEGO (de 06:00 a 06:00, `shared/playDay`), la misma regla
// que GameCard y Sessions: una sesión de ayer a las 20:00 es "yesterday"
// aunque no hayan pasado 24 horas. La aritmética es la de
// calendarDaysBetween (lib/dateMath), donde vive el porqué: aquí estaba
// copiada, y era la tercera copia de la misma resta de medianoches.
//
// `now` lo pone quien pinta, con un reloj que avanza (useNow): leído aquí
// dentro con `new Date()`, la ficha seguía diciendo «Played today» pasadas
// las 06:00 hasta salir y volver (TV-H15).
export const humanizeAgoDays = (date: Date, now: Date | number): string => {
  const days = playDaysBetween(date, now);
  if (days <= 0) return 'Played today';
  if (days === 1) return 'Yesterday';
  return `${humanizeSpan(days)} ago`;
};

// «1 day played» / «12 days played» en el mapa de actividad (TV-H4).
export const daysPlayedLabel = (days: number): string => `${pluralize(days, 'day')} played`;
