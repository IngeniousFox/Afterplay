import { humanizeSpan } from '../lib/dateMath';
import { playDaysBetween } from '../../../shared/playDay';

// "Played today" / "Yesterday" / "3 weeks ago" — el último contacto con un
// juego, contado en días de JUEGO (de 06:00 a 06:00, `shared/playDay`), la misma regla
// que GameCard y Sessions: una sesión de ayer a las 20:00 es "yesterday"
// aunque no hayan pasado 24 horas. La aritmética es la de
// calendarDaysBetween (lib/dateMath), donde vive el porqué: aquí estaba
// copiada, y era la tercera copia de la misma resta de medianoches.
export const humanizeAgoDays = (date: Date): string => {
  const days = playDaysBetween(date, new Date());
  if (days <= 0) return 'Played today';
  if (days === 1) return 'Yesterday';
  return `${humanizeSpan(days)} ago`;
};
