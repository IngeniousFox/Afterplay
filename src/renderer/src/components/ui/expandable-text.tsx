import { useId, useState } from 'react';
import { cn } from '@/lib/utils';
import { useIsClamped } from '../../hooks/useIsClamped';
import { textLinkClass } from '../shell/controls';

// UN TEXTO INFORMATIVO QUE NO SE QUEDA A MEDIAS (TRA-H1). Se enseña recortado
// a unas líneas para que la lista no crezca sin control, pero si el recorte
// se come algo, debajo sale «More», un botón de verdad (teclado y lector, no
// al pasar el ratón) que lo abre entero; «Less» lo vuelve a recoger. Si el
// texto ya cabe, no hay botón: un control sin trabajo que hacer es ruido.
//
// El texto entero está siempre en el DOM (el recorte es solo visual), así que
// un lector de pantalla lo lee completo con o sin abrir.

// Literales para que Tailwind las vea.
const CLAMP = { 2: 'line-clamp-2', 3: 'line-clamp-3' } as const;

export const ExpandableText = ({
  text,
  lines,
  className,
  textClassName,
}: {
  text: string;
  lines: keyof typeof CLAMP;
  className?: string;
  textClassName?: string;
}): React.JSX.Element => {
  const [expanded, setExpanded] = useState(false);
  const [ref, clamped] = useIsClamped<HTMLParagraphElement>();
  const id = useId();
  return (
    <div className={cn('flex flex-col items-start', className)}>
      <p
        ref={ref}
        id={id}
        data-expandable-text={expanded ? 'open' : 'clamped'}
        className={cn(textClassName, !expanded && CLAMP[lines])}
      >
        {text}
      </p>
      {(clamped || expanded) && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={id}
          // Dentro de una fila que abre la ficha al pulsarla: este clic es suyo.
          onClick={(event) => {
            event.stopPropagation();
            setExpanded((open) => !open);
          }}
          className={cn(textLinkClass, 'mt-0.5')}
        >
          {expanded ? 'Less' : 'More'}
        </button>
      )}
    </div>
  );
};
