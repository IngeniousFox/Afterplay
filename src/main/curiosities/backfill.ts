import { appCtx } from '../db/v2/appDb';
import type { PendingCuriositiesGame } from '../db/v2/queries/loop';
import {
  getCuriositiesCounts,
  getPendingCuriositiesGames,
  hasCuriosities,
} from '../db/v2/queries/loop';
import type { QueryContext } from '../db/v2/queries/common/context';
import type { CuriositiesStatus } from '../../shared/types';
import { enqueueCuriosities, isCuriositiesQueueRunning } from './queue';

// Los dos caminos por los que se piden curiosidades. Ninguno genera nada por
// su cuenta: los dos encolan (ver queue.ts), que es lo que garantiza que un
// juego no se pague dos veces y que las llamadas salgan de una en una.

export const getCuriositiesStatus = async (): Promise<CuriositiesStatus> => {
  const counts = getCuriositiesCounts(appCtx());
  return { ...counts, running: isCuriositiesQueueRunning() };
};

// La pasada de Ajustes. Solo lee la lista de pendientes y la encola, así que
// devuelve en milisegundos aunque queden trescientos juegos por delante.
export const runCuriositiesBackfill = async (): Promise<void> => {
  if (!process.env.ANTHROPIC_API_KEY) return;
  const pending = getPendingCuriositiesGames(appCtx());
  enqueueCuriosities(pending);
};

// Alta de un juego nuevo: sus curiosidades se generan solas, sin retrasar el
// guardado — mismo espíritu que warmImageCache en ipc/games. Si el juego ya
// estaba encolado (o la clave no está puesta) esto no hace nada.
//
// Y si ya las tiene, tampoco (TLK-H1): pasar a la biblioteca un juego que
// estuvo antes en ella (biblioteca → Plan → biblioteca) las volvía a pedir y
// las pagaba otra vez, sustituyendo las que había. Así las dos puertas
// (alta directa y paso desde el Plan) hacen lo mismo: UNA llamada en la vida
// del juego, la primera vez que llega a la biblioteca.
export const generateCuriositiesInBackground = (
  game: PendingCuriositiesGame,
  ctx: QueryContext = appCtx(),
): boolean => {
  if (hasCuriosities(ctx, game.id)) return false;
  enqueueCuriosities([game]);
  return true;
};
