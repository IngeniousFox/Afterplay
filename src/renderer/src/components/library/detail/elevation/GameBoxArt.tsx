import { useState } from 'react';
import { cn } from '@/lib/utils';
import { useImageSrc } from '../../../../hooks/useImageSrc';
import { InitialsPlate } from '../../../InitialsPlate';

// LA CAJA DEL JUEGO EN LA CABECERA: de pie y un poco inclinada, con el mismo
// canto y brillo que las cajas de Home y Talk. Debajo de la carátula va el
// título impreso, así que mientras llega (o si no hay) nunca hay un marco
// vacío, y la carátula entra fundiéndose sin mover nada.

export const GameBoxArt = ({
  coverUrl,
  title,
  className,
  printed = true,
}: {
  coverUrl: string | null;
  title: string;
  className?: string;
  /** El título impreso bajo la carátula; fuera en la caja pequeña de la cabecera de una línea. */
  printed?: boolean;
}): React.JSX.Element => {
  const src = useImageSrc(coverUrl, 'covers');
  const [loaded, setLoaded] = useState<string | null>(null);
  return (
    <span
      aria-hidden
      className={cn(
        'relative block aspect-[3/4] flex-none overflow-hidden rounded-[3px_5px_5px_3px] bg-[#14100b]',
        'shadow-[0_18px_34px_-10px_rgb(0_0_0/0.85),0_0_0_1px_rgb(0_0_0/0.5),inset_0_0_0_1px_rgb(233_228_216/0.14),inset_5px_0_0_rgb(0_0_0/0.3)]',
        'after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:bg-[linear-gradient(112deg,rgb(255_255_255/0.16),transparent_28%,transparent_68%,rgb(0_0_0/0.3))]',
        className,
      )}
    >
      <span className="absolute inset-0 flex items-end bg-[radial-gradient(120%_80%_at_30%_10%,rgb(255_179_71/0.16),transparent_60%),linear-gradient(160deg,#2a2117,#14100b)] p-3 font-display text-[clamp(17px,1.5vw,26px)] leading-[0.98] font-extrabold text-bone/85 [overflow-wrap:anywhere]">
        {printed && title}
      </span>
      {/* V19-4: the small box beside the title prints no title, so a game
          without a cover shows its initials there (the shared plate), as in
          Home, Library and TV — not an empty brown box. */}
      {!printed && !src && (
        <InitialsPlate title={title} className="absolute inset-0 px-0.5 text-[14px]" />
      )}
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
    </span>
  );
};
