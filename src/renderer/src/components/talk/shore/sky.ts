import type { NotebookCall, NotebookNote } from '../../../../../shared/companion';
import { daysBetween } from '../desk';
import { longDay } from '../words';

// EL CIELO, MEDIDO Y DICHO (Talk «la orilla», la página de lo que sabe de ti):
// dónde va cada estrella en el carril de su constelación, en qué zona del agua
// flota cada pronóstico, la última línea de cada farolillo y cuándo se le
// puede contar por qué falló. Puro: se prueba solo.

/** El zigzag de las estrellas en el carril de 128 px de cada constelación (px desde la izquierda). */
export const STAR_LANE_ZIGZAG = [10, 66, 28, 80, 0, 52, 38] as const;

/** Dónde va la estrella de la nota `index` en su carril. */
export const laneX = (index: number): number =>
  STAR_LANE_ZIGZAG[index % STAR_LANE_ZIGZAG.length] as number;

/** Las notas de una constelación, en el orden en que se escribieron (como en el panorama). */
export const inWrittenOrder = (notes: readonly NotebookNote[]): NotebookNote[] =>
  [...notes].sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id),
  );

/** Las zonas del agua, de lejos a cerca. */
export type WaterZone = 'city' | 'water' | 'out' | 'aside';

export const WATER_ZONE_TITLES: Record<WaterZone, string> = {
  city: 'Reached the city',
  water: 'Still on the water',
  out: 'Went out',
  aside: 'Left out of the count',
};

/** En qué zona flota un pronóstico. */
export const waterZoneOf = (call: NotebookCall): WaterZone =>
  call.resolution === 'right'
    ? 'city'
    : call.resolution === 'wrong'
      ? 'out'
      : call.notPlayedSince
        ? 'aside'
        : 'water';

/** Los pronósticos por zona, cada zona del más nuevo al más viejo; sin las vacías. */
export function waterZones(
  calls: readonly NotebookCall[],
): { zone: WaterZone; calls: NotebookCall[] }[] {
  const order: WaterZone[] = ['city', 'water', 'out', 'aside'];
  return order
    .map((zone) => ({
      zone,
      calls: calls
        .filter((call) => waterZoneOf(call) === zone)
        .sort((a, b) => b.madeAt.getTime() - a.madeAt.getTime()),
    }))
    .filter((group) => group.calls.length > 0);
}

/** La última línea de un farolillo en el agua del cielo: cómo empieza y lo que sigue. */
export function lanternLastLine(
  call: NotebookCall,
  now: Date,
): { lead: string | null; tone: 'right' | 'wrong' | null; rest: string } {
  if (call.resolution === 'right' || call.resolution === 'wrong') {
    const lead = call.resolution === 'right' ? 'Right.' : 'Wrong.';
    const rest =
      call.resolvedBy === 'user' && call.resolvedAt
        ? `You said so on ${longDay(call.resolvedAt, now)}.`
        : (call.resolutionText ?? '');
    return { lead, tone: call.resolution, rest };
  }
  if (call.notPlayedSince) {
    return {
      lead: null,
      tone: null,
      rest: `Not played since ${longDay(call.madeAt, now)}, so it is left out.`,
    };
  }
  const days = daysBetween(call.madeAt, now);
  return {
    lead: null,
    tone: null,
    rest:
      days <= 0 ? 'Set on the water tonight' : `Set on the water on ${longDay(call.madeAt, now)}`,
  };
}

/** Un fallo que dio la regla de lo jugado y del que aún no se habló: «Tell it why». */
export const canTellWhy = (call: NotebookCall): boolean =>
  call.resolution === 'wrong' && call.resolvedBy === 'rule' && !call.followedUpAt;

/** La caja del corro de Talk que lleva a hablar de ese fallo (`openingBoxes`). */
export const tellWhyKey = (call: NotebookCall): string => `wrong:${call.id}`;

/** El texto de la página según lo que haya. */
export function skySentence(count: number): string {
  if (count === 0) {
    return 'Nothing yet. It writes short notes here, in its own words, when it learns something about you that lasts. You can write one yourself too.';
  }
  return `${count} ${count === 1 ? 'note' : 'notes'}, written in its own words. It reads all of them before it answers. Rewrite one, or put it out, and it talks to you differently from the next message.`;
}
