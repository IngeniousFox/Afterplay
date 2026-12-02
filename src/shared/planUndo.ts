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

/** Lo que mira «Remove from Plan» (REC-H5). */
export type PlanRemoveCandidate = {
  planned: boolean;
  notes: string | null;
  totalHours: number;
  iterations: readonly { sessions: readonly unknown[] }[];
  spendHistory: readonly unknown[];
};

/**
 * Si una entrada del Plan se puede QUITAR sin perder nada tuyo (null: sí;
 * si no, por qué). Quitarla borra el juego, así que solo se ofrece cuando no
 * tiene sesiones, horas (tampoco a mano), notas ni gasto: lo único que se va
 * es la propia entrada y su nota del Plan. Con algo de eso, queda «Delete
 * game», que lo dice todo y pide el nombre (REC-H5).
 */
export const planRemoveBlocked = (game: PlanRemoveCandidate): string | null => {
  if (!game.planned) return 'It is in your library.';
  if (game.iterations.some((iteration) => iteration.sessions.length > 0)) {
    return 'It has sessions.';
  }
  if (game.totalHours > 0) return 'It has hours written down.';
  if ((game.notes ?? '').trim() !== '') return 'It has notes.';
  if (game.spendHistory.length > 0) return 'It has spending.';
  return null;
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
