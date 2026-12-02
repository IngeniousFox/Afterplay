import type { GameDetail } from '../../../shared/types';
import type { SessionId } from '../../../shared/entityIds';

// V16-2: while a session delete is held for its «Undo» (heldSessionDeletes),
// the game page already leaves it out of its LIST; this leaves it out of its
// FIGURES too («Sessions», «Played», the tab count, the lights), so list and
// figures agree from the moment of the delete. Undo puts it back as it was:
// nothing here touches the stored game, it only derives the view.

// The hours a closed session adds to its playthrough (an open one cannot be
// deleted).
const measuredHours = (session: GameDetail['iterations'][number]['sessions'][number]): number =>
  session.endedAt !== null ? (session.durationSec ?? 0) / 3600 : 0;

export const withoutHeldSessions = <G extends GameDetail>(
  game: G,
  held: ReadonlySet<SessionId>,
): G => {
  if (held.size === 0) return game;
  let removedHours = 0;
  let changed = false;
  const iterations = game.iterations.map((iteration) => {
    const kept = iteration.sessions.filter((session) => !held.has(session.id as SessionId));
    if (kept.length === iteration.sessions.length) return iteration;
    changed = true;
    const gone = iteration.sessions
      .filter((session) => held.has(session.id as SessionId))
      .reduce((sum, session) => sum + measuredHours(session), 0);
    removedHours += gone;
    return { ...iteration, sessions: kept, hours: Math.max(0, iteration.hours - gone) };
  });
  if (!changed) return game;
  return { ...game, iterations, totalHours: Math.max(0, game.totalHours - removedHours) };
};
