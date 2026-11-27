import { cn } from '@/lib/utils';
import { focusRing } from '../../../shell/controls';

// LO QUE DICE EL EDIFICIO (columna derecha, a la altura de la calle): un
// titular en la letra grande, una segunda línea en fósforo y las frases de
// etiqueta y valor. Debajo, lo que se le pase (For you, Talk…).

export type SaysRow = {
  key: string;
  label: string;
  value: React.ReactNode;
  /** Clase extra para el valor (contratos de e2e como `afterplay-detail-controller`). */
  valueClassName?: string;
  /** La frase nombra un día: pulsarla lleva a su piso en la pestaña Sessions. */
  onGo?: () => void;
};

export const Says = ({
  headline,
  second,
  rows,
  children,
  tight = false,
}: {
  headline: string;
  second: string;
  rows: readonly SaysRow[];
  children?: React.ReactNode;
  /** En el panel de trabajo: sin aire debajo, las cifras van justo después. */
  tight?: boolean;
}): React.JSX.Element => (
  <div data-elevation-says className={cn('min-w-0', tight ? 'pb-0' : 'pb-11 max-[1199px]:pb-0')}>
    <p
      data-elevation-headline
      className="font-display text-[clamp(40px,4.2vw,70px)] leading-[0.96] font-extrabold tracking-[0.3px] text-balance text-bone"
    >
      {headline}
    </p>
    {second && (
      <p
        data-elevation-second
        className="mt-2 font-display text-[clamp(22px,2vw,30px)] leading-[1.12] font-semibold tracking-[0.3px] text-balance text-phosphor-hi"
      >
        {second}
      </p>
    )}
    {rows.length > 0 && (
      <dl className="mt-6.5 grid grid-cols-[minmax(0,118px)_minmax(0,1fr)] items-baseline gap-x-3 gap-y-2.25">
        {rows.map((row) => (
          <div key={row.key} data-fact={row.key} className="contents">
            <dt className="text-small text-dust">{row.label}</dt>
            <dd
              className={cn(
                'm-0 text-[14.5px] leading-5 text-bone [overflow-wrap:anywhere]',
                row.valueClassName,
              )}
            >
              {row.onGo ? (
                <button
                  type="button"
                  onClick={row.onGo}
                  className={cn(
                    'relative cursor-pointer rounded-xs text-left transition-colors duration-150 hover:text-phosphor-hi',
                    'before:absolute before:-inset-x-1 before:-inset-y-2',
                    focusRing,
                  )}
                >
                  {row.value}
                </button>
              ) : (
                row.value
              )}
            </dd>
          </div>
        ))}
      </dl>
    )}
    {children}
  </div>
);
