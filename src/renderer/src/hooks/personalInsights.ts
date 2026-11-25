import { useMemo } from 'react';
import { useAllSessionsList as useAllSessions } from '../components/stats/cards/whatYouPlayedData';
import {
  personalModel,
  planForYou,
  type PersonalModel,
  type PlanForYou,
} from '../lib/personalInsights';
import { useStatsInsights } from './stats';
import type { StatsInsights } from '../../../shared/domain/statsInsights';

// LOS DATOS DE STATS FUERA DE STATS, con React. Todo sale de consultas que
// Stats ya hace y cachea (`useStatsInsights` y las sesiones de todo el
// historial de `useAllSessions`): ni IPC ni consultas nuevas. El cálculo, en
// `lib/personalInsights.ts`.

const NO_PLAN = new Map<string, PlanForYou>();

// Una sola cuenta por juego de datos: la piden la ficha y cada fila del Plan,
// y las filas del Plan son cientos. Se guarda por la identidad de los datos
// cacheados (react-query devuelve el mismo objeto mientras no cambian).
type Cached = {
  sessions: readonly unknown[];
  model: PersonalModel;
  plan: Map<string, PlanForYou> | null;
};
const cache = new WeakMap<StatsInsights, Cached>();

const cachedFor = (
  insights: StatsInsights,
  sessions: Parameters<typeof personalModel>[1],
): Cached => {
  const hit = cache.get(insights);
  if (hit && hit.sessions === sessions) return hit;
  const entry: Cached = {
    sessions,
    model: personalModel(insights, sessions, Date.now()),
    plan: null,
  };
  cache.set(insights, entry);
  return entry;
};

/** El modelo compartido (null mientras no hay hechos de Stats). */
export const usePersonalModel = (): PersonalModel | null => {
  const { insights } = useStatsInsights();
  const sessions = useAllSessions();
  return useMemo(
    () => (insights.games.length === 0 ? null : cachedFor(insights, sessions).model),
    [insights, sessions],
  );
};

/** Tu tiempo estimado (y tu tasa por duración) de cada juego del Plan. */
export const usePlanForYou = (): Map<string, PlanForYou> => {
  const { insights } = useStatsInsights();
  const sessions = useAllSessions();
  return useMemo(() => {
    if (insights.games.length === 0) return NO_PLAN;
    const entry = cachedFor(insights, sessions);
    entry.plan ??= planForYou(insights, entry.model);
    return entry.plan;
  }, [insights, sessions]);
};
