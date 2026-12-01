import type { TalkStarter } from '../../shared/companion';
import { listNotes } from '../db/v2/queries/companion';
import { getGames, getPlannedGameExtras, getPlannedGames } from '../db/v2/queries/library';
import { listRadarGames } from '../db/v2/queries/loop/radar';
import { getAllStateEvents } from '../db/v2/queries/playthroughs';
import type { QueryContext } from '../db/v2/queries/common/context';
import { readStatsSessionRows } from '../db/v2/queries/stats';
import { statusOf } from './tools/shape';
import { playDayOf } from '../../shared/playDay';

// De qué hablar en una conversación vacía: todo lo que se le puede pedir al
// compañero, cada cosa con un hecho tuyo detrás, sin modelo y sin red. Las
// mismas consultas que las herramientas. Como mucho una de cada tipo, solo las
// que tengan hecho detrás, y nunca el mismo juego dos veces. En este orden:
// lo que estás jugando (por si te atascas), lo terminado hace poco (qué
// después), tu Plan, lo que sale pronto, tu mes, algo que no tengas (siempre)
// y el cuaderno.
//
// Reglas del producto: nada de elegir por el tiempo que tenga la persona esta
// noche ni por lo que dura un juego; nada dejado; nada de deseados de nadie
// (la lista de deseados de Afterplay es el Plan).

const DAY_MS = 24 * 60 * 60 * 1000;
/** «¿Qué juego después de …?»: terminado hace como mucho tantos días. */
export const STARTER_FINISHED_DAYS = 60;
/** «¿Atascado en …?»: con una sesión en estos días. */
export const STARTER_PLAYING_DAYS = 14;
/** «Sale en N días»: como mucho a tantos días. */
export const STARTER_RELEASE_DAYS = 30;
/** «¿Qué has aprendido de mí?»: con al menos tantas notas. */
export const STARTER_NOTEBOOK_MIN = 3;
/** «¿Qué tal mi mes?»: en los primeros días de un mes, se pregunta por el anterior. */
export const STARTER_MONTH_EARLY_DAYS = 7;

const monthStart = (year: number, month: number): Date => new Date(year, month, 1);

export function talkStarters(ctx: QueryContext): TalkStarter[] {
  const nowDate = ctx.now();
  const now = nowDate.getTime();
  const starters: TalkStarter[] = [];
  const used = new Set<string>();
  // La biblioteca (sin el Plan): el estado actual de cada juego.
  const library = new Map(getGames(ctx).map((game) => [game.id, game]));
  const events = getAllStateEvents(ctx);
  const sessions = readStatsSessionRows(ctx);
  const alive = (gameId: string): boolean => {
    const status = statusOf(library.get(gameId)?.currentState ?? null);
    return library.has(gameId) && status !== 'dropped';
  };

  // 1. Lo jugado más recientemente que sigue en marcha: «¿Atascado?».
  const playing = sessions.find((session) => {
    const at = session.startedAt.getTime();
    if (at > now || now - at > STARTER_PLAYING_DAYS * DAY_MS) return false;
    if (!alive(session.gameId)) return false;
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

  // 2. Lo último terminado (con fecha de día), si sigue sin dejarse: «¿Y ahora qué?».
  const finished = events
    .filter(
      (event) =>
        event.type === 'completed' &&
        (event.datePrecision === 'day' || event.datePrecision === 'datetime') &&
        event.occurredAt.getTime() <= now &&
        now - event.occurredAt.getTime() <= STARTER_FINISHED_DAYS * DAY_MS &&
        alive(event.gameId) &&
        !used.has(event.gameId),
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

  // 3. El Plan, si tiene algo: «¿Cuál va después?».
  const planned = getPlannedGames(ctx);
  if (planned.length > 0) starters.push({ kind: 'plan', fact: { planCount: planned.length } });

  // 4. Lo del Plan o del radar que sale en los próximos días, lo más cercano.
  const titles = new Map(planned.map((game) => [game.id, game.title]));
  const soon = [
    ...getPlannedGameExtras(ctx)
      .filter((extra) => extra.releaseDate && extra.releaseDatePrecision === 'day')
      .map((extra) => ({
        gameId: extra.id as string | null,
        gameTitle: titles.get(extra.id) ?? null,
        at: extra.releaseDate!,
      })),
    ...listRadarGames(ctx)
      .filter((game) => game.releaseDate && game.releaseDatePrecision === 'day')
      .map((game) => ({
        gameId: null,
        gameTitle: game.title as string | null,
        at: game.releaseDate!,
      })),
  ]
    .filter(
      (entry) =>
        entry.gameTitle !== null &&
        entry.at.getTime() > now &&
        entry.at.getTime() - now <= STARTER_RELEASE_DAYS * DAY_MS &&
        (entry.gameId === null || !used.has(entry.gameId)),
    )
    .sort((a, b) => a.at.getTime() - b.at.getTime())[0];
  if (soon) {
    if (soon.gameId) used.add(soon.gameId);
    starters.push({
      kind: 'release',
      gameId: soon.gameId,
      gameTitle: soon.gameTitle!,
      fact: {
        releaseDate: soon.at,
        days: Math.max(1, Math.ceil((soon.at.getTime() - now) / DAY_MS)),
      },
    });
  }

  // 5. El mes: el pasado en sus primeros días (si se jugó), si no este (si se jugó).
  // Meses de juego (`shared/playDay`): una sesión cae en el mes de su día de
  // juego, y el mes en curso cambia a las 06:00 del día 1.
  const today = playDayOf(nowDate);
  const thisMonth = monthStart(today.getFullYear(), today.getMonth());
  const lastMonth = monthStart(today.getFullYear(), today.getMonth() - 1);
  const playedIn = (from: Date, to: Date): number =>
    sessions.filter((session) => {
      const day = playDayOf(session.startedAt).getTime();
      return day >= from.getTime() && day < to.getTime() && session.startedAt.getTime() <= now;
    }).length;
  const inThis = playedIn(thisMonth, monthStart(today.getFullYear(), today.getMonth() + 1));
  const inLast = playedIn(lastMonth, thisMonth);
  const month =
    today.getDate() <= STARTER_MONTH_EARLY_DAYS && inLast > 0
      ? { month: lastMonth, sessions: inLast }
      : inThis > 0
        ? { month: thisMonth, sessions: inThis }
        : inLast > 0
          ? { month: lastMonth, sessions: inLast }
          : null;
  if (month) starters.push({ kind: 'month', fact: month });

  // 6. Algo que no tengas: siempre.
  starters.push({ kind: 'discover' });

  // 7. El cuaderno, si ya tiene algo que contar.
  const noteCount = listNotes(ctx).length;
  if (noteCount >= STARTER_NOTEBOOK_MIN) starters.push({ kind: 'notebook', fact: { noteCount } });

  return starters;
}
