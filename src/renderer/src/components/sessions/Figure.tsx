import { Fragment } from 'react';
import { cn } from '@/lib/utils';
import { figureParts } from './figureParts';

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

// El espacio que separa «1h» de «27m» en el TEXTO (lo que lee un lector de
// pantalla, TRA-H5), sin ancho: el hueco que se ve ya lo ponen los márgenes.
// Un espacio suelto dentro de un inline-flex ni se pintaría ni se leería. Sin
// overflow: un espacio que asoma no se ve, y un overflow cambiaría la línea de
// base del elemento.
const Space = (): React.JSX.Element => <span className="w-0 min-w-0 whitespace-pre"> </span>;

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
  const parts = figureParts(value);
  return (
    <span
      className={cn(
        'inline-flex items-baseline font-display leading-none font-bold tabular-nums',
        className,
      )}
    >
      {parts.map((part, index) => {
        const isLast = index === parts.length - 1;
        const body =
          part.kind === 'digits' ? (
            <span>{part.text}</span>
          ) : (
            <span
              data-figure-part={part.kind}
              className={cn(
                UNIT_SIZE,
                'font-semibold whitespace-pre text-dust',
                part.kind === 'word'
                  ? 'mr-[0.28em]'
                  : // Una unidad («h», «m», «%») va pegada a su cifra; una
                    // palabra («Jan», «of», «days»), con su espacio.
                    cn(
                      TIGHT_UNIT.test(part.text) ? 'ml-[0.06em]' : 'ml-[0.22em]',
                      isLast ? '' : 'mr-[0.32em]',
                    ),
                unitClassName,
              )}
            >
              {part.text}
            </span>
          );
        return (
          <Fragment key={index}>
            {part.spaceBefore && <Space />}
            {body}
            {part.spaceAfter && <Space />}
          </Fragment>
        );
      })}
    </span>
  );
};
