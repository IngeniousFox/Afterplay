import { Check, ChevronDown } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { useCloseOnEscape } from '../../../hooks/useCloseOnEscape';
import { floatingPanelClass } from '../../../lib/styles';

type DropdownProps<T extends string> = {
  // null: nada elegido todavía; el botón enseña placeholder.
  value: T | null;
  placeholder?: string;
  options: T[];
  onChange: (value: T) => void;
  renderOption: (option: T) => React.ReactNode;
  openDirection?: 'down' | 'up';
  // Con listas largas (plataformas): un input arriba del panel que filtra
  // las opciones escribiendo. Los dropdowns cortos (estado, año) no lo
  // necesitan y conservan su panel de siempre.
  searchable?: boolean;
  // Really off (AJU-H9): the `disabled` attribute (out of the tab order, no
  // keyboard), the look of a disabled control, and the panel can't open.
  disabled?: boolean;
  // Ties the disabled button to the sentence that says why.
  describedBy?: string;
};

// Botón + panel flotante genérico, usado tanto para el dropdown de
// plataforma (opciones de texto plano) como el de estado pasado (opciones
// con icono + color) — renderOption decide cómo se pinta cada una, este
// componente solo gestiona abrir/cerrar y la posición del panel.
export const Dropdown = <T extends string>({
  value,
  placeholder = 'Choose…',
  options,
  onChange,
  renderOption,
  openDirection = 'down',
  searchable = false,
  disabled = false,
  describedBy,
}: DropdownProps<T>): React.JSX.Element => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const containerRef = useRef<HTMLDivElement>(null);

  const close = (): void => {
    setOpen(false);
    setQuery('');
  };

  // Clic fuera del panel = cerrarlo (bug real, 8-ago-2026: antes solo se
  // cerraba eligiendo una opción o volviendo a pulsar el propio botón).
  // Captura y no burbuja: así se cierra ANTES de que el clic llegue a
  // cualquier otro botón que hubiera detrás.
  useLayoutEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent): void => {
      if (!containerRef.current?.contains(event.target as Node)) close();
    };
    document.addEventListener('pointerdown', handlePointerDown, true);
    return () => document.removeEventListener('pointerdown', handlePointerDown, true);
  }, [open]);
  // Esc cierra el panel y nada más: el diálogo que lo contiene sigue abierto.
  useCloseOnEscape(open, close);

  const normalizedQuery = query.trim().toLowerCase();
  const visibleOptions = normalizedQuery
    ? options.filter((option) => option.toLowerCase().includes(normalizedQuery))
    : options;

  const optionRows = visibleOptions.map((option) => {
    const isSelected = option === value;
    return (
      <button
        type="button"
        key={option}
        aria-pressed={isSelected}
        onClick={() => {
          onChange(option);
          close();
        }}
        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-sm px-2.75 py-2.25 text-left text-[13.5px] transition-colors duration-100 hover:bg-bone/[0.07] outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-phosphor ${
          isSelected ? 'text-primary' : 'text-foreground'
        }`}
        style={isSelected ? { background: 'rgba(255,179,71,.08)' } : undefined}
      >
        {renderOption(option)}
        {isSelected && <Check size={14} className="flex-none text-primary" />}
      </button>
    );
  });

  const panelAnimationClass = `animate-in fade-in-0 duration-150 ${
    openDirection === 'up' ? 'slide-in-from-bottom-1' : 'slide-in-from-top-1'
  }`;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        aria-describedby={describedBy}
        onClick={() => (open ? close() : setOpen(true))}
        className="flex w-full items-center justify-between rounded-sm border px-3.25 py-2.5 text-[13.5px] font-semibold text-foreground transition-[border-color,background-color,box-shadow] duration-150 disabled:cursor-not-allowed disabled:opacity-45"
        style={
          open
            ? {
                borderColor: 'rgba(255,179,71,.45)',
                background: 'rgba(233,228,216,.05)',
                boxShadow: '0 0 0 3px rgba(255,179,71,.12)',
              }
            : { borderColor: 'var(--input)', background: 'rgba(233,228,216,.03)' }
        }
      >
        <span className={value === null ? 'text-muted-foreground' : undefined}>
          {value === null ? placeholder : renderOption(value)}
        </span>
        <ChevronDown
          size={16}
          className={`text-muted-foreground transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && !disabled && !searchable && (
        <div
          className={`absolute left-0 z-40 flex max-h-52 w-full flex-col gap-0.75 overflow-y-auto rounded-md border ${floatingPanelClass} p-1.5 ${panelAnimationClass} ${
            openDirection === 'up' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          {optionRows}
        </div>
      )}
      {open && !disabled && searchable && (
        <div
          className={`absolute left-0 z-40 flex w-full flex-col rounded-md border ${floatingPanelClass} p-1.5 ${panelAnimationClass} ${
            openDirection === 'up' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Type to filter…"
            aria-label="Filter options"
            className="mb-1.5 w-full rounded-lg border border-edge bg-inset px-2.75 py-2 text-[13px] text-foreground outline-hidden transition-[border-color,background-color,box-shadow] duration-150 placeholder:text-muted-foreground focus:border-phosphor  focus:shadow-[0_0_0_3px_rgba(255,179,71,.12)]"
          />
          <div className="flex max-h-52 flex-col gap-0.75 overflow-y-auto">
            {optionRows.length > 0 ? (
              optionRows
            ) : (
              <div className="px-2.75 py-2.25 text-[12.5px] text-muted-foreground">No matches.</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
