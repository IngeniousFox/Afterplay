import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

// LAS PIEZAS COMUNES DE LOS DOS OVERVIEWS DE ESCRITORIO (el de un juego de la
// biblioteca y el de uno del Plan): la rejilla de tres zonas, la columna de la
// calle que se queda a la vista, el panel de trabajo con sus secciones y el
// título de cada una.
//
// Cortes: desde 1400 px, calle | centro | panel; de 1000 a 1399, calle y
// centro con el panel debajo en dos columnas; desde 2200, todo un poco mayor.

/** La rejilla de las tres zonas. */
export const OverviewGrid = ({ children }: { children: React.ReactNode }): React.JSX.Element => (
  <div
    data-overview-grid
    className={cn(
      'grid grid-cols-[minmax(340px,400px)_minmax(0,1fr)] items-start gap-x-8 gap-y-8',
      'min-[1400px]:grid-cols-[minmax(380px,440px)_minmax(0,1fr)_minmax(330px,370px)]',
      'min-[2200px]:grid-cols-[minmax(460px,520px)_minmax(0,1fr)_minmax(390px,440px)] min-[2200px]:gap-x-12',
    )}
  >
    {children}
  </div>
);

/**
 * ¿Cabe la columna de la calle entera bajo la cabecera pegada? Entonces se
 * queda a la vista mientras las otras dos bajan; si no, baja con ellas.
 */
const useStickyFits = (): [React.RefObject<HTMLDivElement | null>, boolean] => {
  const ref = useRef<HTMLDivElement>(null);
  const [fits, setFits] = useState(false);
  useEffect(() => {
    const node = ref.current;
    const scroller = node?.closest('[role="tabpanel"]')?.parentElement;
    if (!node || !scroller) return;
    const check = (): void => {
      const top = parseFloat(getComputedStyle(scroller).getPropertyValue('--detail-sticky')) || 0;
      setFits(node.offsetHeight + top + 24 <= scroller.clientHeight);
    };
    const observer = new ResizeObserver(check);
    observer.observe(node);
    observer.observe(scroller);
    check();
    return () => observer.disconnect();
  }, []);
  return [ref, fits];
};

/** La columna de la izquierda: la calle, sus botones y su leyenda. */
export const StreetColumn = ({
  label,
  children,
}: {
  /** Su título para lectores de pantalla («How far you are»). */
  label: string;
  children: React.ReactNode;
}): React.JSX.Element => {
  const [ref, fits] = useStickyFits();
  return (
    <div
      ref={ref}
      data-overview-street
      className={cn(
        'flex min-w-0 flex-col gap-2.5',
        // Solo con las tres zonas: con el panel debajo, la calle lo pisaría.
        fits && 'min-[1400px]:sticky min-[1400px]:top-[calc(var(--detail-sticky,0px)+16px)]',
      )}
    >
      <h2 className="sr-only">{label}</h2>
      {children}
    </div>
  );
};

/**
 * El panel de trabajo: un recuadro con sus secciones separadas por una línea.
 * Bajo 1400 px va debajo, a lo ancho, en dos columnas.
 */
export const WorkingPanel = ({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}): React.JSX.Element => (
  <aside
    data-working-panel
    aria-label={label}
    className={cn(
      'col-span-2 grid min-w-0 grid-cols-2 rounded-md border border-line bg-[rgb(11_15_20/0.82)]',
      'min-[1400px]:col-span-1 min-[1400px]:grid-cols-1',
      '[&>section]:border-line [&>section]:px-4 [&>section]:pt-3.5 [&>section]:pb-4',
      'max-[1399px]:[&>section:nth-child(n+3)]:border-t max-[1399px]:[&>section:nth-child(even)]:border-l',
      'min-[1400px]:[&>section+section]:border-t',
    )}
  >
    {children}
  </aside>
);

/** El título de una sección del panel, con su enlace a la derecha. */
export const PanelHeading = ({
  id,
  children,
  link,
}: {
  id: string;
  children: React.ReactNode;
  link?: React.ReactNode;
}): React.JSX.Element => (
  <div className="mb-2.5 flex min-h-6 items-center justify-between gap-3">
    <h3 id={id} className="text-[13.5px] font-semibold text-bone">
      {children}
    </h3>
    {link}
  </div>
);
