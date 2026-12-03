import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { sectionId } from '../sections';
import { useAfterFirstPaint } from './usePlaceData';

// LAS PIEZAS DE LA FICHA EN UNA SOLA PÁGINA (maqueta C, «everything on one
// page»), comunes al juego de la biblioteca y al del Plan: la rejilla del
// carril y la página, el carril que se queda a la vista si cabe, sus
// tarjetas, las secciones a las que salta la franja de arriba y lo que se
// monta después del primer pintado.
//
// Cortes: desde 1180 px, el carril a la izquierda y la página a su derecha;
// por debajo, el carril arriba (el edificio y sus tarjetas lado a lado desde
// 760 px) y la página debajo. Desde 2200 px, todo un poco mayor.

/** La rejilla del carril y la página. */
export const OverviewGrid = ({ children }: { children: React.ReactNode }): React.JSX.Element => (
  <div
    data-overview-grid
    className={cn(
      'grid grid-cols-1 items-start gap-x-8 gap-y-8',
      'min-[1180px]:grid-cols-[minmax(320px,380px)_minmax(0,1fr)]',
      'min-[2200px]:grid-cols-[minmax(400px,460px)_minmax(0,1fr)] min-[2200px]:gap-x-12',
    )}
  >
    {children}
  </div>
);

/**
 * ¿Cabe el carril entero bajo la cabecera pegada? Entonces se queda a la vista
 * mientras la página baja; si no, baja con ella.
 */
const useStickyFits = (): [React.RefObject<HTMLDivElement | null>, boolean] => {
  const ref = useRef<HTMLDivElement>(null);
  const [fits, setFits] = useState(false);
  useEffect(() => {
    const node = ref.current;
    const scroller = node?.closest<HTMLElement>('[data-detail-scroller]');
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

/**
 * EL CARRIL: lo que no es lista. Arriba el edificio (o el solar) con sus
 * duraciones; debajo, sus tarjetas. Con el carril encima de la página (ventana
 * estrecha), el edificio y las tarjetas van lado a lado.
 */
export const StreetColumn = ({
  label,
  street,
  children,
}: {
  /** Su título para lectores de pantalla («How far you are»). */
  label: string;
  /** El edificio, sus duraciones y su leyenda. */
  street: React.ReactNode;
  /** Las tarjetas del carril. */
  children?: React.ReactNode;
}): React.JSX.Element => {
  const [ref, fits] = useStickyFits();
  return (
    <aside
      ref={ref}
      aria-label={label}
      data-overview-rail
      className={cn(
        'grid min-w-0 grid-cols-1 items-start gap-x-6 gap-y-4',
        'min-[760px]:max-[1179px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]',
        fits && 'min-[1180px]:sticky min-[1180px]:top-[calc(var(--detail-sticky,0px)+16px)]',
      )}
    >
      <div data-overview-street className="flex min-w-0 flex-col gap-2.5">
        {street}
      </div>
      {children && <div className="flex min-w-0 flex-col gap-3">{children}</div>}
    </aside>
  );
};

/** Una tarjeta del carril (o de la cabeza de la página): título pequeño y su enlace. */
export const RailCard = ({
  id,
  title,
  link,
  children,
  className,
  ...rest
}: {
  id: string;
  title: string;
  link?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
} & Record<`data-${string}`, string | boolean | undefined>): React.JSX.Element => (
  <section
    aria-labelledby={id}
    className={cn(
      'min-w-0 rounded-md border border-line bg-[rgb(11_15_20/0.82)] px-4 pt-3 pb-4',
      className,
    )}
    {...rest}
  >
    <PanelHeading id={id} link={link}>
      {title}
    </PanelHeading>
    {children}
  </section>
);

/** El título de una tarjeta, con su enlace a la derecha. */
export const PanelHeading = ({
  id,
  children,
  link,
}: {
  id: string;
  children: React.ReactNode;
  link?: React.ReactNode;
}): React.JSX.Element => (
  <div className="mb-2.5 flex min-h-6 flex-wrap items-center justify-between gap-x-3 gap-y-1">
    <h3 id={id} className="text-[13.5px] font-semibold text-bone">
      {children}
    </h3>
    {link}
  </div>
);

/**
 * UNA PARTE DE LA PÁGINA, a la que salta la franja de arriba: su título se
 * puede enfocar (el foco llega a él al saltar) y la sección deja sitio a la
 * cabecera pegada al llegar.
 */
export const PageSection = ({
  anchor,
  title,
  count,
  link,
  children,
  className,
  headingClassName,
  ...rest
}: {
  anchor: string;
  title: string;
  /** Una cifra pequeña tras el título («23 of 63»). */
  count?: string | null;
  link?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  headingClassName?: string;
} & Record<`data-${string}`, string | boolean | undefined>): React.JSX.Element => {
  const headingId = `${sectionId(anchor)}-title`;
  return (
    <section
      id={sectionId(anchor)}
      aria-labelledby={headingId}
      data-detail-section={anchor}
      className={cn('min-w-0 scroll-mt-[calc(var(--detail-sticky,0px)+16px)]', className)}
      {...rest}
    >
      <div
        className={cn(
          'mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1',
          headingClassName,
        )}
      >
        <h2
          id={headingId}
          tabIndex={-1}
          data-section-heading
          className={cn(
            'rounded-xs font-display text-title leading-[1.05] font-bold tracking-[0.3px] text-bone',
            'outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-4 focus-visible:outline-phosphor',
          )}
        >
          {title}
          {count && (
            <span className="ml-2.5 font-sans text-body font-normal tracking-normal text-dust tabular-nums">
              {count}
            </span>
          )}
        </h2>
        {link}
      </div>
      {children}
    </section>
  );
};

/**
 * Lo que antes vivía en su pestaña (los logros, todas las sesiones, los
 * guardados) no frena el primer pintado: se monta cuando el navegador queda
 * libre ('idle') o cuando se acerca a la vista ('near'), y en seguida si se
 * pide (`force`: un aterrizaje en un logro o en una sesión). Mientras, su
 * hueco guarda el alto que le dé quien llama, para que la página no salte.
 */
export const Deferred = ({
  mode,
  force = false,
  placeholderClassName,
  children,
}: {
  mode: 'idle' | 'near';
  force?: boolean;
  /** El alto que guarda el hueco (clases literales: `min-h-[…]`). */
  placeholderClassName: string;
  children: React.ReactNode;
}): React.JSX.Element => {
  const idle = useAfterFirstPaint();
  const [near, setNear] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const shown = force || near || (mode === 'idle' && idle);
  useEffect(() => {
    if (shown) return undefined;
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { rootMargin: '900px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [shown]);
  if (shown) return <>{children}</>;
  return <div ref={ref} aria-hidden data-deferred className={placeholderClassName} />;
};
