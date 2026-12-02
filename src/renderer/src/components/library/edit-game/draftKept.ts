import { formatDateOnly } from '../../../../../shared/format';
import type { GameDetail } from '../../../../../shared/types';
import { STATUS_META } from '../../../lib/gameStatus';
import { activeOrLastIteration } from '../../../lib/iterations';
import { parseIsoDate } from '../add-game/precisionDate';
import { iterationFormValues, statusLeavesEndDate } from './types';
import type { EditGameFormValues } from './types';

// LO QUE UN BORRADOR DE EDIT GAME CAMBIARÍA DEL ESTADO, dicho al abrir. Edit
// game guarda lo escrito al cerrar sin guardar (`formDrafts`) y al volver dice
// «Draft kept». Un borrador con otro ESTADO (que además puede cerrar la sesión
// en marcha) se guardaba sin que nadie recordara haberlo elegido: entonces la
// línea lo nombra, «Draft kept: status Beaten, finished 2 Dec 2026». Sin
// diálogo de confirmación: a la vista basta. Puro.

/**
 * «status Beaten, finished 2 Dec 2026», «status Playing», o null si el
 * borrador no cambia el estado de lo guardado.
 */
export const draftKeptDetail = (
  draft: Pick<
    EditGameFormValues,
    'status' | 'finished' | 'endless' | 'iterationMode' | 'selectedIterationId'
  >,
  game: Pick<GameDetail, 'iterations'>,
): string | null => {
  // El playthrough en el que el guardado escribiría el estado: el contenedor
  // de un endless, o el que está elegido en el formulario.
  const target = draft.endless
    ? (activeOrLastIteration(game.iterations) ?? null)
    : draft.iterationMode === 'existing'
      ? (game.iterations.find((it) => it.id === draft.selectedIterationId) ?? null)
      : null;
  if (!target && !draft.endless) return null;
  const saved = iterationFormValues(target).status;
  // 'unplayed' no escribe nada al guardar (`statusToWrite`).
  if (draft.status === 'unplayed' || draft.status === saved) return null;
  const parts = [`status ${STATUS_META[draft.status].label}`];
  if (statusLeavesEndDate(draft.status) && draft.finished) {
    parts.push(
      `finished ${formatDateOnly(parseIsoDate(draft.finished.isoDate), draft.finished.precision)}`,
    );
  }
  return parts.join(', ');
};
