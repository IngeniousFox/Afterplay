import type { TalkStarter } from '../../shared/companion';
import { listNotes } from '../db/v2/queries/companion';
import { getGames, getPlannedGames } from '../db/v2/queries/library';
import { getAllStateEvents } from '../db/v2/queries/playthroughs';
import type { QueryContext } from '../db/v2/queries/common/context';
import { readStatsSessionRows } from '../db/v2/queries/stats';
import { orderPlan } from './tools/library';
import { statusOf } from './tools/shape';

// De qué hablar en una conversación vacía: hechos de la biblioteca de este PC,
// sin modelo y sin red. Las mismas consultas que las herramientas del
// compañero (lo reciente, el Plan, lo terminado). Como mucho uno de cada tipo,
// en este orden, y nunca el mismo juego dos veces.
//
// Reglas del producto: nada de elegir por el tiempo que tenga la persona esta
// noche ni por lo que dura un juego; nada dejado; nada de deseados de nadie
// (la lista de deseados de Afterplay es el Plan).

const DAY_MS = 24 * 60 * 60 * 1000;
/** «¿Qué tal fue …?»: terminado hace como mucho tantos días. */
export const STARTER_FINISHED_DAYS = 60;
/** «¿Qué tal va …?»: con una sesión en estos días. */
export const STARTER_PLAYING_DAYS = 14;
/** «¿Qué has aprendido de mí?»: con al menos tantas notas. */
export const STARTER_NOTEBOOK_MIN = 3;

export function talkStarters(ctx: QueryContext): TalkStarter[] {
  const now = ctx.now().getTime();
  const starters: TalkStarter[] = [];
  const used = new Set<string>();
  // La biblioteca (sin el Plan): el estado actual de cada juego.
  const library = new Map(getGames(ctx).map((game) => [game.id, game]));
  const events = getAllStateEvents(ctx);
  const alive = (gameId: string): boolean => {
    const status = statusOf(library.get(gameId)?.currentState ?? null);
    return library.has(gameId) && status !== 'dropped';
  };

  // 1. Lo último terminado (con fecha de día, no de mes o año), si sigue sin dejarse.
  const finished = events
    .filter(
      (event) =>
        event.type === 'completed' &&
        (event.datePrecision === 'day' || event.datePrecision === 'datetime') &&
        event.occurredAt.getTime() <= now &&
        now - event.occurredAt.getTime() <= STARTER_FINISHED_DAYS * DAY_MS &&
        alive(event.gameId),
    )
    .at(-1);
  if (finished) {
    used.add(finished.gameId);
    starters.push({
      kind: 'finished',
      gameId: finished.gameId,
      gameTitle: library.get(finished.gameId)!.title,
      fact: { finishedAt: finished.occurredAt },
    });
  }

  // 2. Lo jugado más recientemente que sigue en marcha (ni terminado ni dejado).
  const sessions = readStatsSessionRows(ctx);
  const playing = sessions.find((session) => {
    const at = session.startedAt.getTime();
    if (at > now || now - at > STARTER_PLAYING_DAYS * DAY_MS) return false;
    if (used.has(session.gameId) || !alive(session.gameId)) return false;
    return statusOf(library.get(session.gameId)!.currentState) !== 'finished';
  });
  if (playing) {
    used.add(playing.gameId);
    starters.push({
      kind: 'playing',
      gameId: playing.gameId,
      gameTitle: library.get(playing.gameId)!.title,
      fact: { lastPlayedAt: playing.startedAt },
    });
  }

  // 3. El primero del Plan que no se ha empezado nunca (ni sesiones ni estados).
  const touched = new Set([
    ...sessions.map((session) => session.gameId),
    ...events.map((event) => event.gameId),
  ]);
  const plan = orderPlan(getPlannedGames(ctx));
  const position = plan.findIndex((game) => !touched.has(game.id) && !used.has(game.id));
  const next = position >= 0 ? plan[position] : undefined;
  if (next) {
    used.add(next.id);
    starters.push({
      kind: 'plan',
      gameId: next.id,
      gameTitle: next.title,
      fact: { planPosition: position + 1 },
    });
  }

  // 4. El cuaderno, si ya tiene algo que contar.
  const noteCount = listNotes(ctx).length;
  if (noteCount >= STARTER_NOTEBOOK_MIN) starters.push({ kind: 'notebook', fact: { noteCount } });

  return starters;
}
