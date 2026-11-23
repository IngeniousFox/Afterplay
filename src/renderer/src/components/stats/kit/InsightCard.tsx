import { ChevronRight, Info } from 'lucide-react';
import { cn } from '@/lib/utils';
import { floatingPanelClass } from '../../../lib/styles';
import { focusRing } from '../../shell/controls';
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '../../ui/popover';
import { StatCard } from '../StatCard';
import { hasEnough, insufficientLine, sampleLabel, type Sample } from './sample';

// LA TARJETA COMPARTIDA DE STATS. Todas las tarjetas nuevas de los capítulos
// se montan con ella para que digan lo mismo de la misma manera:
//
//   título · frase de conclusión · cuerpo (la gráfica) · pie con la muestra
//   («n = 112 games»), «How it's calculated» (popover) y el desglose.
//
// Si la muestra no llega al mínimo, la tarjeta entera se reduce a UNA línea
// (`InsightLine`): título y «Needs 3 more finished games to show this». Nunca
// un cero como titular ni una gráfica vacía a tamaño completo.

export type HowCalculated = {
  /** La fórmula en una o dos frases. */
  formula: React.ReactNode;
  /** Qué entra en la muestra (si no basta con la «n» del pie). */
  sample?: React.ReactNode;
  /** Qué se excluye y por qué (horas manuales, fechas `unknown`, juegos endless…). */
  exclusions?: readonly React.ReactNode[];
};

export type InsightCardProps = {
  /** Estable: hook de e2e (`data-insight`) y base de los ids de sus titulares. */
  id: string;
  title: string;
  /** La frase de conclusión, de plantilla (ver phrases.ts). Sin IA. */
  conclusion?: React.ReactNode;
  /** «Measured sessions only, since Jul 2026» en las gráficas temporales. */
  coverage?: string;
  /** La muestra y su mínimo. Sin muestra suficiente, la tarjeta es una línea. */
  sample?: Sample;
  /** Sustituye a la línea automática de muestra insuficiente. */
  insufficientText?: string;
  /** Fuerza el estado de una línea aunque la muestra llegue (p. ej. todo a cero). */
  empty?: boolean;
  howCalculated?: HowCalculated;
  /** Abre el desglose (normalmente `useDrilldown().open(...)`). */
  onDrilldown?: () => void;
  drilldownLabel?: string;
  /** Algo pequeño a la derecha del título (una cifra, un selector). */
  aside?: React.ReactNode;
  /**
   * Dónde queda el cuerpo cuando la tarjeta de al lado es más alta: arriba
   * (por defecto) o centrado, para no dejar todo el aire encima del pie.
   */
  bodyAlign?: 'start' | 'center';
  /**
   * La forma de la pieza. No todas son la misma caja:
   *   · 'card'     el panel de siempre (por defecto).
   *   · 'bare'     sin caja: el contenido va sobre el fondo de la página. Para
   *                una cifra suelta, una tira de portadas o una comparación
   *                que no necesita marco.
   *   · 'feature'  la pieza principal del capítulo: de lado a lado, con el
   *                titular en grande. Una por capítulo como mucho.
   */
  variant?: 'card' | 'bare' | 'feature';
  /**
   * Un titular corto (tres a seis palabras) en la tipografía de cifras, en
   * lugar de la frase larga: «Archaeologist, not day-one». Si se pasa, el
   * título pasa a ser una etiqueta pequeña encima y `conclusion` queda como
   * apoyo debajo (opcional). No todas las tarjetas deben llevarlo.
   */
  headline?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
};

/** La versión de una línea: lo que queda de una tarjeta sin datos suficientes. */
export const InsightLine = ({
  id,
  title,
  text,
  className,
}: {
  id: string;
  title: string;
  text: string;
  className?: string;
}): React.JSX.Element => (
  <div
    data-insight={id}
    data-insight-state="insufficient"
    className={cn(
      'afterplay-insight-line flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5',
      'rounded-md border border-dashed border-line px-4 py-2.5',
      className,
    )}
  >
    <span className="text-body font-semibold text-bone">{title}</span>
    <span className="text-small text-dust">{text}</span>
  </div>
);

