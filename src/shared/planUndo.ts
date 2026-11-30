// DESHACER UN JUEGO RECIÉN APUNTADO EN EL PLAN. Lo comparten Talk (su
// `add_to_plan`, en el main) y Ctrl K («Add to Plan» directo, en el
// renderer): un juego apuntado solo se quita si sigue siendo un planeado tal
// cual, sin nada que la persona haya puesto en él desde entonces.

/** Lo que mira la cautela de la ficha de un juego (GameDetail). */
export type PlanUndoCandidate = {
  planned: boolean;
  notes: string | null;
  iterations: readonly { sessions: readonly unknown[] }[];
  stateHistory: readonly unknown[];
  spendHistory: readonly unknown[];
};

/** Por qué ya no se puede quitar (null: se puede). `game` null: ya no existe. */
export const planAddUndoBlocked = (game: PlanUndoCandidate | null): string | null => {
  if (!game) return 'It is no longer in Afterplay.';
  if (!game.planned) return 'It has moved to your library since.';
  if (game.iterations.some((iteration) => iteration.sessions.length > 0)) {
    return 'It has sessions since.';
  }
  if (game.iterations.length > 0 || game.stateHistory.length > 0) {
    return 'It has a status since.';
  }
  if (game.spendHistory.length > 0) return 'It has spending since.';
  if ((game.notes ?? '').trim() !== '') return 'It has notes since.';
  return null;
};
