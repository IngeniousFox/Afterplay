import { useEffect, useRef, useState } from 'react';
import { useCloseOnEscape } from '../../../hooks/useCloseOnEscape';
import { floatingPanelClass } from '../../../lib/styles';
import { cn } from '../../../lib/utils';
import { EARLIEST_YEAR } from './precisionDate';

type YearDropdownProps = {
  year: number;
  // El último año de la lista: el de «ahora», leído al abrir el selector.
  lastYear: number;
  onSelectYear: (year: number) => void;
};

// Salto directo de año dentro de una cabecera de calendario compacta (ej.
// MonthGrid) — las flechas de al lado solo suman/restan de uno en uno, que
// para ir de 2026 a 1970 son 56 clics. Mismo look que CalendarDropdown (el
// del calendario de día) pero sin su contrato de eventos de react-day-picker,
// que aquí no hace falta — esto solo llama a onSelectYear con un número.
export const YearDropdown = ({
  year,
  lastYear,
  onSelectYear,
}: YearDropdownProps): React.JSX.Element => {
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  // Esc cierra la lista de años, no la rejilla ni el diálogo.
  useCloseOnEscape(open, () => setOpen(false));

  // El tope llega de quien abre el selector (no se lee aquí al pintar): con la
  // app abierta al cruzar el 1 de enero, el año nuevo no llegaba a existir en
  // la lista (ver precisionDate, ALT-25).
  const years: number[] = [];
  for (let y = EARLIEST_YEAR; y <= lastYear; y++) years.push(y);

  // Al abrir, salta directo al año actual en vez de dejar la lista
  // arrancando por el primero — mismo motivo y mismo patrón que
  // CalendarDropdown.
  useEffect(() => {
    if (!open) return;
    panelRef.current?.querySelector('[data-selected="true"]')?.scrollIntoView({ block: 'center' });
  }, [open]);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="rounded-md px-1.5 py-0.5 text-sm font-medium text-foreground hover:bg-muted"
      >
        {year}
      </button>
      {open && (
        <div
          ref={panelRef}
          className={`absolute top-full left-1/2 z-40 mt-1 max-h-52 w-20 -translate-x-1/2 overflow-y-auto rounded-sm border ${floatingPanelClass} p-1.5`}
        >
          {years.map((option) => {
            const isSelected = option === year;
            return (
              <button
                type="button"
                key={option}
                data-selected={isSelected}
                aria-pressed={isSelected}
                onClick={() => {
                  onSelectYear(option);
                  setOpen(false);
                }}
                className={cn(
                  'block w-full cursor-pointer rounded-sm px-2.5 py-1.75 text-center text-[13px] text-foreground hover:bg-bone/[0.06]',
                  'outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-phosphor',
                  isSelected && 'bg-bone/[0.06] font-semibold',
                )}
              >
                {option}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
