import { useState } from 'react';
import { cn } from '@/lib/utils';
import type { GameId } from '../../../../shared/entityIds';
import { useGame } from '../../hooks/games';
import { useImageSrc } from '../../hooks/useImageSrc';

// UNA CAJA DE JUEGO SOBRE EL ESCRITORIO DE TALK (fase 4). El mismo lenguaje que
// las cajas de la estantería de Home: canto oscuro a la izquierda, brillo en
// diagonal y sombra de contacto. Debajo de la carátula va siempre el título
// impreso en la caja, así que mientras la carátula llega (o si no hay) nunca
// se ve un marco vacío; la carátula entra fundiéndose sin mover nada.

const caseClass = cn(
  'relative block flex-none overflow-hidden rounded-[2px_4px_4px_2px] bg-[#14100b]',
  'shadow-[inset_0_0_0_1px_rgb(233_228_216/0.14),inset_5px_0_0_rgb(0_0_0/0.3),inset_6px_0_0_rgb(255_255_255/0.06)]',
  'after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:bg-[linear-gradient(112deg,rgb(255_255_255/0.16),transparent_28%,transparent_68%,rgb(0_0_0/0.3))]',
);

/** La carátula de un juego de la biblioteca (o del Plan), por su id. */
const useCoverSrc = (gameId: string | null): string | null => {
  const { data } = useGame((gameId as GameId | null) ?? null);
  return useImageSrc(data?.coverUrl ?? null, 'covers');
};

/**
 * La caja: `className` le da el ancho (el alto sale de la proporción 3:4) y la
 * inclinación. `print` es el tamaño del título impreso cuando no hay carátula.
 */
export const GameBox = ({
  gameId,
  title,
  className,
  print = 'md',
  children,
}: {
  gameId: string | null;
  title: string;
  className?: string;
  print?: 'xs' | 'sm' | 'md' | 'lg';
  children?: React.ReactNode;
}): React.JSX.Element => {
  const src = useCoverSrc(gameId);
  const [loaded, setLoaded] = useState<string | null>(null);
  return (
    <span data-game-box={gameId ?? ''} className={cn(caseClass, 'aspect-[3/4]', className)}>
      {/* El título impreso en la caja, bajo la carátula. */}
      <span
        aria-hidden
        className={cn(
          'absolute inset-0 flex items-end bg-[radial-gradient(120%_80%_at_30%_10%,rgb(255_179_71/0.14),transparent_60%),linear-gradient(160deg,#2a2117,#14100b)] font-display font-extrabold text-bone/80 [overflow-wrap:anywhere]',
          print === 'xs' && 'p-1 text-[9px] leading-[10px]',
          print === 'sm' && 'p-1.5 text-[12px] leading-[12px]',
          print === 'md' && 'p-2.5 text-[19px] leading-[18px]',
          print === 'lg' && 'p-3.5 text-[28px] leading-[26px]',
        )}
      >
        {print === 'xs' ? title.slice(0, 1) : title}
      </span>
      {src && (
        <img
          src={src}
          alt=""
          draggable={false}
          onLoad={() => setLoaded(src)}
          className={cn(
            'absolute inset-0 size-full object-cover transition-opacity duration-220 ease-out motion-reduce:transition-none',
            loaded === src ? 'opacity-100' : 'opacity-0',
          )}
        />
      )}
      {children}
    </span>
  );
};
