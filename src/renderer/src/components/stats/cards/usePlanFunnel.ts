import { useMemo } from 'react';
import { planFunnel, type PlanFunnel } from '../../../../../shared/domain/insights';
import type { StatsInsights } from '../../../../../shared/domain/statsInsights';
import { useGames } from '../../../hooks/games';
import { firstSessionsOf, planEntriesOf, playthroughsOf } from './whatDrawsYouAdapter';

/**
 * El embudo, o null si la tarjeta no debe aparecer (sin muestra, o nada ha
 * salido nunca del Plan: un embudo de ceros no dice nada). El capítulo lo
 * llama para no reservar un hueco a una tarjeta que no se pinta.
 */
export const usePlanFunnel = (insights: StatsInsights): PlanFunnel | null => {
  const { data: games = [] } = useGames();
  return useMemo(() => {
    const result = planFunnel(
      planEntriesOf(insights, games),
      playthroughsOf(insights),
      firstSessionsOf(insights),
      insights.generatedAt,
      null,
    );
    return result.sample.enough && result.steps[1]!.count > 0 ? result : null;
  }, [insights, games]);
};
