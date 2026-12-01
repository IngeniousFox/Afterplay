import { Bookmark, Circle, Moon, Pause, Play, Trophy, XCircle } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { leavesEndDate } from '../../../shared/playthroughState';
import type { StateEvent } from '../../../shared/types';
import {
  createStatusMeta,
  STATE_TO_STATUS_KEY,
  STATUS_TO_STATE_TYPE,
  type PastStatusKey,
  type StatusMeta,
} from '../../../shared/gameStatus';

export type { StatusKey } from '../../../shared/gameStatus';
export { STATE_TO_STATUS_KEY } from '../../../shared/gameStatus';
export type GameStatusMeta = StatusMeta<LucideIcon>;

export const STATUS_META = createStatusMeta({
  Bookmark,
  Circle,
  Moon,
  Pause,
  Play,
  Trophy,
  XCircle,
});

export const getGameStatusMeta = (currentState: StateEvent['type'] | null): GameStatusMeta =>
  STATUS_META[currentState === null ? 'unplayed' : STATE_TO_STATUS_KEY[currentState]];

// QUÉ ESTADOS PUEDE TOMAR UN JUEGO vive en shared/gameStatus.ts (lo lee
// también la guarda del main). El dropdown nunca ofrece 'unplayed' — ese
// estado es justo lo que pasa cuando NO se marca nada — ni 'plan': a Plan to
// Play no se puede volver (solo se entra al añadir el juego desde /plan).
// Los desenlaces del cierre de sesión (quickStatusOptions) los comparten el
// toast de escritorio y el panel del modo TV: el MISMO gesto en dos pieles.
export type { PastStatusKey } from '../../../shared/gameStatus';
export {
  ENDLESS_STATUS_OPTIONS,
  isStatusAllowed,
  NORMAL_STATUS_OPTIONS,
  quickStatusOptions,
  setDownStatus,
  statusOptionsFor,
  STATUS_TO_STATE_TYPE,
} from '../../../shared/gameStatus';

// Estados que dejan una fecha de salida ("Finished / left") — los mismos que
// pueblan endEvent en el main (getGameById). OJO: no todos son finales.
// Beaten/Dropped SÍ cierran el playthrough (isTerminal en iterations.ts);
// On Hold solo lo deja aparcado con fecha — sigue siendo el mismo playthrough
// y volver a Playing es retomarlo, no corregirlo.
//
// DERIVADO de leavesEndDate en vez de escrito a mano: es la misma regla que
// aplica el main, solo que traducida al vocabulario de la UI. Escrita aparte
// eran dos listas que había que acordarse de tocar a la vez.
export const END_EVENT_STATUS_KEYS: PastStatusKey[] = (
  Object.keys(STATUS_TO_STATE_TYPE) as PastStatusKey[]
).filter((key) => leavesEndDate(STATUS_TO_STATE_TYPE[key]));
