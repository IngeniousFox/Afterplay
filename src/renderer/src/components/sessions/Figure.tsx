import { cn } from '@/lib/utils';

// Cifra de Fósforo con la unidad pequeña en Dust (README-sistema, principio
// 7): "23h 15m" se pinta como 23 h 15 m. La comparten Sessions (duraciones,
// cabecera), el Plan (HLTB, deuda), la ficha y el aviso de cierre.
//
// UNA proporción para todo: las letras van a 0.7 em de la cifra (nunca menos
// de 12 px), en la misma letra y sobre la misma línea de base, pegadas a su
// número («1m» se lee como una cifra, no como un 1 grande con una m caída).
// Con 0.55 em la «m» del aviso de cierre y de las cifras de Sessions se leía
// mal (retoque 7, v13). Una palabra que va DELANTE del número («under 1m») es
// parte de la frase: el mismo tamaño que la unidad y un espacio normal hasta
// la cifra, para que «under 1m» se lea de un tirón.
const UNIT_SIZE = 'text-[length:max(12px,0.7em)]';

/** Las unidades que van pegadas a su cifra; lo demás es una palabra. */
const TIGHT_UNIT = /^(h|m|s|min|%|×|x)$/;

export const Figure = ({
  value,
  className,
  unitClassName,
}: {
  value: string;
  className?: string;
  // El color de la unidad: Dust por defecto; el aviso de cierre la quiere en
  // Phosphor apagado, como su cifra.
  unitClassName?: string;
}): React.JSX.Element => {
  const parts = value.split(/(\d[\d,.:]*)/).filter((part) => part !== '');
  return (
    <span
      className={cn(
        'inline-flex items-baseline font-display leading-none font-bold tabular-nums',
        className,
      )}
    >
      {parts.map((part, index) => {
        if (/\d/.test(part)) return <span key={index}>{part}</span>;
        const text = part.trim();
        if (text === '') return null;
        // Lo que va antes de cualquier número es una palabra de la frase; lo
        // que sigue a un número, su unidad.
        const leading = index === 0 || !/\d/.test(parts[index - 1] ?? '');
        const isLast = index === parts.length - 1;
        return (
          <span
            key={index}
            data-figure-part={leading ? 'word' : 'unit'}
            className={cn(
              UNIT_SIZE,
              'font-semibold whitespace-pre text-dust',
              leading
                ? 'mr-[0.28em]'
                : // Una unidad («h», «m», «%») va pegada a su cifra; una
                  // palabra («Jan», «of», «days»), con su espacio.
                  cn(
                    TIGHT_UNIT.test(text) ? 'ml-[0.06em]' : 'ml-[0.22em]',
                    isLast ? '' : 'mr-[0.32em]',
                  ),
              unitClassName,
            )}
          >
            {text}
          </span>
        );
      })}
    </span>
  );
};
