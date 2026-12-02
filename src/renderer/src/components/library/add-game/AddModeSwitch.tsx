import { FolderSearch, Search } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

// El conmutador de Add game (ficha-add-buscar.png / ficha-add-escanear.png):
// las dos vías de alta, una al lado de la otra y no escondidas en un menú —
// quien acaba de instalar un juego no quiere teclear su nombre, quiere que la
// app lo encuentre en su disco.
//
// Es una lista de pestañas: UNA parada de Tab (la elegida) y las flechas
// dentro, como el selector de destino de arriba. Así Tab recorre el diálogo de
// arriba abajo sin detenerse en cada opción de cada grupo.
type Mode = 'search' | 'scan';

// Cada vía pinta su propio conmutador (SearchStep y FolderScanStep): cambiar de
// pestaña con las flechas desmonta este y monta el de la otra. El foco tiene
// que seguir en la pestaña elegida, así que el nuevo lo recoge al montarse.
let focusChosenOnMount = false;

export const AddModeSwitch = ({
  mode,
  onSearch,
  onScan,
  searchLabel = 'Search the catalog',
}: {
  mode: 'search' | 'scan';
  onSearch: () => void;
  onScan: () => void;
  /** Without the IGDB keys the first way is «By hand», not a search. */
  searchLabel?: string;
}): React.JSX.Element => {
  const refs = useRef<Record<Mode, HTMLButtonElement | null>>({
    search: null,
    scan: null,
  });
  useEffect(() => {
    if (!focusChosenOnMount) return;
    focusChosenOnMount = false;
    refs.current[mode]?.focus();
  }, [mode]);
  const pick = (next: Mode): void => {
    if (next === 'search') onSearch();
    else onScan();
  };
  const move = (event: React.KeyboardEvent): void => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next =
      event.key === 'Home'
        ? 'search'
        : event.key === 'End'
          ? 'scan'
          : mode === 'search'
            ? 'scan'
            : 'search';
    if (next === mode) return;
    focusChosenOnMount = true;
    pick(next);
  };
  const item = (active: boolean): string =>
    cn(
      'flex h-8 items-center gap-2 rounded-xs px-3.5 text-body font-semibold transition-colors duration-150',
      'outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-phosphor',
      active ? 'bg-raised text-bone shadow-lift' : 'text-dust hover:text-bone',
    );
  return (
    <div
      role="tablist"
      aria-label="How to find it"
      onKeyDown={move}
      className="mb-3.5 inline-flex rounded-sm border border-line-strong bg-inset p-0.5"
    >
      <button
        ref={(element) => {
          refs.current.search = element;
        }}
        type="button"
        role="tab"
        aria-selected={mode === 'search'}
        tabIndex={mode === 'search' ? 0 : -1}
        onClick={onSearch}
        className={item(mode === 'search')}
      >
        <Search size={14} />
        {searchLabel}
      </button>
      <button
        ref={(element) => {
          refs.current.scan = element;
        }}
        type="button"
        role="tab"
        aria-selected={mode === 'scan'}
        tabIndex={mode === 'scan' ? 0 : -1}
        onClick={onScan}
        className={item(mode === 'scan')}
      >
        <FolderSearch size={14} />
        Scan your folders
      </button>
    </div>
  );
};
