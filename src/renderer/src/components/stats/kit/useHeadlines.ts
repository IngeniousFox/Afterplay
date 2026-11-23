import { createContext, useContext, useEffect, useMemo } from 'react';
import { topHeadlines, type HeadlineCandidate } from './headlineScore';

// LOS HOOKS DE TITULARES. El registro (HeadlinesProvider) está en
// headlines.tsx; aquí los contextos y lo que usan tarjetas y hero.
//
// Dos contextos a propósito: el de escribir es estable (las tarjetas no se
// re-renderizan cuando otra registra el suyo) y solo el hero lee la lista.

export type SetHeadlineCandidate = (id: string, candidate: HeadlineCandidate | null) => void;

export const HeadlinesWriteContext = createContext<SetHeadlineCandidate | null>(null);
export const HeadlinesReadContext = createContext<ReadonlyMap<string, HeadlineCandidate> | null>(
  null,
);

/**
 * Propone (o retira, con null) un titular. Pásale un `id` fijo y el resultado
 * de un constructor puro (ver `headlineCandidates.ts`): así se retira cuando el
 * constructor devuelve null. Se re-registra solo cuando cambia su contenido y
 * se retira al desmontar. Fuera de un `HeadlinesProvider` no hace nada.
 */
export const useHeadlineCandidate = (id: string, candidate: HeadlineCandidate | null): void => {
  const set = useContext(HeadlinesWriteContext);
  const signature = candidate ? JSON.stringify(candidate) : null;
  useEffect(() => {
    if (!set) return;
    set(id, signature ? (JSON.parse(signature) as HeadlineCandidate) : null);
  }, [set, id, signature]);
  useEffect(() => (set ? () => set(id, null) : undefined), [set, id]);
};

/** Los `limit` titulares con más rareza de la pestaña. */
export const useTopHeadlines = (limit = 3): HeadlineCandidate[] => {
  const candidates = useContext(HeadlinesReadContext);
  return useMemo(
    () => (candidates ? topHeadlines(candidates.values(), limit) : []),
    [candidates, limit],
  );
};
