import { useState } from 'react';
import { cn } from '@/lib/utils';
import { useImageSrc } from '../../../hooks/useImageSrc';

// UNA CARÁTULA PEQUEÑA EN LA ARENA (Talk «la orilla»): la de una fila de «On
// the sand» o de un juego puesto delante bajo una respuesta. Inclinada, con su
// sombra en la arena. La de un juego tuyo sale de la lista que la app ya tiene;
// la de uno de fuera, de la portada del catálogo (la misma dirección que enseña
// el alta), por el mismo camino de imágenes de la app. Sin portada, uno de
// fuera es una caja en contorno con su título escrito; uno tuyo, la caja oscura
// con su inicial. Nunca un marco vacío.

export const SandCover = ({
  coverUrl,
  title,
  outside = false,
  className,
}: {
  coverUrl: string | null;
  title: string;
  /** Un juego que no está en Afterplay: sin portada, en contorno. */
  outside?: boolean;
  /** El ancho (por defecto 52 px); el alto sale de la proporción 3:4. */
  className?: string;
}): React.JSX.Element => {
  const src = useImageSrc(coverUrl, 'covers');
  const [loaded, setLoaded] = useState<string | null>(null);
  const bare = outside && !src;
  return (
    <span
      aria-hidden
      data-sand-cover={bare ? 'outline' : 'cover'}
      className={cn(
        'relative block aspect-[3/4] w-[52px] flex-none -rotate-3 overflow-hidden',
        bare
          ? 'rounded-[3px] border-[1.5px] border-dashed border-phosphor/65 bg-[rgb(6_8_10/0.6)]'
          : 'rounded-[2px_4px_4px_2px] bg-[linear-gradient(160deg,#2a2117,#14100b)] shadow-[0_10px_18px_-6px_rgb(0_0_0/0.7),inset_0_0_0_1px_rgb(233_228_216/0.14)]',
        className,
      )}
    >
      {bare ? (
        <span className="absolute inset-0 flex items-center justify-center p-1 text-center font-display text-[12px] leading-[12px] font-extrabold text-phosphor/90 [overflow-wrap:anywhere]">
          {title}
        </span>
      ) : (
        <span className="absolute inset-0 flex items-end p-1 font-display text-[12px] leading-[12px] font-extrabold text-bone/75 [overflow-wrap:anywhere]">
          {outside ? title : title.slice(0, 1)}
        </span>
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
      {!bare && (
        <span className="absolute inset-0 bg-[linear-gradient(160deg,rgb(150_180_255/0.22),transparent_55%)] mix-blend-screen" />
      )}
    </span>
  );
};
