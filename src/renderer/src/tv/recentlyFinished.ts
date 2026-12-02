import { isAfterToday } from '../../../shared/domain/statsTotals';

// «RECENTLY FINISHED» DEL SALÓN (P3-H12): los juegos terminados, el último
// final de cada uno, en el orden de la galería de terminados de Stats: lo
// pasado por su fecha, el más nuevo antes; al final lo que no tiene fecha. Lo
// fechado después de hoy (un «Beaten» tecleado en 2030) no sale hasta que
// llegue su fecha (V19-M2-3). Puro.

type FinishEvent<G> = {
  gameId: G;
  type: string;
  occurredAt: Date;
  datePrecision: string | null;
};

// La regla de `completionRank` (CompletedGallery) y de `eventYearOf`: un final
// `unknown` no tiene fecha.
const rankOf = (event: FinishEvent<unknown>, now: Date): number =>
  event.datePrecision === 'unknown' ? 2 : isAfterToday(event.occurredAt, now) ? 1 : 0;

export const recentlyFinished = <G, T extends { id: G; currentState: string | null }>(
  games: readonly T[],
  events: readonly FinishEvent<G>[],
  now: Date,
  max = 12,
): T[] => {
  // El final que representa a cada juego: el más reciente de los que cuentan
  // (con el mismo orden: uno de 2030 no tapa a uno real de este año).
  const best = new Map<G, FinishEvent<G>>();
  const better = (a: FinishEvent<G>, b: FinishEvent<G>): number =>
    rankOf(a, now) - rankOf(b, now) || b.occurredAt.getTime() - a.occurredAt.getTime();
  for (const event of events) {
    if (event.type !== 'completed') continue;
    // V19-M2-3: a finish dated after today has not happened yet: it is not a
    // «recently finished» until its date arrives (its game page says it).
    if (rankOf(event, now) === 1) continue;
    const known = best.get(event.gameId);
    if (!known || better(event, known) < 0) best.set(event.gameId, event);
  }
  return games
    .filter((game) => game.currentState === 'completed' && best.has(game.id))
    .sort((a, b) => better(best.get(a.id) as FinishEvent<G>, best.get(b.id) as FinishEvent<G>))
    .slice(0, max);
};
