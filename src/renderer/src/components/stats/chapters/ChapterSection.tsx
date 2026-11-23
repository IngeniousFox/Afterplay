import { Children } from 'react';
import { cn } from '@/lib/utils';
import { revealClass, revealStyle } from '../../../lib/styles';

// EL CONTENEDOR DE UN CAPÍTULO de Stats: encabezado (título en Big Shoulders
// y descripción al lado) y debajo sus tarjetas. Cada capítulo vive en su
// propio fichero de `chapters/` y declara sus huecos («slots») en orden; un
// agente que añade una tarjeta toca solo el fichero de su capítulo.
//
// Un capítulo sin ninguna tarjeta montada no pinta nada (ni el encabezado):
// pasa a menudo en You mientras sus tarjetas no existen o no tienen datos.
//
// Las clases `afterplay-stats-chapter-heading` y el id `stats-<capítulo>` son
// contrato de los e2e.

export type StatsChapterId =
  | 'when-you-played'
  | 'what-you-played'
  | 'your-history'
  | 'what-draws-you'
  | 'how-you-finish'
  | 'what-it-costs'
  | 'cabinet'
  | 'whats-next'
  | 'your-sheet';

export const ChapterSection = ({
  id,
  title,
  description,
  order = 1,
  children,
}: {
  id: StatsChapterId;
  title: string;
  description: string;
  /** Orden de entrada escalonada (revealStyle). */
  order?: number;
  children?: React.ReactNode;
}): React.JSX.Element | null => {
  if (Children.toArray(children).length === 0) return null;
  return (
    <section aria-labelledby={`stats-${id}-title`} data-stats-chapter={id}>
      <div
        id={`stats-${id}`}
        className="afterplay-stats-chapter-heading mt-12 mb-4 flex scroll-mt-21 flex-wrap items-baseline gap-x-5 gap-y-1"
      >
        <h2
          id={`stats-${id}-title`}
          className="font-display text-[34px] leading-none font-bold text-bone"
        >
          {title}
        </h2>
        <p className="text-body text-dust">{description}</p>
      </div>
      <div className={cn('flex flex-col gap-4', revealClass)} style={revealStyle(order)}>
        {children}
      </div>
    </section>
  );
};

/**
 * Una fila de tarjetas del capítulo. `layout` fija las columnas a partir de
 * 1180 px (debajo, una columna o dos según el caso):
 *   · 'wide-narrow'  1.6fr / 1fr (la gráfica grande y su compañera)
 *   · 'halves'       1fr / 1fr
 *   · 'thirds'       1.45fr / 1fr / 1fr (la primera ocupa dos columnas por debajo)
 * Las filas sin hijos no se pintan.
 */
export const ChapterRow = ({
  layout = 'wide-narrow',
  className,
  children,
}: {
  layout?: 'wide-narrow' | 'halves' | 'thirds';
  className?: string;
  children?: React.ReactNode;
}): React.JSX.Element | null => {
  const count = Children.toArray(children).length;
  if (count === 0) return null;
  // Una sola tarjeta montada (su compañera no tiene datos): ancho completo.
  const single = count === 1;
  return (
    <div
      className={cn(
        'afterplay-stats-split grid gap-4',
        !single &&
          layout === 'wide-narrow' &&
          'min-[1180px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]',
        !single && layout === 'halves' && 'min-[980px]:grid-cols-2',
        !single &&
          layout === 'thirds' && [
            'grid-cols-2 min-[1180px]:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)_minmax(0,1fr)]',
            '[&>*:first-child]:col-span-2 min-[1180px]:[&>*:first-child]:col-span-1',
          ],
        className,
      )}
    >
      {children}
    </div>
  );
};
