import { cn } from '@/lib/utils';
import { useImageSrc } from '../../../hooks/useImageSrc';

// LA CARÁTULA DE UNA LUZ: la del juego con un halo de su color. Sin carátula
// no queda un marco vacío: el bloque toma su color y lleva la inicial.

export const LightCover = ({
  url,
  title,
  color,
  className,
  pending = false,
}: {
  url: string | null;
  title: string;
  color: string;
  className?: string;
  /** Una sesión de emulador sin juego: rayada y pálida, como su luz. */
  pending?: boolean;
}): React.JSX.Element => {
  const src = useImageSrc(pending ? null : url, 'covers');
  return (
    <span
      aria-hidden
      className={cn(
        'relative flex aspect-[3/4] w-10 flex-none items-center justify-center overflow-hidden rounded-[3px]',
        'bg-[color-mix(in_srgb,var(--c)_46%,#10161a)] shadow-[0_0_0_1px_rgb(0_0_0/0.5),0_0_12px_color-mix(in_srgb,var(--c)_34%,transparent)]',
        pending &&
          'bg-[repeating-linear-gradient(135deg,#cdd6e0_0_3px,#8f9aa6_3px_6px)] opacity-80',
        className,
      )}
      style={{ '--c': color } as React.CSSProperties}
    >
      {src ? (
        <img src={src} alt="" className="absolute inset-0 size-full object-cover" />
      ) : pending ? null : (
        <span className="font-display text-[20px] leading-none font-bold text-bone/80">
          {title.trim().charAt(0).toUpperCase()}
        </span>
      )}
    </span>
  );
};
