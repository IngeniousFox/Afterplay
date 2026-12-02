import { cn } from '@/lib/utils';
import { focusRing } from '../../shell/controls';
import { useArt } from './pieces';
import { spineKind, spineTitleLines, spineWidth } from './spineSize';
import { hm } from './words';

// EL LOMO DE UNA CAJA TERMINADA, recortado de su carátula: tan gordo como las
// horas de esa partida (`SHELF_PX_PER_HOUR`). Con sitio, el nombre en vertical
// (solo si cabe ENTERO); con mucho sitio, nombre y horas en horizontal; si no,
// solo el arte (el Tip de quien lo use dice el resto). Reutilizable: la balda
// de Home y el mueble de «Step back».
//
// La carátula es un <img loading="lazy"> (la misma fuente que GameCover): el
// mueble entero pinta cientos de lomos y solo se decodifican los que se ven.
// Por eso los cantos (sombras interiores) van en `after:`, por encima del arte.
// `emulated`: la caja corta y gris del emulador, con su tapa arriba.

export const Spine = ({
  title,
  coverUrl,
  hours,
  height,
  emulated = false,
  className,
  style,
  ...rest
}: {
  title: string;
  coverUrl: string | null;
  hours: number;
  height: number;
  emulated?: boolean;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'title'> & {
    ref?: React.Ref<HTMLButtonElement>;
  }): React.JSX.Element => {
  const art = useArt(coverUrl);
  const width = spineWidth(hours);
  // La tapa del emulador le quita sitio al nombre.
  const kind = spineKind(title, width, emulated ? height - 16 : height);
  return (
    <button
      type="button"
      data-spine={kind}
      {...rest}
      className={cn(
        'relative flex-none rounded-t-[2px] border-0 bg-[#232b30] p-0 text-bone',
        'transition-[translate] duration-160 ease-out',
        'after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit]',
        emulated
          ? 'rounded-t-[5px] after:shadow-[inset_0_10px_0_#58636a,inset_0_11px_0_rgb(0_0_0/0.5),inset_0_-6px_0_#454f55,inset_1px_0_0_rgb(255_255_255/0.16),inset_-1px_0_0_rgb(0_0_0/0.55)]'
          : 'after:shadow-[inset_1px_0_0_rgb(255_255_255/0.16),inset_-1px_0_0_rgb(0_0_0/0.55)]',
        kind === 'vertical'
          ? 'after:bg-[linear-gradient(90deg,rgb(8_10_12/0.78),rgb(8_10_12/0.5))]'
          : kind === 'wide'
            ? 'after:bg-[linear-gradient(90deg,rgb(0_0_0/0.38),transparent_20%,transparent_84%,rgb(0_0_0/0.42)),linear-gradient(0deg,rgb(8_10_12/0.88),transparent_52%)]'
            : 'after:bg-[linear-gradient(90deg,rgb(0_0_0/0.38),transparent_34%,transparent_68%,rgb(0_0_0/0.42))]',
        'hover:-translate-y-2 focus-visible:-translate-y-2 motion-reduce:transition-none',
        focusRing,
        className,
      )}
      style={{ width, height, ...style }}
    >
      {art && (
        <img
          src={art}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          className="pointer-events-none absolute inset-0 size-full rounded-[inherit] object-cover"
        />
      )}
      {kind === 'wide' && (
        <span
          className={cn(
            'absolute right-2 left-2.25 z-1 text-left text-[13px] leading-[1.15] font-semibold',
            emulated ? 'bottom-3' : 'bottom-1.75',
          )}
        >
          {/* P2-H8: dentro del lomo, nunca por encima de la balda de arriba.
              Los renglones que caben, cortados entre palabras con «…»; el
              nombre entero, en su etiqueta y al abrir la caja. */}
          {/* V19-M2-4: Tailwind's `line-clamp-(--var)` (overflow, the
              -webkit-box and its orient in one utility); the hand-written
              arbitrary properties did not reach the stylesheet and a 300-letter
              title painted fourteen lines over the shelf above. */}
          <span
            data-spine-title
            className="line-clamp-(--spine-lines) wrap-break-word"
            style={{ '--spine-lines': spineTitleLines(height, emulated) } as React.CSSProperties}
          >
            {title}
          </span>
          <em className="mt-0.75 block font-display text-[17px] leading-none font-bold tracking-[.02em] text-phosphor not-italic">
            {hm(hours)}
          </em>
        </span>
      )}
      {kind === 'vertical' && (
        <span
          className={cn(
            'absolute left-1/2 z-1 -translate-x-1/2 text-left text-[12px] leading-[1.1] font-semibold [writing-mode:vertical-rl]',
            emulated ? 'top-4.25 bottom-2.5' : 'top-1.75 bottom-1.25',
            width - 3 >= 24 ? 'whitespace-normal' : 'whitespace-nowrap',
          )}
        >
          {title}
        </span>
      )}
    </button>
  );
};
