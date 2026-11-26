import type { LiveRef } from './useLiveTurns';

// Lo que una respuesta hizo en el cuaderno (fase 3): qué notas pintar y con
// qué etiqueta, y qué pronósticos apuntó. Puro.

export type SlipKind = 'used' | 'added' | 'rewritten';

const slipKind = (action: LiveRef['action']): SlipKind | null =>
  action === 'added' || action === 'rewritten' ? action : action === 'used' ? 'used' : null;

/** Las notas de una respuesta, una vez cada una, con lo último que se hizo con ella. */
export function notesOf(refs: readonly LiveRef[]): { id: string; kind: SlipKind }[] {
  const byId = new Map<string, SlipKind>();
  for (const ref of refs) {
    if (ref.kind !== 'note') continue;
    if (ref.action === 'removed') {
      byId.delete(ref.id);
      continue;
    }
    const kind = slipKind(ref.action);
    if (!kind) continue;
    const previous = byId.get(ref.id);
    // Escrita o reescrita gana a «usada».
    if (!previous || previous === 'used') byId.set(ref.id, kind);
  }
  return [...byId].map(([id, kind]) => ({ id, kind }));
}

export const callsOf = (refs: readonly LiveRef[]): string[] => [
  ...new Set(refs.filter((r) => r.kind === 'call' && r.action === 'recorded').map((r) => r.id)),
];