const HowCalculatedPopover = ({
  title,
  how,
  sample,
}: {
  title: string;
  how: HowCalculated;
  sample?: Sample;
}): React.JSX.Element => (
  <Popover>
    <PopoverTrigger
      className={cn(
        'afterplay-insight-how inline-flex items-center gap-1.5 rounded-sm text-small text-dust',
        'transition-colors duration-150 hover:text-bone',
        focusRing,
      )}
    >
      <Info size={14} aria-hidden className="flex-none" />
      How it&apos;s calculated
    </PopoverTrigger>
    <PopoverContent align="start" className={cn('w-80 gap-2 p-3.5', floatingPanelClass)}>
      <PopoverTitle className="text-body font-semibold">{title}</PopoverTitle>
      <div className="text-small text-bone">{how.formula}</div>
      {(how.sample || sample) && (
        <div className="text-small text-dust">
          <span className="font-semibold text-bone">Sample: </span>
          {how.sample ?? (sample ? sampleLabel(sample) : null)}
        </div>
      )}
      {how.exclusions && how.exclusions.length > 0 && (
        <ul className="list-disc pl-4 text-small text-dust">
          {how.exclusions.map((exclusion, index) => (
            <li key={index}>{exclusion}</li>
          ))}
        </ul>
      )}
    </PopoverContent>
  </Popover>
);

export const InsightCard = ({
  id,
  title,
  conclusion,
  coverage,
  sample,
  insufficientText,
  empty = false,
  howCalculated,
  onDrilldown,
  drilldownLabel = 'See the games',
  aside,
  bodyAlign = 'start',
  variant = 'card',
  headline,
  className,
  children,
}: InsightCardProps): React.JSX.Element => {
  if (empty || (sample && !hasEnough(sample))) {
    return (
      <InsightLine
        id={id}
        title={title}
        text={insufficientText ?? (sample ? insufficientLine(sample) : 'Nothing to show yet.')}
        className={className}
      />
    );
  }
  const hasFooter = Boolean(sample || howCalculated || onDrilldown);
  const attributes = {
    'data-insight': id,
    'data-insight-state': 'ready',
    'data-insight-variant': variant,
  } as const;
  const feature = variant === 'feature';
  const body = (
    <>
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3
          className={cn(
            'leading-tight font-semibold',
            headline != null ? 'text-small text-dust' : 'text-[16px] text-bone',
          )}
        >
          {title}
        </h3>
        {aside != null && <div className="text-small text-dust tabular-nums">{aside}</div>}
      </div>
      {headline != null && (
        <p
          className={cn(
            'afterplay-insight-headline mt-1 font-display leading-[1.02] font-bold text-bone [&_b]:font-bold [&_b]:text-phosphor',
            feature ? 'text-[44px] max-[1279px]:text-[34px]' : 'text-[30px]',
          )}
        >
          {headline}
        </p>
      )}
      {coverage && (
        <p className="afterplay-insight-coverage mt-1 text-small text-dust">{coverage}</p>
      )}
      {conclusion != null && (
        <p
          className={cn(
            'afterplay-insight-conclusion mt-2 max-w-[60ch] text-bone [&_b]:font-semibold [&_b]:text-phosphor',
            headline != null ? 'text-body text-bone/80' : 'text-lead',
          )}
        >
          {conclusion}
        </p>
      )}
      {children != null && (
        <div
          className={cn(
            'mt-4 min-w-0 flex-1',
            bodyAlign === 'center' && 'flex flex-col justify-center',
          )}
        >
          {children}
        </div>
      )}
      {hasFooter && (
        <div
          className={cn(
            'mt-4 flex flex-wrap items-center gap-x-5 gap-y-2',
            variant !== 'bare' && 'border-t border-line pt-3',
          )}
        >
          {sample && (
            <span className="afterplay-insight-sample text-small text-dust tabular-nums">
              {sampleLabel(sample)}
            </span>
          )}
          {howCalculated && (
            <HowCalculatedPopover title={title} how={howCalculated} sample={sample} />
          )}
          {onDrilldown && (
            <button
              type="button"
              onClick={onDrilldown}
              className={cn(
                'afterplay-insight-drilldown ml-auto inline-flex items-center gap-1 rounded-sm text-small font-semibold text-tube',
                'transition-colors duration-150 hover:text-tube-hi',
                focusRing,
              )}
            >
              {drilldownLabel}
              <ChevronRight size={14} aria-hidden />
            </button>
          )}
        </div>
      )}
    </>
  );
  if (variant === 'bare')
    return (
      <section
        className={cn('afterplay-insight-card flex h-full min-w-0 flex-col py-1', className)}
        {...attributes}
      >
        {body}
      </section>
    );
  return (
    <StatCard
      className={cn(
        'afterplay-insight-card flex h-full min-w-0 flex-col',
        feature && 'border-line-strong px-7 py-6 max-[1279px]:px-5.5 max-[1279px]:py-5',
        className,
      )}
      dataAttributes={attributes}
    >
      {body}
    </StatCard>
  );
};
