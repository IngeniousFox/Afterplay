import { useCallback, useState } from 'react';
import type { HeadlineCandidate } from './headlineScore';
import {
  HeadlinesReadContext,
  HeadlinesWriteContext,
  type SetHeadlineCandidate,
} from './useHeadlines';

// EL REGISTRO DE TITULARES de una pestaña. `HeadlinesProvider` envuelve la
// pestaña Overview; cada tarjeta llama a `useHeadlineCandidate(id, candidato)`
// y el hero lee los mejores con `useTopHeadlines()` (kit/useHeadlines.ts). Una
// tarjeta que no se monta (oculta, sin datos) no propone nada: su candidato se
// retira solo.

const sameCandidate = (a: HeadlineCandidate, b: HeadlineCandidate): boolean =>
  a.rarity === b.rarity &&
  a.source === b.source &&
  a.text.before === b.text.before &&
  a.text.emphasis === b.text.emphasis &&
  a.text.after === b.text.after;

export const HeadlinesProvider = ({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element => {
  const [candidates, setCandidates] = useState<ReadonlyMap<string, HeadlineCandidate>>(
    () => new Map(),
  );
  const set = useCallback<SetHeadlineCandidate>((id, candidate) => {
    setCandidates((current) => {
      const known = current.get(id);
      if (candidate === null ? !known : known && sameCandidate(known, candidate)) return current;
      const next = new Map(current);
      if (candidate === null) next.delete(id);
      else next.set(id, candidate);
      return next;
    });
  }, []);
  return (
    <HeadlinesWriteContext.Provider value={set}>
      <HeadlinesReadContext.Provider value={candidates}>{children}</HeadlinesReadContext.Provider>
    </HeadlinesWriteContext.Provider>
  );
};
