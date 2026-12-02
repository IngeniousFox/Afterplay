import type { GeneratedMemorySummary } from '../../shared/types';
import { appCtx } from '../db/v2/appDb';
import { getLatestMemories } from '../db/v2/queries/loop';
import {
  getMemoriesRewritePlan,
  getMemoriesStatus,
  regenerateStaleMemories,
  runMemoriesBackfill,
  runMemoriesRewrite,
} from '../memories/backfill';
import { requestMemoriesStop } from '../memories/queue';
import { loadFactsSnapshot, withLiveRecapFigures } from '../memories/status';
import { handle } from './contractHandlers';

export const registerMemoriesHandlers = (): void => {
  // El último recap de cada periodo — lo que el Journey y Sessions pintan.
  // El sourceHash se queda en el main: al renderer solo le importa la prosa.
  // The figures painted next to a recap (its `numbers`, the awards' values) are
  // today's, not the ones stored when it was written (withLiveRecapFigures).
  handle('memories:getAll', async (): Promise<GeneratedMemorySummary[]> => {
    const stored = getLatestMemories(appCtx());
    const latest =
      stored.length > 0
        ? withLiveRecapFigures(await loadFactsSnapshot(), stored, new Date())
        : stored;
    return latest.map(({ scopeType, scopeKey, payload, createdAt }) => ({
      scopeType,
      scopeKey,
      payload,
      createdAt,
    }));
  });

  // getStatus/backfill/regenerate hacen sus propias lecturas con withDbAccess
  // por dentro (computeMemoriesOverview): handle a secas, como el
  // runBackfill de curiosidades — el progreso viaja por 'memories:activity',
  // no por estas respuestas.
  handle('memories:getStatus', () => getMemoriesStatus());
  handle('memories:runBackfill', () => runMemoriesBackfill());
  handle('memories:regenerateStale', () => regenerateStaleMemories());
  // La vista de reescritura (formato v6): qué queda, por año, y su coste.
  // Reescribir solo encola; nunca corre solo.
  handle('memories:getRewritePlan', () => getMemoriesRewritePlan());
  handle('memories:rewrite', (_event, request) => runMemoriesRewrite(request));

  // "Stop after this one": el periodo en vuelo se termina (ya está pagado),
  // el resto se suelta y queda pendiente para otra pasada.
  handle('memories:stop', () => {
    requestMemoriesStop();
  });
};
