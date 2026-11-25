import { cn } from '@/lib/utils';
import { Tip } from '@/components/ui/tip';
import { GameCover } from '../../GameCover';
import { focusRing } from '../../shell/controls';
import { formatNumber } from './format';

// PORTADAS EN LAS TARJETAS DE STATS. Las portadas son el material visual
// propio de la biblioteca: donde una cifra habla de juegos concretos, van sus
// carátulas, no solo sus nombres.
//
// Siempre por `GameCover` (el cargador con caché local de la app): la URL en
// crudo no se puede pintar en un <img>.

export type CoverItem = {
  gameId: string;
  title: string;
  coverUrl: string | null;
  /** Texto corto bajo o junto a la portada («84h», «€0.11/h»). */
  caption?: string;
};

const SIZES = {
  // alto × ancho en proporción 600×900 de las carátulas.
  xs: 'h-9 w-6',
  sm: 'h-14 w-[38px]',
  md: 'h-[84px] w-14',
  lg: 'h-[132px] w-[88px]',
} as const;

export type CoverSize = keyof typeof SIZES;

/** Una portada suelta, con su título en el tooltip de la app y sin texto alternativo repetido. */
export const CoverThumb = ({
  item,
  size = 'sm',
  className,
}: {
  item: Pick<CoverItem, 'title' | 'coverUrl'>;
  size?: CoverSize;
  className?: string;
}): React.JSX.Element => (
  <Tip label={item.title}>
    <span className={cn('block flex-none', className)}>
      <GameCover
        url={item.coverUrl}
        className={cn(
          'overflow-hidden rounded-sm border border-line-strong bg-raised',
          SIZES[size],
        )}
        iconSize={size === 'xs' ? 10 : size === 'lg' ? 22 : 14}
      />
    </span>
  </Tip>
);

/**
 * Una tira de portadas. Con `onOpen`, cada una es un botón (abre la ficha o el
 * desglose); con `overlap`, se solapan como una baraja para caber en poco
 * ancho. Las que no caben en `max` se resumen en «+18».
 */
export const CoverStrip = ({
  items,
  size = 'sm',
  max = 8,
  overlap = false,
  onOpen,
  className,
}: {
  items: readonly CoverItem[];
  size?: CoverSize;
  max?: number;
  overlap?: boolean;
  onOpen?: (item: CoverItem) => void;
  className?: string;
}): React.JSX.Element | null => {
  if (items.length === 0) return null;
  const shown = items.slice(0, max);
  const extra = items.length - shown.length;
  return (
    <div
      className={cn(
        'afterplay-cover-strip flex items-end',
        overlap ? '[&>*+*]:-ml-2.5' : 'flex-wrap gap-2',
        className,
      )}
    >
      {shown.map((item) => {
        const thumb = (
          <>
            <CoverThumb
              item={item}
              size={size}
              className={cn(
                'transition-[translate] duration-150 motion-reduce:transition-none',
                onOpen &&
                  'group-hover/cover:-translate-y-0.5 group-focus-visible/cover:-translate-y-0.5',
              )}
            />
            {item.caption && !overlap && (
              <span className="mt-1 block max-w-full text-center text-micro text-dust tabular-nums">
                {item.caption}
              </span>
            )}
          </>
        );
        return onOpen ? (
          <button
            key={item.gameId}
            type="button"
            onClick={() => onOpen(item)}
            aria-label={item.title}
            className={cn('group/cover relative flex-none rounded-sm', focusRing)}
          >
            {thumb}
          </button>
        ) : (
          <span key={item.gameId} className="relative flex-none">
            {thumb}
          </span>
        );
      })}
      {extra > 0 && (
        <span className={cn('self-center text-small text-dust tabular-nums', overlap && 'pl-4')}>
          +{formatNumber(extra)}
        </span>
      )}
    </div>
  );
};
