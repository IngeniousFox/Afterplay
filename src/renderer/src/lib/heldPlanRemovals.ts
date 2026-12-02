import { useSyncExternalStore } from 'react';
import type { GameId } from '../../../shared/entityIds';

// The games whose «Remove from Plan» is held for its Undo (V16-4,
// heldSessionDeletes.ts: planRemovalHold). Only the set lives here, tiny and
// with no toast, because the Plan's lists read it from the start-up bundle
// (hooks/games.ts) and the hold itself only loads with the dialog.

let snapshot: ReadonlySet<GameId> = new Set();
const listeners = new Set<() => void>();

export const heldPlanRemovals = {
  set: (next: ReadonlySet<GameId>): void => {
    snapshot = next;
    for (const listener of listeners) listener();
  },
  held: (): ReadonlySet<GameId> => snapshot,
  subscribe: (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

/** The games whose removal from the Plan is held: the Plan does not show them. */
export const useHeldPlanRemovals = (): ReadonlySet<GameId> =>
  useSyncExternalStore(heldPlanRemovals.subscribe, heldPlanRemovals.held);
