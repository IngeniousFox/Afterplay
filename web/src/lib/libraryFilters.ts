import type { StateType } from '../api';
import { statusOf } from './status';

// Los filtros de Library en la web, con los nombres del escritorio y de las
// filas (`src/shared/gameStatus.ts`, SYN-H9): On Hold (aparcar un juego con
// final) y Resting (dejar descansar uno sin final) son dos cosas y dos filtros.
// Antes «Resting» enseñaba los On Hold, y quien buscaba «On Hold» no lo
// encontraba.

export type FilterKey =
  'all' | 'playing' | 'beaten' | 'unplayed' | 'on_hold' | 'resting' | 'dropped';

export type LibraryFilter = {
  readonly key: FilterKey;
  readonly label: string;
  readonly led: StateType | null;
  readonly states?: readonly (StateType | null)[];
};

/** Un filtro de un solo estado, con la etiqueta de ese estado. */
const byState = (key: FilterKey, state: StateType): LibraryFilter => ({
  key,
  label: statusOf(state).label,
  led: state,
  states: [state],
});

export const LIBRARY_FILTERS: readonly LibraryFilter[] = [
  { key: 'all', label: 'All', led: null },
  byState('playing', 'started'),
  byState('beaten', 'completed'),
  { key: 'unplayed', label: statusOf(null).label, led: null, states: [null, 'plan_to_play'] },
  byState('on_hold', 'on_hold'),
  byState('resting', 'resting'),
  byState('dropped', 'dropped'),
];

/** ¿Entra un juego en el filtro? */
export const inFilter = (filter: LibraryFilter, state: StateType | null): boolean =>
  !filter.states || filter.states.includes(state);
