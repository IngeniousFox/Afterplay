import type { IterationDetail } from '../../../../../shared/types';
import { activeOrLastIteration } from '../../../lib/iterations';
import { STATUS_META, type PastStatusKey } from '../../../lib/gameStatus';

// Puros, para el estado de la ficha (StatusCard, PlaythroughPanel).

// Por qué «Save status» está apagado: «It’s already Playing — add a note to
// log it again.» (BIB-H5: antes «Already mark as playing», pegando la etiqueta
// del botón, que es un verbo, detrás de «Already»).
export const alreadyStatusTip = (status: PastStatusKey): string =>
  `It’s already ${STATUS_META[status].label} — add a note to log it again.`;

// ¿Es este el playthrough en el que cae un cambio de estado de la ficha? El
// control apunta un cambio que pasa AHORA, y va al activo o, sin activo, al
// último (lib/statusChange.ts). Con otro elegido en «Which» del panel, el
// control mentía: enseñaba las fechas del #1 y el estado del juego, y el cambio
// caía en el #2 (BIB-H6). Para ese otro, el panel dice su estado sin control:
// corregir un playthrough pasado es cosa de Edit game.
export const isStatusTarget = (
  iterations: IterationDetail[],
  selected: IterationDetail,
): boolean => {
  const target = activeOrLastIteration(iterations);
  return target === null || target.id === selected.id;
};
