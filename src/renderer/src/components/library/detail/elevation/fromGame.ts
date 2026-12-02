import type { AchievementEntry, GameDetail } from '../../../../../../shared/types';
import { countedManualHours } from '../../../../../../shared/domain/hours';
import { isUnreleased } from '../../../../lib/releaseDate';
import type { PlotRelease } from './lot';
import type { ElevPlaythrough, ElevState, ElevUnlock } from './model';
import type { FactSession } from './sentences';

// DE LA FICHA AL EDIFICIO: lo que `GameDetail` ya trae, resumido como lo pide
// el modelo puro. Una sesión con hora del reloj (medida, `datetime`) es una
// sentada; las tecleadas a mano y las que solo tienen día van a la base
// rayada con las horas manuales del playthrough. Puro.

export const stateOfGame = (
  game: Pick<GameDetail, 'currentState'>,
  hasSessions: boolean,
): ElevState | 'unplayed' => {
  switch (game.currentState) {
    case 'completed':
      return 'finished';
    case 'dropped':
      return 'dropped';
    case 'on_hold':
    case 'resting':
      return 'resting';
    case 'started':
      return 'playing';
    default:
      return hasSessions ? 'playing' : 'unplayed';
  }
};

const isTimed = (session: GameDetail['iterations'][number]['sessions'][number]): boolean =>
  !session.isManual && session.datePrecision === 'datetime';

export const playthroughsOf = (game: GameDetail, now: number): ElevPlaythrough[] =>
  game.iterations.map((iteration) => {
    // Un −10 heredado cuenta como 0, como en el resto de sumas (V14-2).
    let hand = countedManualHours(iteration.manualTotalPlayed);
    const sessions: ElevPlaythrough['sessions'][number][] = [];
    for (const session of iteration.sessions) {
      const open = session.endedAt === null;
      const seconds = open
        ? Math.max(0, (now - session.startedAt.getTime()) / 1000)
        : Math.max(0, session.durationSec ?? 0);
      if (!isTimed(session)) {
        hand += seconds / 3600;
        continue;
      }
      sessions.push({
        id: session.id,
        start: session.startedAt.getTime(),
        seconds,
        note: session.note,
        live: open,
      });
    }
    const events = game.stateHistory
      .filter((event) => event.iterationId === iteration.id)
      .map((event) => ({
        type: event.type,
        at: event.occurredAt.getTime(),
        precision: event.datePrecision,
        note: event.note,
      }));
    return {
      id: iteration.id,
      handHours: hand,
      sessions,
      events,
      rating: iteration.rating,
      state: iteration.currentState,
    };
  });

/** Las sesiones con hora (cerradas), para las frases. */
export const timedSessionsOf = (game: GameDetail): FactSession[] =>
  game.iterations
    .flatMap((iteration) => iteration.sessions)
    .filter((session) => isTimed(session) && session.endedAt !== null)
    .map((session) => ({ start: session.startedAt.getTime(), seconds: session.durationSec ?? 0 }));

/** Los logros con fecha fiable, para las luces. */
export const unlocksOf = (entries: readonly AchievementEntry[] | undefined): ElevUnlock[] =>
  (entries ?? [])
    .filter((entry) => entry.unlockedAt !== null && entry.dateReliable)
    .map((entry) => ({
      name: entry.displayName,
      at: (entry.unlockedAt as Date).getTime(),
      percent: entry.globalPercent,
    }));

/** El más raro que tienes (con o sin hora fiable). */
export const rarestOf = (
  entries: readonly AchievementEntry[] | undefined,
): { name: string; percent: number } | null => {
  let best: { name: string; percent: number } | null = null;
  for (const entry of entries ?? []) {
    if (entry.unlockedAt === null || entry.globalPercent === null) continue;
    if (!best || entry.globalPercent < best.percent)
      best = { name: entry.displayName, percent: entry.globalPercent };
  }
  return best;
};

/** Las horas del último playthrough terminado («Finished in…»). */
export const finishedHoursOf = (game: GameDetail): number | null => {
  const done = [...game.iterations].reverse().find((it) => it.currentState === 'completed');
  return done ? done.hours : null;
};

/** La nota (estrellas) más reciente que pusiste a un playthrough. */
export const ratingOf = (game: GameDetail): number | null =>
  [...game.iterations].reverse().find((it) => it.rating !== null)?.rating ?? null;

/** La fecha de salida, como la pide el solar. */
export const releaseOf = (game: GameDetail, now: Date): PlotRelease => ({
  at: game.releaseDate ? game.releaseDate.getTime() : null,
  precision: game.releaseDatePrecision,
  year: game.releaseYear,
  unreleased: isUnreleased(game, now),
});
