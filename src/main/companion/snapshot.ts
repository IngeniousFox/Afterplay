import type { QueryContext } from '../db/v2/queries/common/context';
import { getGames, getPlannedGames } from '../db/v2/queries/library';
import { getAllStateEvents } from '../db/v2/queries/playthroughs';
import { readStatsSessionRows } from '../db/v2/queries/stats';
import type { PlayerSnapshot } from './engine/systemPrompt';
import { orderPlan } from './tools/library';
import { sessionDayOf } from '../../shared/playDay';
import { dayKey, round1, statusOf } from './tools/shape';

// «CÓMO ESTÁS AHORA», para el primer turno de una charla: a qué juega (título,
// horas, última vez), lo último terminado, cuántos juegos hay en el Plan y los
// tres primeros de Up next. Sin modelo y sin red: las mismas consultas que las
// herramientas. Ahorra vueltas y la primera respuesta llega enterada.

const DAY_MS = 24 * 60 * 60 * 1000;
/** «A qué juega»: con alguna sesión en estos días. */
export const SNAPSHOT_PLAYING_DAYS = 21;
const PLAYING_MAX = 3;
const UP_NEXT_MAX = 3;

export function playerSnapshot(ctx: QueryContext): PlayerSnapshot {
  const now = ctx.now().getTime();
  const library = new Map(getGames(ctx).map((game) => [game.id, game]));

  const playing: PlayerSnapshot['playing'][number][] = [];
  const seen = new Set<string>();
  for (const session of readStatsSessionRows(ctx)) {
    const at = session.startedAt.getTime();
    if (at > now) continue;
    if (now - at > SNAPSHOT_PLAYING_DAYS * DAY_MS) break;
    if (seen.has(session.gameId)) continue;
    seen.add(session.gameId);
    const game = library.get(session.gameId);
    if (!game) continue;
    const status = statusOf(game.currentState);
    if (status === 'finished' || status === 'dropped') continue;
    playing.push({
      title: game.title,
      id: game.id,
      hours: round1(game.totalHours),
      // Su día: de juego si lleva hora, su fecha si es manual sin hora.
      lastPlayed: dayKey(sessionDayOf(session)),
    });
    if (playing.length >= PLAYING_MAX) break;
  }

  const finished = getAllStateEvents(ctx)
    .filter(
      (event) =>
        event.type === 'completed' &&
        (event.datePrecision === 'day' || event.datePrecision === 'datetime') &&
        event.occurredAt.getTime() <= now &&
        library.has(event.gameId),
    )
    .at(-1);

  const plan = orderPlan(getPlannedGames(ctx));
  return {
    playing,
    lastFinished: finished
      ? {
          title: library.get(finished.gameId)!.title,
          id: finished.gameId,
          day: dayKey(finished.occurredAt),
        }
      : null,
    planCount: plan.length,
    upNext: plan
      .filter((game) => game.planPinnedAt !== null)
      .slice(0, UP_NEXT_MAX)
      .map((game) => ({ title: game.title, id: game.id })),
  };
}
