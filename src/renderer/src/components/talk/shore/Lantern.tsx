import { useState } from 'react';
import { cn } from '@/lib/utils';
import { useCallCoverSrc } from '../useCoverSrc';

// UN FAROLILLO: un pronóstico (Talk «la orilla» y el cielo). La
// caja del juego con una luz dentro: su carátula hace de papel, con las
// varillas del armazón, la tapa, la base y el asa. Encendido, brilla; apagado
// (al posarse, o un fallo), gris y oscuro. Un juego de fuera lleva la portada
// del catálogo si se conoce su clave. Sin carátula (o mientras llega), un
// farolillo de papel con el título escrito: nunca un marco vacío.

export type LanternLight = 'lit' | 'unlit' | 'out';

export const Lantern = ({
  gameId,
  externalId = null,
  title,
  width,
  light,
  className,
}: {
  gameId: string | null;
  /** La clave de catálogo de un juego de fuera (`igdb:<n>`), para su portada. */
  externalId?: string | null;
  title: string;
  /** Ancho del papel (px); el alto sale de la proporción 3:4. */
  width: number;
  light: LanternLight;
  className?: string;
}): React.JSX.Element => {
  const src = useCallCoverSrc(gameId, externalId);
  const [loaded, setLoaded] = useState<string | null>(null);
  const k = width / 76;
  const tiny = width < 30;
  return (
    <span
      data-lantern={light}
      data-lantern-game={gameId ?? undefined}
      className={cn(
        'relative block flex-none rounded-[3px] transition-[box-shadow,filter] duration-700 ease-out',
        light === 'lit'
          ? tiny
            ? 'shadow-[0_0_0_1px_rgb(50_30_10/0.9),0_0_10px_2px_rgb(255_179_71/0.6),0_0_26px_8px_rgb(255_150_60/0.24)]'
            : 'shadow-[0_0_0_1.5px_#2e1c0c,0_0_18px_4px_rgb(255_179_71/0.42)]'
          : 'shadow-[0_0_0_1.5px_#2a2622] brightness-50 grayscale-85',
        light === 'out' && 'rotate-8',
        className,
      )}
      style={{ width, height: (width * 4) / 3 }}
    >
      {/* La tapa y la base del armazón. */}
      <span
        aria-hidden
        className="absolute rounded-t-[2px] bg-[#2e1c0c]"
        style={{
          left: -4 * k,
          right: -4 * k,
          top: -Math.max(2, 6 * k),
          height: Math.max(2, 6 * k),
        }}
      />
      <span
        aria-hidden
        className="absolute rounded-[1px_1px_4px_4px] bg-[#21140a]"
        style={{
          left: -Math.max(2, 7 * k),
          right: -Math.max(2, 7 * k),
          bottom: -Math.max(3, 7 * k),
          height: Math.max(3, 7 * k),
        }}
      />
      {/* El asa. */}
      {!tiny && (
        <i
          aria-hidden
          className="absolute right-[26%] left-[26%] rounded-[50%_50%_0_0/100%_100%_0_0] border-[1.5px] border-b-0 border-[#3b2a17]"
          style={{ top: -17 * k, height: 12 * k }}
        />
      )}
      <span className="absolute inset-0 overflow-hidden rounded-[inherit] bg-paper">
        {/* El papel con el título, debajo de la carátula. */}
        <span
          aria-hidden
          className={cn(
            'absolute inset-0 flex items-center justify-center p-[8%] text-center font-display leading-[1.02] font-extrabold text-balance text-ink/80 [overflow-wrap:anywhere]',
            tiny && 'hidden',
          )}
          style={{ fontSize: Math.max(9, 14 * k) }}
        >
          {title}
        </span>
        {src && (
          <img
            src={src}
            alt=""
            draggable={false}
            data-lantern-cover
            onLoad={() => setLoaded(src)}
            className={cn(
              'absolute inset-0 size-full object-cover transition-opacity duration-220 ease-out motion-reduce:transition-none',
              loaded === src ? 'opacity-100' : 'opacity-0',
            )}
          />
        )}
        {/* La luz de dentro y las varillas del armazón. */}
        <span
          aria-hidden
          className={cn(
            'absolute inset-0 bg-[linear-gradient(rgb(255_230_180/0.34),rgb(255_160_70/0.24))] mix-blend-screen transition-opacity duration-700',
            light === 'lit' ? 'opacity-100' : 'opacity-0',
          )}
        />
        {!tiny && (
          <span
            aria-hidden
            className="absolute inset-0 bg-[repeating-linear-gradient(90deg,transparent_0_calc(33.33%-1px),rgb(46_28_10/0.55)_calc(33.33%-1px)_33.33%)]"
          />
        )}
      </span>
    </span>
  );
};
