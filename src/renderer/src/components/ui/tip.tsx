import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger } from './tooltip';

// EL TOOLTIP DE LA APP, EN UNA LÍNEA. Sustituye al atributo `title` de HTML (y
// al `<title>` de SVG), que pinta el cartel gris del sistema tras un segundo
// largo: tarde, sin estilo y ajeno a Fósforo.
//
//   <Tip label="Refresh data">
//     <button …/>
//   </Tip>
//
// `children` es UN elemento: el disparador se funde con él (base-ui `render`),
// sin añadir nodos al DOM ni cambiar el layout. Sin `label`, devuelve el hijo
// tal cual. Para algo más que una frase, `TipBody` dentro de `label`.
//
// Accesibilidad: el tooltip NO es el nombre accesible. Un botón de solo icono
// sigue necesitando su `aria-label` (antes lo daba `title` de rebote).
type TipProps = {
  label: React.ReactNode;
  children: React.ReactElement;
  side?: 'top' | 'bottom' | 'left' | 'right';
  align?: 'start' | 'center' | 'end';
  className?: string;
};

export const Tip = ({
  label,
  children,
  side = 'top',
  align = 'center',
  className,
}: TipProps): React.JSX.Element => {
  if (label === null || label === undefined || label === false || label === '') return children;
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent side={side} align={align} className={className}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
};

/**
 * Contenido de dos alturas para un tooltip: una línea principal y, debajo, el
 * detalle en pequeño. `value` va a la derecha en la tipografía de cifras.
 */
export const TipBody = ({
  title,
  detail,
  value,
  tone = 'bone',
}: {
  title: React.ReactNode;
  detail?: React.ReactNode;
  value?: React.ReactNode;
  tone?: 'bone' | 'phosphor' | 'tube' | 'dust';
}): React.JSX.Element => (
  <span className="flex items-center gap-3 py-0.5">
    <span className="min-w-0">
      <span className="block text-small leading-tight font-semibold text-bone">{title}</span>
      {detail != null && <span className="mt-0.5 block text-micro text-dust">{detail}</span>}
    </span>
    {value != null && (
      <span
        className={cn(
          'flex-none font-display text-[18px] leading-none font-bold tabular-nums',
          tone === 'phosphor'
            ? 'text-phosphor'
            : tone === 'tube'
              ? 'text-tube'
              : tone === 'dust'
                ? 'text-dust'
                : 'text-bone',
        )}
      >
        {value}
      </span>
    )}
  </span>
);
