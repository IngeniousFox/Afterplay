import { cn } from '@/lib/utils';
import type { NoteOrigin } from '../../../../../shared/companion';
import type { StarBrightness } from './stars';

// UNA ESTRELLA: una nota (Talk «la orilla» y el cielo). Ámbar si
// salió de una charla, pálida si la vio en tus sesiones y con aro si la
// escribiste tú; más grande y más viva cuanto más reciente. Una estrella de
// cuatro puntas con su halo, solo CSS: la pintan el panorama, el hilo y el
// cielo.

const SIZE: Record<StarBrightness, number> = { dim: 7, steady: 9, bright: 11 };
const OPACITY: Record<StarBrightness, number> = { dim: 0.38, steady: 0.82, bright: 1 };

const CORE: Record<NoteOrigin, string> = {
  talk: 'after:bg-[#ffd08a] before:bg-[radial-gradient(circle,rgb(255_190_110/0.85),transparent_68%)]',
  sessions:
    'after:bg-[#eef3ff] before:bg-[radial-gradient(circle,rgb(190_210_255/0.8),transparent_68%)]',
  user: 'after:bg-white before:bg-[radial-gradient(circle,rgb(255_255_255/0.55),transparent_68%)] rounded-full outline-1 outline-white/60',
};

export const Star = ({
  origin,
  brightness,
  size,
  lit = false,
  motion = null,
  className,
}: {
  origin: NoteOrigin;
  brightness: StarBrightness;
  /** Un tamaño fijo (px), en vez del de su brillo. */
  size?: number;
  /** Encendida (la está leyendo, o se señala): más grande y del todo. */
  lit?: boolean;
  /** `flare`: se aviva al leerla. `born`: nace de una chispa. */
  motion?: 'flare' | 'born' | null;
  className?: string;
}): React.JSX.Element => {
  const r = size ?? SIZE[brightness];
  return (
    <span
      aria-hidden
      data-star-glyph={origin}
      className={cn(
        'relative block flex-none transition-[scale,opacity] duration-300',
        // El halo (antes) y la estrella de cuatro puntas (después).
        "before:absolute before:-inset-[60%] before:rounded-full before:content-['']",
        "after:absolute after:inset-0 after:content-[''] after:[clip-path:polygon(50%_0,61%_39%,100%_50%,61%_61%,50%_100%,39%_61%,0_50%,39%_39%)]",
        CORE[origin],
        lit && 'scale-170 opacity-100!',
        motion === 'flare' && 'motion-safe:animate-[afterplay-shore-flare_1.5s_ease-out]',
        motion === 'born' &&
          'motion-safe:animate-[afterplay-shore-born_1.3s_cubic-bezier(.2,.8,.2,1)]',
        className,
      )}
      style={{
        width: r,
        height: r,
        opacity: OPACITY[brightness],
        outlineOffset: origin === 'user' ? r * 0.45 : undefined,
      }}
    />
  );
};
