import { cn } from '@/lib/utils';
import { Tip } from '@/components/ui/tip';
import { useImageSrc } from '../../../hooks/useImageSrc';
import { GameCover } from '../../GameCover';

// PORTADAS A MEDIDA para las tarjetas de «Your history» y «What draws you».
// El kit (`CoverThumb`) trae cuatro tamaños fijos; aquí hacen falta otros
// (la portada grande de la era más larga, las de las estanterías de sagas) y
// una portada que RELLENA un tramo de la tira de eras. Las dos pasan por el
// cargador de la app (`GameCover` / `useImageSrc`, caché local): nunca la URL
// en crudo en un <img>.

/**
 * Una carátula con el tamaño que diga `className` (alto y ancho literales en
 * proporción 2:3, p. ej. `h-[150px] w-[100px]`). Sin imagen, el icono genérico.
 */
export const CoverArt = ({
  url,
  title,
  className,
  imgClassName,
  iconSize = 18,
  tooltip = true,
}: {
  url: string | null;
  title: string;
  className: string;
  imgClassName?: string;
  iconSize?: number;
  /**
   * El tooltip de la app con el título. Fuera (`false`) cuando la portada es
   * una marca de una gráfica con ficha flotante: los dos se pisarían.
   */
  tooltip?: boolean;
}): React.JSX.Element => (
  <Tip label={tooltip ? title : null}>
    <span className="block flex-none">
      <GameCover
        url={url}
        className={cn('overflow-hidden rounded-sm border border-line-strong bg-raised', className)}
        imgClassName={imgClassName}
        iconSize={iconSize}
      />
    </span>
  </Tip>
);

/**
 * La carátula rellenando a sangre a su padre (que debe ser `relative`), sin
 * icono de reserva: si no hay imagen no pinta nada y se ve el fondo del padre.
 */
export const CoverFill = ({
  url,
  className,
}: {
  url: string | null;
  className?: string;
}): React.JSX.Element | null => {
  const src = useImageSrc(url, 'covers');
  if (!src) return null;
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      className={cn('pointer-events-none absolute inset-0 size-full object-cover', className)}
    />
  );
};
