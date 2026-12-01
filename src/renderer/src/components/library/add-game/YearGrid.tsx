import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { cn } from '../../../lib/utils';
import { EARLIEST_YEAR } from './precisionDate';

type YearGridProps = {
  // El año en curso, leído al abrir el selector (DateWithPrecisionPicker).
  thisYear: number;
  value: number | null;
  // Año por el que arrancar navegado si `value` es null (misma idea que
  // MonthGrid.initialMonth). `value` manda si existe.
  initialYear?: number;
  onSelect: (year: number) => void;
};

const PAGE_SIZE = 12;

// Mismo patrón visual que MonthGrid (rejilla + paginación con flechas), pero
// paginando por bloques de 12 años en vez de meses de un año. Lo que se
// registra aquí ya pasó, nunca es una fecha futura: ni se puede paginar más
// allá del bloque que contiene el año actual, ni elegir un año posterior
// dentro de ese bloque.
export const YearGrid = ({
  thisYear,
  value,
  initialYear,
  onSelect,
}: YearGridProps): React.JSX.Element => {
  // El año en curso llega de quien abre el selector y no se lee aquí al
  // pintar: con la app abierta al cruzar el 1 de enero, el año nuevo no
  // existía en la rejilla (ver precisionDate, ALT-25).
  const [pageStart, setPageStart] = useState(() => {
    const base = value ?? initialYear ?? thisYear;
    return base - (base % PAGE_SIZE);
  });
  const years = Array.from({ length: PAGE_SIZE }, (_, index) => pageStart + index);
  const isLastPage = pageStart + PAGE_SIZE > thisYear;
  // La primera página es la que contiene el primer año que se puede elegir
  // (ALT-28): la flecha izquierda no baja de ahí.
  const isFirstPage = pageStart <= EARLIEST_YEAR;

  return (
    <div className="w-56 p-3">
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          aria-label="Previous years"
          disabled={isFirstPage}
          onClick={() => setPageStart((current) => current - PAGE_SIZE)}
          className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted disabled:pointer-events-none disabled:opacity-40"
        >
          <ChevronLeft size={16} />
        </button>
        <span className="text-sm font-medium text-foreground">
          {years[0]} – {years[years.length - 1]}
        </span>
        <button
          type="button"
          aria-label="Next years"
          disabled={isLastPage}
          onClick={() => setPageStart((current) => current + PAGE_SIZE)}
          className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted disabled:pointer-events-none disabled:opacity-40"
        >
          <ChevronRight size={16} />
        </button>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {years.map((year) => {
          const isSelected = value === year;
          const outOfRange = year > thisYear || year < EARLIEST_YEAR;
          return (
            <button
              key={year}
              type="button"
              disabled={outOfRange}
              onClick={() => onSelect(year)}
              className={cn(
                'rounded-md py-2 text-sm hover:bg-muted disabled:pointer-events-none disabled:opacity-40',
                isSelected ? 'font-semibold' : 'text-foreground',
              )}
              style={
                isSelected
                  ? { background: 'var(--primary)', color: 'var(--primary-foreground)' }
                  : undefined
              }
            >
              {year}
            </button>
          );
        })}
      </div>
    </div>
  );
};
