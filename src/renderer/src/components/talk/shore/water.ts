import type { NotebookCall, NotebookView } from '../../../../../shared/companion';
import { daysBetween } from '../desk';
import { longDay } from '../words';

// SUS PRONÓSTICOS COMO FAROLILLOS EN EL AGUA (Talk «la orilla»).
// Un pronóstico es la caja del juego con una luz dentro. Si acertó, llega a la
// ciudad (bajo el edificio de ese juego, o en una fila lejana si no lo tiene);
// si falló, se apaga, oscuro e inclinado cerca de esta orilla; los abiertos
// flotan en medio, el más nuevo más cerca de aquí. Los que no cuentan (un año
// sin jugarse) no están en el agua del panorama. Puro: se prueba solo.

export type LanternState = 'open' | 'home' | 'out';

export type PlacedLantern = {
  call: NotebookCall;
  state: LanternState;
  /** % del ancho del panorama. */
  x: number;
  /** % del alto del agua (0, el horizonte; 100, esta orilla). */
  y: number;
  /** Desfase del vaivén, para que no se mezan a la vez (s, negativo). */
  delay: number;
};

/** El estado de un pronóstico en el agua (null: fuera de la cuenta, no sale). */
export const lanternStateOf = (call: NotebookCall): LanternState | null =>
  call.resolution === 'right'
    ? 'home'
    : call.resolution === 'wrong'
      ? 'out'
      : call.notPlayedSince
        ? null
        : 'open';

const clamp = (min: number, value: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/**
 * Dónde flota cada farolillo. `buildingX` da el centro (en % del ancho) del
 * edificio de un juego, o null si no tiene (o la ciudad aún no ha llegado).
 */
export function placeLanterns(
  calls: readonly NotebookCall[],
  buildingX: (gameId: string) => number | null,
): PlacedLantern[] {
  const byState = (state: LanternState): NotebookCall[] =>
    calls
      .filter((call) => lanternStateOf(call) === state)
      // Del más nuevo al más viejo.
      .sort((a, b) => b.madeAt.getTime() - a.madeAt.getTime());
  const out: PlacedLantern[] = [];
  // Abiertos: en medio; el más nuevo, el más cercano y a la derecha.
  const open = byState('open');
  open.forEach((call, index) => {
    const share = open.length === 1 ? 0 : index / (open.length - 1);
    out.push({
      call,
      state: 'open',
      x: open.length === 1 ? 62 : 66 - share * 30,
      y: [72, 50, 62, 44, 58, 48][index % 6] as number,
      delay: -index * 1.3,
    });
  });
  // Acertados: al otro lado, bajo su edificio; sin edificio, en una fila lejana.
  let far = 0;
  byState('home').forEach((call, index) => {
    const at = call.gameId ? buildingX(call.gameId) : null;
    out.push({
      call,
      state: 'home',
      x: at === null ? clamp(4, 78 + far++ * 6, 96) : clamp(2, at, 98),
      y: 20,
      delay: -(index + 4) * 1.3,
    });
  });
  // Fallados: apagados, aquí al lado.
  byState('out').forEach((call, index) => {
    out.push({ call, state: 'out', x: 29 + index * 4, y: 78, delay: -(index + 7) * 1.3 });
  });
  return out;
}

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

/**
 * El rótulo a la vista de un farolillo en el agua (la apertura): su frase y,
 * en corto, dónde está. «“Tunic done by 20 Dec” · on the water since yesterday».
 */
export function lanternTagLine(call: NotebookCall, now: Date): string {
  const where =
    call.resolution === 'right'
      ? 'reached the city'
      : call.resolution === 'wrong'
        ? 'went out'
        : `on the water since ${since(call.madeAt, now)}`;
  return `“${call.statement}” · ${where}`;
}

/**
 * Qué farolillos llevan rótulo: los de más cerca de esta orilla primero, sin
 * que dos rótulos se pisen (`gap`, en % del ancho) y como mucho `max`.
 */
export function taggedLanterns(
  lanterns: readonly PlacedLantern[],
  gap: number,
  max: number,
): Set<string> {
  const picked: PlacedLantern[] = [];
  for (const lantern of [...lanterns].sort((a, b) => b.y - a.y)) {
    if (picked.length >= max) break;
    if (picked.some((other) => Math.abs(other.x - lantern.x) < gap)) continue;
    picked.push(lantern);
  }
  return new Set(picked.map((lantern) => lantern.call.id));
}

/** La línea de estado de un farolillo (la tarjeta en el hilo y el tooltip del agua). */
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
