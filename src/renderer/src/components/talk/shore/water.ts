import type { NotebookCall, NotebookView } from '../../../../../shared/companion';
import { daysBetween } from '../desk';
import { longDay } from '../words';

// SUS PRONÓSTICOS (Talk «la orilla»).
// Un pronóstico es la caja del juego con una luz dentro: un farolillo. Abierto,
// sigue en el agua; si acertó, llegó a la ciudad; si falló, se apagó. Los que no
// cuentan (un año sin jugarse) quedan fuera. En Talk se dicen en una línea y en
// la tarjeta de la respuesta; donde se ven todos es en el agua del cuaderno.
// Puro: se prueba solo.

export type LanternState = 'open' | 'home' | 'out';

/** El estado de un pronóstico (null: fuera de la cuenta). */
export const lanternStateOf = (call: NotebookCall): LanternState | null =>
  call.resolution === 'right'
    ? 'home'
    : call.resolution === 'wrong'
      ? 'out'
      : call.notPlayedSince
        ? null
        : 'open';

/**
 * «Its calls: 3 on the water, 2 reached the city, 1 went out»: sin las partes
 * a cero; sin ninguno, null.
 */
export function callsLine(
  counts: Pick<NotebookView['counts'], 'open' | 'right' | 'wrong'>,
): string | null {
  const parts = [
    counts.open > 0 ? `${counts.open} on the water` : null,
    counts.right > 0 ? `${counts.right} reached the city` : null,
    counts.wrong > 0 ? `${counts.wrong} went out` : null,
  ].filter((part): part is string => part !== null);
  return parts.length === 0 ? null : `Its calls: ${parts.join(', ')}`;
}

/** Cuándo se puso en el agua, para ir detrás de «since»: tonight, yesterday o la fecha. */
const since = (date: Date, now: Date): string => {
  const days = daysBetween(date, now);
  if (days <= 0) return 'tonight';
  if (days === 1) return 'yesterday';
  return longDay(date, now);
};

/** La línea de estado de un farolillo (la tarjeta en el hilo). */
export function lanternStateLine(call: NotebookCall, now: Date): string {
  const why = call.resolutionText ? ` ${call.resolutionText}` : '';
  if (call.resolution === 'right') return `Reached the city.${why}`;
  if (call.resolution === 'wrong') return `Went out.${why}`;
  if (call.notPlayedSince)
    return `Not played since ${longDay(call.madeAt, now)}, so it is left out.`;
  if (call.stance === 'unsure') {
    return `On the water since ${since(call.madeAt, now)}. Left open on purpose.`;
  }
  return `On the water since ${since(call.madeAt, now)}. It reaches the city if it was right.`;
}
