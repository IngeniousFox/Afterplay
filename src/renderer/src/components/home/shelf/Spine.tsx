import { cn } from '@/lib/utils';
import { focusRing } from '../../shell/controls';
import { artStyle, useArt } from './pieces';
import { spineKind, spineWidth } from './spineSize';
import { hm } from './words';

// EL LOMO DE UNA CAJA TERMINADA, recortado de su carátula: tan gordo como las
// horas de esa partida (`SHELF_PX_PER_HOUR`). Con sitio, el nombre en vertical
// (solo si cabe ENTERO); con mucho sitio, nombre y horas en horizontal; si no,
// solo el arte (el Tip de quien lo use dice el resto). Reutilizable: la balda
// de Home y el mueble de «Step back».

export const Spine = ({
  title,
  coverUrl,
  hours,
  height,
  className,
  style,
  ...rest
}: {
  title: string;
  coverUrl: string | null;
  hours: number;
  height: number;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'title'> & {
    ref?: React.Ref<HTMLButtonElement>;
  }): React.JSX.Element => {
  const art = useArt(coverUrl);
  const width = spineWidth(hours);
  const kind = spineKind(title, width, height);
  return (
    <button
      type="button"
      data-spine={kind}
      {...rest}
      className={cn(
        'relative flex-none rounded-t-[2px] border-0 bg-[#232b30] bg-cover bg-center bg-no-repeat p-0 text-bone',
        'shadow-[inset_1px_0_0_rgb(255_255_255/0.16),inset_-1px_0_0_rgb(0_0_0/0.55)] transition-[translate] duration-160 ease-out',
        'after:pointer-events-none after:absolute after:inset-0',
        kind === 'vertical'
          ? 'after:bg-[linear-gradient(90deg,rgb(8_10_12/0.78),rgb(8_10_12/0.5))]'
          : kind === 'wide'
            ? 'after:bg-[linear-gradient(90deg,rgb(0_0_0/0.38),transparent_20%,transparent_84%,rgb(0_0_0/0.42)),linear-gradient(0deg,rgb(8_10_12/0.88),transparent_52%)]'
            : 'after:bg-[linear-gradient(90deg,rgb(0_0_0/0.38),transparent_34%,transparent_68%,rgb(0_0_0/0.42))]',
        'hover:-translate-y-2 focus-visible:-translate-y-2 motion-reduce:transition-none',
        focusRing,
        className,
      )}
      style={{ width, height, ...artStyle(art), ...style }}
    >
      {kind === 'wide' && (
        <span className="absolute right-2 bottom-1.75 left-2.25 z-1 text-left text-[12.5px] leading-[1.15] font-semibold">
          {title}
          <em className="mt-0.5 block font-osd text-[17px] leading-none text-phosphor not-italic">
            {hm(hours)}
          </em>
        </span>
      )}
      {kind === 'vertical' && (
        <span
          className={cn(
            'absolute top-1.75 bottom-1.25 left-1/2 z-1 -translate-x-1/2 text-left text-[11px] leading-[1.1] font-semibold [writing-mode:vertical-rl]',
            width - 3 >= 24 ? 'whitespace-normal' : 'whitespace-nowrap',
          )}
        >
          {title}
        </span>
      )}
    </button>
  );
};
